import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isAuthorized } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { registrarAccionAdmin } from '@/lib/audit-log';
import { revalidateStorefront } from '@/lib/revalidate-storefront';
import { getPublicSettings } from '@/lib/site-settings';
import { nombreDeSesion } from '@/lib/edicion/servidor';
import { publicarRecursoCambiado } from '@/lib/realtime/bus';
import { notificarCambioStock } from '@/lib/inventario/stock';
import { LISTA_MAX_FILAS, LOTE_ACTUALIZAR, LOTE_CATALOGO, LOTE_CREAR, LOTE_REVISAR, limpiarCodigo } from '@/lib/proveedores/lista';
import {
  actualizarDesdeLista, agotadosFueraDeLista, crearDesdeLista, leerFilasEntrada, leerOpciones, productosPorCodigo,
} from '@/lib/proveedores/servidor';
import { esLaDeSiempre, leerTerminos, terminosEfectivos } from '@/lib/proveedores/no-se-envia';
import { cerrarCarga, guardarArticulos, leerArticulosEntrada, propuestasGuardadas } from '@/lib/proveedores/articulos';
import { proponerCatalogo } from '@/lib/ia/catalogo-proveedor';
import { FallaIA } from '@/lib/ia/pedir';
import { checkRateLimit } from '@/lib/rate-limit';

type Ctx = { params: Promise<{ id: string }> };

// G-78: códigos en curso por proveedor para evitar doble gasto de tokens si Luis y Andrés corren IA a la vez
const codigosIaEnVuelo = new Map<string, Map<string, string>>();

// C-196: la lista del proveedor (su Excel), leída en el navegador y aplicada aquí por partes:
// - revisar: qué códigos ya están en la tienda.
// - crear: los nuevos, en borrador, con costo, precio sugerido y existencia. C-204: menos lo que no se envía (la lista
//   que manda la pantalla, `noSeEnvia`, se guarda con el proveedor como el descuento).
// - actualizar: costo, existencia y (si se pide) precio de los que ya están.
// - agotados: los suyos que ya no salen en su lista; con `aplicar`, quedan en 0.
// C-218 (la idea F):
// - guardar-lista y cerrar-lista: su lista completa queda en la base (por partes; al cerrar, lo que no vino queda fuera).
// - propuestas-ia: lo que Claude ya propuso (nombre y categoría de la tienda) para esos códigos.
// - proponer-ia: Claude propone para hasta 40 códigos y queda guardado.
// El costo, el precio y la existencia se calculan aquí con lo que diga la base; la pantalla solo manda la lista.
export async function POST(request: NextRequest, { params }: Ctx) {
  const session = await getServerSession(authOptions);
  if (!isAuthorized(session, 'MANAGE_PRODUCTS')) return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
  const { id } = await params;
  const proveedor = await prisma.supplier.findUnique({ where: { id }, select: { id: true, name: true, discountPercent: true, pricesIncludeTax: true, noShipTerms: true } });
  if (!proveedor) return NextResponse.json({ error: 'Proveedor no encontrado' }, { status: 404 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 });

  try {
    if (body.accion === 'revisar') {
      const codigos = Array.isArray(body.codigos) ? body.codigos.map(limpiarCodigo).filter((c): c is string => c !== null) : [];
      if (codigos.length === 0 || codigos.length > LOTE_REVISAR) return NextResponse.json({ error: `De 1 a ${LOTE_REVISAR} códigos por envío` }, { status: 400 });
      return NextResponse.json({ enTienda: Object.fromEntries(await productosPorCodigo(proveedor.id, codigos)) });
    }

    if (body.accion === 'agotados') {
      const codigos = Array.isArray(body.codigos) ? body.codigos.map(limpiarCodigo).filter((c): c is string => c !== null) : [];
      if (codigos.length === 0 || codigos.length > LISTA_MAX_FILAS) return NextResponse.json({ error: 'Falta la lista de códigos' }, { status: 400 });
      const aplicar = body.aplicar === true;
      const quien = { id: session!.user!.id, nombre: nombreDeSesion(session) };
      const r = await agotadosFueraDeLista(proveedor.id, codigos, aplicar, quien);
      if (aplicar && r.cantidad > 0) {
        notificarCambioStock(r.stockIds, { revalidar: r.tocaTienda, recursoPor: quien, campos: ['stock'] });
        await registrarAccionAdmin(session, 'PRODUCT_STOCK_CHANGED', { type: 'PRODUCT' }, {
          origen: 'Lista del proveedor', proveedor: proveedor.name, accion: 'Sin existencia: ya no están en su lista', productos: r.cantidad, nombres: r.nombres,
        }, request);
      }
      return NextResponse.json({ cantidad: r.cantidad, nombres: r.nombres, aplicado: aplicar });
    }

    if (body.accion === 'guardar-lista') {
      const leidas = leerArticulosEntrada(body.filas);
      if ('error' in leidas) return NextResponse.json({ error: leidas.error }, { status: 400 });
      // La primera parte de una carga no trae `desde`: lo fija aquí, antes de guardar, para cerrar la carga al final
      const desde = typeof body.desde === 'string' && !Number.isNaN(Date.parse(body.desde)) ? body.desde : new Date().toISOString();
      return NextResponse.json({ guardados: await guardarArticulos(proveedor.id, leidas.filas), desde });
    }

    if (body.accion === 'cerrar-lista') {
      const desde = typeof body.desde === 'string' ? new Date(body.desde) : null;
      if (!desde || Number.isNaN(desde.getTime()) || desde.getTime() > Date.now()) return NextResponse.json({ error: 'Falta el inicio de la carga' }, { status: 400 });
      return NextResponse.json({ fuera: await cerrarCarga(proveedor.id, desde) });
    }

    if (body.accion === 'propuestas-ia' || body.accion === 'proponer-ia') {
      const maximo = body.accion === 'proponer-ia' ? LOTE_CATALOGO : LOTE_REVISAR;
      const codigos = Array.isArray(body.codigos) ? body.codigos.map(limpiarCodigo).filter((c): c is string => c !== null) : [];
      if (codigos.length === 0 || codigos.length > maximo) return NextResponse.json({ error: `De 1 a ${maximo} códigos por envío` }, { status: 400 });
      if (body.accion === 'propuestas-ia') return NextResponse.json({ propuestas: await propuestasGuardadas(proveedor.id, codigos) });
      // La pantalla pide de a tres partes a la vez: 30 por minuto por proveedor evitan doble gasto entre sesiones
      const limiteProveedor = checkRateLimit(proveedor.id, 'admin:proveedores:proponer-ia-proveedor', { maxRequests: 35, windowSeconds: 60 });
      if (!limiteProveedor.success) return NextResponse.json({ error: `Demasiados pedidos seguidos para este proveedor. Espera ${limiteProveedor.resetIn} s.` }, { status: 429 });
      const limite = checkRateLimit(session!.user!.id, 'admin:proveedores:proponer-ia', { maxRequests: 30, windowSeconds: 60 });
      if (!limite.success) return NextResponse.json({ error: `Demasiados pedidos seguidos. Espera ${limite.resetIn} s.` }, { status: 429 });

      const userId = session!.user!.id;
      let mapa = codigosIaEnVuelo.get(proveedor.id);
      if (!mapa) {
        mapa = new Map();
        codigosIaEnVuelo.set(proveedor.id, mapa);
      }
      const repetidos = codigos.some((c) => mapa!.has(c));
      if (repetidos) {
        return NextResponse.json({ error: 'Ya se está procesando un lote con estos códigos para este proveedor. Espera unos segundos.' }, { status: 409 });
      }
      for (const c of codigos) mapa.set(c, userId);
      try {
        return NextResponse.json(await proponerCatalogo(proveedor.id, codigos));
      } catch (error) {
        if (error instanceof FallaIA) return NextResponse.json({ error: error.message }, { status: error.motivo === 'sin-clave' ? 503 : 502 });
        throw error;
      } finally {
        for (const c of codigos) {
          if (mapa.get(c) === userId) mapa.delete(c);
        }
        if (mapa.size === 0) codigosIaEnVuelo.delete(proveedor.id);
      }
    }

    const settings = await getPublicSettings();
    const opciones = leerOpciones(body, settings.taxEnabled ? settings.taxPercent : 0);
    if ('error' in opciones) return NextResponse.json({ error: opciones.error }, { status: 400 });
    // El descuento del acuerdo y si su lista trae el IVA se recuerdan para la próxima lista
    if (opciones.descuento !== Number(proveedor.discountPercent) || opciones.ivaIncluido !== proveedor.pricesIncludeTax) {
      await prisma.supplier.update({ where: { id: proveedor.id }, data: { discountPercent: opciones.descuento, pricesIncludeTax: opciones.ivaIncluido } });
    }

    if (body.accion === 'crear') {
      const leidas = leerFilasEntrada(body.filas, LOTE_CREAR);
      if ('error' in leidas) return NextResponse.json({ error: leidas.error }, { status: 400 });
      const categoria = typeof body.categoryId === 'string' && body.categoryId ? body.categoryId : null;
      if (categoria && !(await prisma.category.findUnique({ where: { id: categoria }, select: { id: true } }))) {
        return NextResponse.json({ error: 'Categoría no encontrada' }, { status: 400 });
      }
      let terminos = proveedor.noShipTerms;
      if (body.noSeEnvia !== undefined) {
        const leidos = leerTerminos(body.noSeEnvia);
        if (leidos === null) return NextResponse.json({ error: 'La lista de lo que no se envía: hasta 120 palabras o frases' }, { status: 400 });
        const guardar = esLaDeSiempre(leidos) ? [] : leidos;
        if (guardar.join('\n') !== proveedor.noShipTerms.join('\n')) await prisma.supplier.update({ where: { id: proveedor.id }, data: { noShipTerms: guardar } });
        terminos = guardar;
      }
      const r = await crearDesdeLista(proveedor, leidas.filas, opciones, categoria, terminosEfectivos(terminos));
      if (r.creados.length > 0) {
        await registrarAccionAdmin(session, 'PRODUCT_CREATED', { type: 'PRODUCT', id: r.creados.length === 1 ? r.creados[0].id : undefined }, {
          origen: 'Lista del proveedor', proveedor: proveedor.name, productos: r.creados.length, codigos: r.creados.slice(0, 30).map((c) => c.codigo),
          descuento: opciones.descuento, ivaIncluido: opciones.ivaIncluido, margen: opciones.margen, reserva: opciones.reserva,
        }, request);
      }
      return NextResponse.json(r);
    }

    if (body.accion === 'actualizar') {
      const leidas = leerFilasEntrada(body.filas, LOTE_ACTUALIZAR);
      if ('error' in leidas) return NextResponse.json({ error: leidas.error }, { status: 400 });
      const que = { costo: body.costo !== false, existencia: body.existencia !== false, precio: body.precio === true };
      const quien = { id: session!.user!.id, nombre: nombreDeSesion(session) };
      const r = await actualizarDesdeLista(proveedor.id, leidas.filas, opciones, que, quien);
      if (r.tocaTienda) revalidateStorefront();
      if (r.stockIds.length > 0) notificarCambioStock(r.stockIds, { revalidar: false });
      for (const pid of r.actualizadosIds.slice(0, 100)) {
        publicarRecursoCambiado(`product:${pid}`, 'actualizado', quien, [
          ...(r.stockIds.includes(pid) ? ['stock'] : []),
          ...(r.precios.some((p) => p.id === pid) ? ['precio'] : []),
        ]);
      }
      if (r.actualizados > 0) {
        await registrarAccionAdmin(session, 'PRODUCT_STOCK_CHANGED', { type: 'PRODUCT' }, {
          origen: 'Lista del proveedor', proveedor: proveedor.name, productos: r.actualizados, costo: que.costo, existencia: que.existencia, precio: que.precio,
          descuento: opciones.descuento, ivaIncluido: opciones.ivaIncluido, reserva: opciones.reserva,
        }, request);
      }
      if (r.precios.length > 0) {
        await registrarAccionAdmin(session, 'PRODUCT_PRICE_CHANGED', { type: 'PRODUCT', id: r.precios.length === 1 ? r.precios[0].id : undefined }, {
          origen: 'Lista del proveedor', proveedor: proveedor.name, margen: opciones.margen, productos: r.precios.length, cambios: r.precios.slice(0, 30),
        }, request);
      }
      return NextResponse.json({ actualizados: r.actualizados, sinCambios: r.sinCambios, noEstan: r.noEstan, precios: r.precios.length });
    }

    return NextResponse.json({ error: 'Acción desconocida' }, { status: 400 });
  } catch (error) {
    console.error('Lista del proveedor:', error);
    return NextResponse.json({ error: 'No se pudo procesar la lista' }, { status: 500 });
  }
}
