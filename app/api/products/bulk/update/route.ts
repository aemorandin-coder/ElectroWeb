import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { ProductStatus } from '@prisma/client';
import { authOptions } from '@/lib/auth';
import { isAuthorized } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { revalidateStorefront } from '@/lib/revalidate-storefront';
import { montoDecimal, precioValido } from '@/lib/pricing';
import { registrarAccionAdmin } from '@/lib/audit-log';
import { marcarPublicados } from '@/lib/productos/publicacion';
import { leerVersionBase, nombreDeSesion } from '@/lib/edicion/servidor';
import { leerNombreMarca, resolverMarca } from '@/lib/marcas';
import { parseProductImages } from '@/lib/product-utils';
import { publicarRecursoCambiado, publicarStock } from '@/lib/realtime/bus';
import { aplicarDeltaStock, fijarStockExacto, MAX_STOCK } from '@/lib/inventario/stock';
import { parseDimensionesCaja, validarParaPublicar, type FaltantePublicacion } from '@/lib/productos/reglas-publicacion';

const ESTADOS: readonly ProductStatus[] = ['PUBLISHED', 'DRAFT', 'ARCHIVED'];
const MAX_FILAS_LOTE = 200;
const MAX_UNIFORME = 500;

function stockValido(valor: unknown): number | null {
  if (typeof valor === 'number') return Number.isInteger(valor) && valor >= 0 && valor <= MAX_STOCK ? valor : null;
  if (typeof valor === 'string' && /^\d+$/.test(valor.trim())) {
    const n = Number(valor.trim());
    return Number.isInteger(n) && n >= 0 && n <= MAX_STOCK ? n : null;
  }
  return null;
}

function enteroConSigno(valor: unknown): number | null {
  if (typeof valor === 'number') return Number.isInteger(valor) ? valor : null;
  if (typeof valor === 'string' && /^-?\d+$/.test(valor.trim())) {
    const n = Number(valor.trim());
    return Number.isSafeInteger(n) ? n : null;
  }
  return null;
}

function numeroEstrictoPositivo(valor: unknown, max: number): number | null {
  if (typeof valor === 'number') return Number.isFinite(valor) && valor > 0 && valor <= max ? valor : null;
  if (typeof valor === 'string') {
    const limpio = valor.trim().replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
    const n = Number(limpio);
    return Number.isFinite(n) && n > 0 && n <= max ? n : null;
  }
  return null;
}

function numeroEstrictoCeroOMas(valor: unknown, max: number): number | null {
  if (typeof valor === 'number') return Number.isFinite(valor) && valor >= 0 && valor <= max ? valor : null;
  if (typeof valor === 'string') {
    const limpio = valor.trim().replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
    const n = Number(limpio);
    return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
  }
  return null;
}

const avisoDigitales = (n: number) =>
  n > 0 ? ` ${n} ${n === 1 ? 'digital se omitió' : 'digitales se omitieron'}: su precio o stock se maneja desde sus montos.` : '';

interface FilaLoteInput {
  id: string;
  baseUpdatedAt?: string | null;
  priceUSD?: number | string;
  costPerItem?: number | string | null;
  stockModo?: 'delta' | 'exacto';
  stockValor?: number | string;
  stock?: number | string;
  confirmarBajoApartado?: boolean;
  weightKg?: number | string;
  dimensions?: string | { length: number; width: number; height: number } | null;
  brandName?: string | null;
  categoryId?: string;
  status?: ProductStatus;
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!isAuthorized(session, 'MANAGE_PRODUCTS')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 });
    }

    const quien = { id: session!.user.id, nombre: nombreDeSesion(session) };

    // ─── MODO G-78: "Edición en lote" por filas con éxito parcial y OCC por fila ───
    if (body.modo === 'lote' && Array.isArray(body.filas)) {
      const filas = body.filas as FilaLoteInput[];
      if (filas.length === 0 || filas.length > MAX_FILAS_LOTE) {
        return NextResponse.json({ error: `Envía entre 1 y ${MAX_FILAS_LOTE} filas por lote` }, { status: 400 });
      }

      const ids = [...new Set(filas.map((f) => String(f.id || '')).filter(Boolean))];
      const productosDb = await prisma.product.findMany({
        where: { id: { in: ids }, deletedAt: null },
        include: { digitalVariants: { where: { isActive: true }, select: { priceUSD: true } } },
      });
      const porId = new Map(productosDb.map((p) => [p.id, p]));

      const categoriasIds = [...new Set(filas.map((f) => f.categoryId).filter((x): x is string => Boolean(x)))];
      const categoriasValidas = categoriasIds.length > 0
        ? new Set((await prisma.category.findMany({ where: { id: { in: categoriasIds } }, select: { id: true } })).map((c) => c.id))
        : new Set<string>();

      const actualizados: string[] = [];
      const conflictos: Array<{ id: string; name: string; motivo: string; stockActual?: number; apartado?: number; updatedAt?: string }> = [];
      const omitidos: Array<{ id: string; name: string; faltantes: FaltantePublicacion[] }> = [];
      const errores: Array<{ id: string; error: string }> = [];
      const stockIds: string[] = [];
      const preciosLog: Array<{ id: string; producto: string; antes: number; despues: number }> = [];
      const stockLog: Array<{ id: string; producto: string; antes: number; despues: number }> = [];
      let tocaTienda = false;

      for (const f of filas) {
        const p = porId.get(String(f.id));
        if (!p) {
          errores.push({ id: String(f.id), error: 'El producto no existe o está en la papelera' });
          continue;
        }

        const base = leerVersionBase(f.baseUpdatedAt);
        if (base === 'invalida') {
          errores.push({ id: p.id, error: 'Versión inválida' });
          continue;
        }

        const esDigital = p.productType === 'DIGITAL';
        const data: Record<string, unknown> = {};
        let stockDelta: number | null = null;
        let stockExacto: number | null = null;
        let marcaLimpia: string | undefined;

        if (f.priceUSD !== undefined) {
          if (esDigital) {
            errores.push({ id: p.id, error: 'Digital: el precio se edita en sus montos' });
            continue;
          }
          const precio = numeroEstrictoPositivo(f.priceUSD, 1_000_000);
          if (precio === null) {
            errores.push({ id: p.id, error: 'Precio inválido (> $0)' });
            continue;
          }
          data.priceUSD = montoDecimal(precio);
          if (p.compareAtPriceUSD !== null && precio >= Number(p.compareAtPriceUSD)) {
            data.compareAtPriceUSD = null;
          }
        }

        if (f.costPerItem !== undefined) {
          if (esDigital) {
            errores.push({ id: p.id, error: 'Digital: el costo se edita por monto' });
            continue;
          }
          if (f.costPerItem === null || f.costPerItem === '') {
            data.costPerItem = null;
          } else {
            const costo = numeroEstrictoCeroOMas(f.costPerItem, 1_000_000);
            if (costo === null) {
              errores.push({ id: p.id, error: 'Costo inválido' });
              continue;
            }
            data.costPerItem = montoDecimal(costo);
          }
        }

        const valorStockCrudo = f.stockValor ?? f.stock;
        if (valorStockCrudo !== undefined) {
          if (esDigital) {
            errores.push({ id: p.id, error: 'Digital: no usa conteo físico de stock' });
            continue;
          }
          if (f.stockModo === 'delta') {
            const d = enteroConSigno(valorStockCrudo);
            if (d === null || d < -MAX_STOCK || d > MAX_STOCK) {
              errores.push({ id: p.id, error: 'Ajuste de stock inválido' });
              continue;
            }
            if (d !== 0) stockDelta = d;
          } else {
            const s = stockValido(valorStockCrudo);
            if (s === null) {
              errores.push({ id: p.id, error: 'Stock inválido (entero desde 0)' });
              continue;
            }
            stockExacto = s;
          }
        }

        if (f.weightKg !== undefined) {
          if (esDigital) {
            errores.push({ id: p.id, error: 'Digital: no usa peso de envío' });
            continue;
          }
          const peso = numeroEstrictoPositivo(f.weightKg, 1000);
          if (peso === null) {
            errores.push({ id: p.id, error: 'Peso inválido (> 0 kg)' });
            continue;
          }
          data.weightKg = peso;
        }

        if (f.dimensions !== undefined) {
          if (esDigital) {
            errores.push({ id: p.id, error: 'Digital: no usa medidas' });
            continue;
          }
          const dims = parseDimensionesCaja(f.dimensions);
          if (!dims || dims.length > 500 || dims.width > 500 || dims.height > 500) {
            errores.push({ id: p.id, error: 'Medidas inválidas (largo, ancho, alto entre 0 y 500 cm)' });
            continue;
          }
          data.dimensions = JSON.stringify(dims);
        }

        if (f.brandName !== undefined) {
          const marcaRes = leerNombreMarca(f.brandName);
          if ('error' in marcaRes) {
            errores.push({ id: p.id, error: marcaRes.error });
            continue;
          }
          marcaLimpia = marcaRes.nombre;
        }

        if (f.categoryId !== undefined) {
          if (!categoriasValidas.has(f.categoryId)) {
            errores.push({ id: p.id, error: 'Categoría no encontrada' });
            continue;
          }
          data.categoryId = f.categoryId;
        }

        if (f.status !== undefined) {
          if (!ESTADOS.includes(f.status)) {
            errores.push({ id: p.id, error: 'Estado inválido' });
            continue;
          }
          data.status = f.status;
          if (f.status === 'ARCHIVED') data.isFeatured = false;
          if (f.status === 'PUBLISHED' && !p.publishedAt) data.publishedAt = new Date();
        }

        if (Object.keys(data).length === 0 && stockDelta === null && stockExacto === null && marcaLimpia === undefined) {
          continue;
        }

        // Regla de publicación si pasa de DRAFT/ARCHIVED -> PUBLISHED
        const targetStatus = (data.status as ProductStatus | undefined) ?? p.status;
        if (targetStatus === 'PUBLISHED' && p.status !== 'PUBLISHED') {
          const pubCheck = validarParaPublicar({
            name: p.name,
            sku: p.sku,
            categoryId: (data.categoryId as string | undefined) ?? p.categoryId,
            productType: p.productType,
            priceUSD: data.priceUSD !== undefined ? Number(data.priceUSD) : Number(p.priceUSD),
            images: parseProductImages(p.images),
            weightKg: data.weightKg !== undefined ? Number(data.weightKg) : (p.weightKg !== null ? Number(p.weightKg) : null),
            dimensions: (data.dimensions !== undefined ? data.dimensions : p.dimensions) as string | null,
            condition: p.condition,
            conditionGrade: p.conditionGrade,
            packaging: p.packaging,
            includedItems: p.includedItems,
            digitalPlatform: p.digitalPlatform,
            deliveryMethod: p.deliveryMethod,
            accountFieldLabel: p.accountFieldLabel,
            activeVariantsWithPriceCount: p.digitalVariants.filter((v) => Number(v.priceUSD) > 0).length,
          });
          if (!pubCheck.ok) {
            omitidos.push({ id: p.id, name: p.name, faltantes: pubCheck.faltantes });
            continue;
          }
        }

        try {
          const outcome = await prisma.$transaction(async (tx) => {
            // Para ediciones no-stock sin base, o ediciones con base: verificar OCC editorial / stock
            if (base && p.updatedAt.getTime() !== base.getTime()) {
              if (stockExacto !== null) {
                return { estado: 'conflicto' as const, motivo: 'El stock o la ficha cambiaron mientras editabas', stockActual: p.stock, updatedAt: p.updatedAt.toISOString() };
              }
              const editorial = await tx.auditLog.findFirst({
                where: {
                  targetType: 'PRODUCT',
                  targetId: p.id,
                  action: { in: ['PRODUCT_UPDATED', 'PRODUCT_PRICE_CHANGED', 'PRODUCT_RESTORED', 'PRODUCT_STOCK_CHANGED'] },
                  createdAt: { gt: base },
                },
                select: { id: true },
              });
              if (editorial) {
                return { estado: 'conflicto' as const, motivo: 'Otro administrador guardó cambios en esta ficha mientras editabas', stockActual: p.stock, updatedAt: p.updatedAt.toISOString() };
              }
            }

            if (marcaLimpia !== undefined) {
              data.brandId = await resolverMarca(tx, marcaLimpia);
            }
            if (Object.keys(data).length > 0) {
              await tx.product.update({ where: { id: p.id }, data });
            }

            let stockDespues: number | null = null;
            if (stockDelta !== null) {
              const r = await aplicarDeltaStock(tx, {
                productId: p.id,
                delta: stockDelta,
                reason: 'BULK_EDIT',
                actorId: quien.id,
                actorName: quien.nombre,
                confirmarBajoApartado: f.confirmarBajoApartado === true,
              });
              if (!r.ok) {
                return {
                  estado: 'conflicto' as const,
                  motivo: r.motivo === 'bajo_apartado'
                    ? `Quedaría debajo de las ${r.apartado} unidades apartadas`
                    : 'El stock resultante queda fuera de rango',
                  stockActual: r.stockActual,
                  apartado: r.apartado,
                };
              }
              stockDespues = r.stockAfter;
            } else if (stockExacto !== null) {
              const r = await fijarStockExacto(tx, {
                productId: p.id,
                nuevoStock: stockExacto,
                reason: 'BULK_EDIT',
                baseUpdatedAt: base,
                actorId: quien.id,
                actorName: quien.nombre,
                confirmarBajoApartado: f.confirmarBajoApartado === true,
              });
              if (!r.ok) {
                return {
                  estado: 'conflicto' as const,
                  motivo: r.motivo === 'bajo_apartado'
                    ? `Quedaría debajo de las ${r.apartado} unidades apartadas`
                    : 'El stock cambió mientras editabas',
                  stockActual: r.stockActual,
                  apartado: r.apartado,
                  updatedAt: r.updatedAt?.toISOString(),
                };
              }
              if (!r.sinCambio) stockDespues = r.stockAfter;
            }

            return { estado: 'ok' as const, stockDespues };
          });

          if (outcome.estado === 'conflicto') {
            conflictos.push({ id: p.id, name: p.name, motivo: outcome.motivo, stockActual: outcome.stockActual, apartado: outcome.apartado, updatedAt: outcome.updatedAt });
            continue;
          }

          actualizados.push(p.id);
          if (p.status === 'PUBLISHED' || data.status === 'PUBLISHED' || data.status === 'ARCHIVED' || data.status === 'DRAFT') {
            tocaTienda = true;
          }
          if (data.priceUSD !== undefined && Number(data.priceUSD) !== Number(p.priceUSD)) {
            preciosLog.push({ id: p.id, producto: p.name, antes: Number(p.priceUSD), despues: Number(data.priceUSD) });
          }
          if (outcome.stockDespues !== null && outcome.stockDespues !== p.stock) {
            stockIds.push(p.id);
            stockLog.push({ id: p.id, producto: p.name, antes: p.stock, despues: outcome.stockDespues });
          }
        } catch (err) {
          console.error('Error lote fila', p.id, err);
          errores.push({ id: p.id, error: 'Error al guardar esta fila' });
        }
      }

      if (tocaTienda && actualizados.length > 0) revalidateStorefront();
      if (stockIds.length > 0) void publicarStock(stockIds);
      for (const id of actualizados.slice(0, 100)) {
        publicarRecursoCambiado(`product:${id}`, 'actualizado', quien);
      }

      if (preciosLog.length > 0) {
        await registrarAccionAdmin(session, 'PRODUCT_PRICE_CHANGED', { type: 'PRODUCT', id: preciosLog.length === 1 ? preciosLog[0].id : undefined }, {
          origen: 'Edición en lote', productos: preciosLog.length, cambios: preciosLog.slice(0, 30),
        }, request);
      }
      if (stockLog.length > 0) {
        await registrarAccionAdmin(session, 'PRODUCT_STOCK_CHANGED', { type: 'PRODUCT', id: stockLog.length === 1 ? stockLog[0].id : undefined }, {
          origen: 'Edición en lote', productos: stockLog.length, cambios: stockLog.slice(0, 30),
        }, request);
      }

      return NextResponse.json({
        actualizados: actualizados.length,
        idsActualizados: actualizados,
        conflictos,
        omitidos,
        errores,
      });
    }

    // ─── MODO 1 HEREDADO (compatibilidad): updates array ───
    const { productIds, field, value, updates } = body;
    if (updates && Array.isArray(updates)) {
      if (updates.length > MAX_FILAS_LOTE) {
        return NextResponse.json({ error: `Máximo ${MAX_FILAS_LOTE} productos por vez` }, { status: 400 });
      }
      type Fila = { id: string; priceUSD?: number | string; stock?: number | string; categoryId?: string; status?: ProductStatus };
      const filas = updates as Fila[];
      const tipos = new Map((await prisma.product.findMany({
        where: { id: { in: filas.map((u) => String(u.id)) }, deletedAt: null },
        include: { digitalVariants: { where: { isActive: true }, select: { priceUSD: true } } },
      })).map((p) => [p.id, p]));

      const omitidos: Array<{ id: string; name: string; faltantes: FaltantePublicacion[] }> = [];
      let digitalesOmitidos = 0;
      const cambios: { id: string; data: Record<string, unknown>; stock?: number }[] = [];

      for (const [i, update] of filas.entries()) {
        const producto = tipos.get(String(update.id));
        if (!producto) return NextResponse.json({ error: `Fila ${i + 1}: el producto no existe` }, { status: 400 });
        const esDigital = producto.productType === 'DIGITAL';
        const data: Record<string, unknown> = {};
        let stockNuevo: number | undefined;

        if (update.priceUSD !== undefined) {
          const precio = precioValido(update.priceUSD);
          if (precio === null || precio <= 0) return NextResponse.json({ error: `Fila ${i + 1}: precio inválido` }, { status: 400 });
          if (esDigital) digitalesOmitidos++;
          else data.priceUSD = montoDecimal(precio);
        }
        if (update.stock !== undefined) {
          const stock = stockValido(update.stock);
          if (stock === null) return NextResponse.json({ error: `Fila ${i + 1}: stock inválido` }, { status: 400 });
          if (esDigital) digitalesOmitidos++;
          else stockNuevo = stock;
        }
        if (update.categoryId !== undefined) data.categoryId = update.categoryId;
        if (update.status !== undefined) {
          if (!ESTADOS.includes(update.status)) return NextResponse.json({ error: `Fila ${i + 1}: estado inválido` }, { status: 400 });
          if (update.status === 'PUBLISHED' && producto.status !== 'PUBLISHED') {
            const check = validarParaPublicar({
              name: producto.name,
              sku: producto.sku,
              categoryId: update.categoryId ?? producto.categoryId,
              productType: producto.productType,
              priceUSD: data.priceUSD !== undefined ? Number(data.priceUSD) : Number(producto.priceUSD),
              images: parseProductImages(producto.images),
              weightKg: producto.weightKg !== null ? Number(producto.weightKg) : null,
              dimensions: producto.dimensions,
              condition: producto.condition,
              conditionGrade: producto.conditionGrade,
              packaging: producto.packaging,
              includedItems: producto.includedItems,
              digitalPlatform: producto.digitalPlatform,
              deliveryMethod: producto.deliveryMethod,
              accountFieldLabel: producto.accountFieldLabel,
              activeVariantsWithPriceCount: producto.digitalVariants.filter((v) => Number(v.priceUSD) > 0).length,
            });
            if (!check.ok) {
              omitidos.push({ id: producto.id, name: producto.name, faltantes: check.faltantes });
              continue;
            }
          }
          data.status = update.status;
          if (update.status === 'ARCHIVED') data.isFeatured = false;
        }
        if (Object.keys(data).length > 0 || stockNuevo !== undefined) {
          cambios.push({ id: producto.id, data, stock: stockNuevo });
        }
      }

      const stockIds: string[] = [];
      await prisma.$transaction(async (tx) => {
        for (const c of cambios) {
          if (Object.keys(c.data).length > 0) await tx.product.update({ where: { id: c.id }, data: c.data });
          if (c.stock !== undefined) {
            const r = await fijarStockExacto(tx, {
              productId: c.id,
              nuevoStock: c.stock,
              reason: 'BULK_EDIT',
              actorId: quien.id,
              actorName: quien.nombre,
              confirmarBajoApartado: true,
            });
            if (r.ok && !r.sinCambio) stockIds.push(c.id);
          }
        }
      }, { timeout: 20_000 });

      const publicadosIds = cambios.filter(({ data }) => data.status === 'PUBLISHED').map(({ id }) => id);
      if (publicadosIds.length > 0) await marcarPublicados(publicadosIds);
      if (cambios.length > 0) revalidateStorefront();
      if (stockIds.length > 0) void publicarStock(stockIds);

      const preciosCambiados = cambios
        .filter(({ id, data }) => data.priceUSD !== undefined && Number(data.priceUSD) !== Number(tipos.get(id)?.priceUSD))
        .map(({ id, data }) => ({ id, producto: tipos.get(id)?.name, antes: Number(tipos.get(id)?.priceUSD), despues: Number(data.priceUSD) }));
      if (preciosCambiados.length > 0) {
        await registrarAccionAdmin(session, 'PRODUCT_PRICE_CHANGED', { type: 'PRODUCT', id: preciosCambiados.length === 1 ? preciosCambiados[0].id : undefined }, {
          origen: 'Edición en lote', productos: preciosCambiados.length, cambios: preciosCambiados.slice(0, 30),
        }, request);
      }
      return NextResponse.json({
        message: `${cambios.length} ${cambios.length === 1 ? 'producto actualizado' : 'productos actualizados'}.${avisoDigitales(digitalesOmitidos)}`,
        count: cambios.length,
        omitidos,
      });
    }

    // ─── MODO 2: Acciones masivas sobre selección ───
    if (!Array.isArray(productIds) || productIds.length === 0) {
      return NextResponse.json({ error: 'Se requiere al menos un producto' }, { status: 400 });
    }
    const ids = [...new Set(productIds.filter((x): x is string => typeof x === 'string' && x.length > 0))];
    if (ids.length === 0 || ids.length > MAX_UNIFORME) {
      return NextResponse.json({ error: `Puedes actualizar hasta ${MAX_UNIFORME} productos por vez` }, { status: 400 });
    }

    if (typeof field !== 'string' || value === undefined || value === null || value === '') {
      return NextResponse.json({ error: 'Campo y valor son requeridos' }, { status: 400 });
    }

    const validFields = ['price', 'pricePercent', 'stock', 'category', 'status'];
    if (!validFields.includes(field)) {
      return NextResponse.json({ error: 'Campo inválido' }, { status: 400 });
    }

    if (field === 'pricePercent') {
      const pct = typeof value === 'number' ? value : Number.parseFloat(String(value).replace(',', '.'));
      if (!Number.isFinite(pct) || pct <= -100 || pct > 1000) return NextResponse.json({ error: 'Porcentaje inválido' }, { status: 400 });

      const products = await prisma.product.findMany({
        where: { id: { in: ids }, productType: 'PHYSICAL', deletedAt: null },
        select: { id: true, name: true, priceUSD: true, compareAtPriceUSD: true },
      });
      const digitales = await prisma.product.count({ where: { id: { in: ids }, productType: 'DIGITAL' } });
      await prisma.$transaction(
        products.map((p) => {
          const nuevo = Math.max(0.01, Number(p.priceUSD) * (1 + pct / 100));
          const limpiaTachado = p.compareAtPriceUSD !== null && nuevo >= Number(p.compareAtPriceUSD);
          return prisma.product.update({
            where: { id: p.id },
            data: { priceUSD: montoDecimal(nuevo), ...(limpiaTachado ? { compareAtPriceUSD: null } : {}) },
          });
        }),
      );
      if (products.length > 0) {
        revalidateStorefront();
        await registrarAccionAdmin(session, 'PRODUCT_PRICE_CHANGED', { type: 'PRODUCT' }, {
          origen: 'Masivo por porcentaje', porcentaje: pct, productos: products.length,
          cambios: products.slice(0, 30).map((p) => ({
            id: p.id, producto: p.name, antes: Number(p.priceUSD),
            despues: Number(montoDecimal(Math.max(0.01, Number(p.priceUSD) * (1 + pct / 100)))),
          })),
        }, request);
      }
      return NextResponse.json({
        message: `${products.length} ${products.length === 1 ? 'producto actualizado' : 'productos actualizados'} con ${pct > 0 ? '+' : ''}${pct}%.${avisoDigitales(digitales)}`,
        count: products.length,
      });
    }

    if (field === 'stock') {
      const stockValue = stockValido(value);
      if (stockValue === null) return NextResponse.json({ error: `Stock inválido (entero de 0 a ${MAX_STOCK.toLocaleString('es-VE')})` }, { status: 400 });
      const fisicos = await prisma.product.findMany({
        where: { id: { in: ids }, productType: 'PHYSICAL', deletedAt: null },
        select: { id: true, name: true, stock: true },
      });
      const digitales = await prisma.product.count({ where: { id: { in: ids }, productType: 'DIGITAL' } });
      const cambiados: string[] = [];
      await prisma.$transaction(async (tx) => {
        for (const p of fisicos) {
          const r = await fijarStockExacto(tx, {
            productId: p.id,
            nuevoStock: stockValue,
            reason: 'BULK_EDIT',
            actorId: quien.id,
            actorName: quien.nombre,
            confirmarBajoApartado: true,
          });
          if (r.ok && !r.sinCambio) cambiados.push(p.id);
        }
      }, { timeout: 25_000 });
      if (cambiados.length > 0) {
        revalidateStorefront();
        void publicarStock(cambiados);
        await registrarAccionAdmin(session, 'PRODUCT_STOCK_CHANGED', { type: 'PRODUCT' }, {
          origen: 'Masivo con stock fijo', nuevoStock: stockValue, productos: cambiados.length,
        }, request);
      }
      return NextResponse.json({
        message: `${fisicos.length} ${fisicos.length === 1 ? 'producto actualizado' : 'productos actualizados'}.${avisoDigitales(digitales)}`,
        count: fisicos.length,
      });
    }

    if (field === 'price') {
      const priceValue = numeroEstrictoPositivo(value, 1_000_000);
      if (priceValue === null) return NextResponse.json({ error: 'Precio inválido: debe ser mayor a $0' }, { status: 400 });
      const dec = montoDecimal(priceValue);
      const fisicos = await prisma.product.findMany({
        where: { id: { in: ids }, productType: 'PHYSICAL', deletedAt: null },
        select: { id: true, name: true, priceUSD: true },
        take: 30,
      });
      const result = await prisma.product.updateMany({
        where: { id: { in: ids }, productType: 'PHYSICAL', deletedAt: null },
        data: { priceUSD: dec },
      });
      const digitales = await prisma.product.count({ where: { id: { in: ids }, productType: 'DIGITAL' } });
      if (result.count > 0) {
        revalidateStorefront();
        await registrarAccionAdmin(session, 'PRODUCT_PRICE_CHANGED', { type: 'PRODUCT' }, {
          origen: 'Masivo con precio fijo', productos: result.count,
          cambios: fisicos.map((p) => ({ id: p.id, producto: p.name, antes: Number(p.priceUSD), despues: Number(dec) })),
        }, request);
      }
      return NextResponse.json({
        message: `${result.count} ${result.count === 1 ? 'producto actualizado' : 'productos actualizados'}.${avisoDigitales(digitales)}`,
        count: result.count,
      });
    }

    if (field === 'category') {
      const category = await prisma.category.findUnique({ where: { id: String(value) }, select: { id: true } });
      if (!category) return NextResponse.json({ error: 'Categoría no encontrada' }, { status: 404 });
      const result = await prisma.product.updateMany({
        where: { id: { in: ids }, deletedAt: null },
        data: { categoryId: category.id },
      });
      if (result.count > 0) revalidateStorefront();
      return NextResponse.json({
        message: `${result.count} ${result.count === 1 ? 'producto actualizado' : 'productos actualizados'}.`,
        count: result.count,
      });
    }

    // field === 'status'
    if (!ESTADOS.includes(value as ProductStatus)) {
      return NextResponse.json({ error: 'Estado inválido' }, { status: 400 });
    }
    const targetStatus = value as ProductStatus;

    if (targetStatus === 'PUBLISHED') {
      const candidatos = await prisma.product.findMany({
        where: { id: { in: ids }, deletedAt: null },
        include: { digitalVariants: { where: { isActive: true }, select: { priceUSD: true } } },
      });
      const listos: string[] = [];
      const omitidos: Array<{ id: string; name: string; faltantes: FaltantePublicacion[] }> = [];

      for (const p of candidatos) {
        if (p.status === 'PUBLISHED') {
          listos.push(p.id);
          continue;
        }
        const check = validarParaPublicar({
          name: p.name,
          sku: p.sku,
          categoryId: p.categoryId,
          productType: p.productType,
          priceUSD: Number(p.priceUSD),
          images: parseProductImages(p.images),
          weightKg: p.weightKg !== null ? Number(p.weightKg) : null,
          dimensions: p.dimensions,
          condition: p.condition,
          conditionGrade: p.conditionGrade,
          packaging: p.packaging,
          includedItems: p.includedItems,
          digitalPlatform: p.digitalPlatform,
          deliveryMethod: p.deliveryMethod,
          accountFieldLabel: p.accountFieldLabel,
          activeVariantsWithPriceCount: p.digitalVariants.filter((v) => Number(v.priceUSD) > 0).length,
        });
        if (check.ok) listos.push(p.id);
        else omitidos.push({ id: p.id, name: p.name, faltantes: check.faltantes });
      }

      if (listos.length > 0) {
        await prisma.product.updateMany({ where: { id: { in: listos }, deletedAt: null }, data: { status: 'PUBLISHED' } });
        await marcarPublicados(listos);
        revalidateStorefront();
        await registrarAccionAdmin(session, 'PRODUCT_UPDATED', { type: 'PRODUCT' }, {
          origen: 'Publicación masiva', publicados: listos.length, omitidos: omitidos.length,
        }, request);
      }
      const msgOmitidos = omitidos.length > 0 ? ` ${omitidos.length} quedaron en borrador porque les faltan datos para publicar.` : '';
      return NextResponse.json({
        message: `${listos.length} ${listos.length === 1 ? 'producto publicado' : 'productos publicados'}.${msgOmitidos}`,
        count: listos.length,
        omitidos,
      });
    }

    const result = await prisma.product.updateMany({
      where: { id: { in: ids }, deletedAt: null },
      data: { status: targetStatus, ...(targetStatus === 'ARCHIVED' ? { isFeatured: false } : {}) },
    });
    if (result.count > 0) revalidateStorefront();
    return NextResponse.json({
      message: `${result.count} ${result.count === 1 ? 'producto actualizado' : 'productos actualizados'}.`,
      count: result.count,
    });
  } catch (error: unknown) {
    console.error('Error bulk updating products:', error);
    return NextResponse.json({ error: 'Error al actualizar productos' }, { status: 500 });
  }
}
