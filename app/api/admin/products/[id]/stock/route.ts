import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isAuthorized } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { registrarAccionAdmin } from '@/lib/audit-log';
import { leerVersionBase, nombreDeSesion } from '@/lib/edicion/servidor';
import {
  ETIQUETA_MOTIVO_STOCK,
  MAX_STOCK,
  aplicarDeltaStock,
  fijarStockExacto,
  notificarCambioStock,
  reservasVigentesPorProductos,
} from '@/lib/inventario/stock';

type Ctx = { params: Promise<{ id: string }> };

function enteroEstricto(valor: unknown): number | null {
  if (typeof valor === 'number') return Number.isInteger(valor) ? valor : null;
  if (typeof valor === 'string') {
    const t = valor.trim();
    if (!/^-?\d+$/.test(t)) return null;
    const n = Number(t);
    return Number.isSafeInteger(n) ? n : null;
  }
  return null;
}

/** GET /api/admin/products/[id]/stock — stock actual, apartado vigente y últimos 50 movimientos (Kardex). */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const session = await getServerSession(authOptions);
  if (!isAuthorized(session, 'MANAGE_PRODUCTS')) {
    return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
  }
  const { id } = await params;
  const producto = await prisma.product.findUnique({
    where: { id },
    select: { id: true, name: true, sku: true, stock: true, productType: true, updatedAt: true, deletedAt: true },
  });
  if (!producto) return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });

  const [reservas, movimientosDb] = await Promise.all([
    reservasVigentesPorProductos([id]),
    prisma.stockMovement.findMany({
      where: { productId: id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
  ]);

  const orderIds = [...new Set(movimientosDb.map((m) => m.orderId).filter((x): x is string => Boolean(x)))];
  const quoteIds = [...new Set(movimientosDb.map((m) => m.quoteId).filter((x): x is string => Boolean(x)))];

  const [ordenes, cotizaciones] = await Promise.all([
    orderIds.length > 0
      ? prisma.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, orderNumber: true } })
      : Promise.resolve([]),
    quoteIds.length > 0
      ? prisma.quote.findMany({ where: { id: { in: quoteIds } }, select: { id: true, number: true } })
      : Promise.resolve([]),
  ]);
  const ordenPorId = new Map(ordenes.map((o) => [o.id, o.orderNumber]));
  const cotiPorId = new Map(cotizaciones.map((c) => [c.id, c.number]));

  return NextResponse.json({
    id: producto.id,
    name: producto.name,
    sku: producto.sku,
    stock: producto.stock,
    reservedStock: reservas.get(id) ?? 0,
    productType: producto.productType,
    updatedAt: producto.updatedAt.toISOString(),
    movimientos: movimientosDb.map((m) => ({
      id: m.id,
      delta: m.delta,
      stockBefore: m.stockBefore,
      stockAfter: m.stockAfter,
      reason: m.reason,
      reasonLabel: ETIQUETA_MOTIVO_STOCK[m.reason],
      actorName: m.actorName,
      orderId: m.orderId,
      orderNumber: m.orderId ? ordenPorId.get(m.orderId) ?? null : null,
      quoteId: m.quoteId,
      quoteNumber: m.quoteId ? cotiPorId.get(m.quoteId) ?? null : null,
      note: m.note,
      createdAt: m.createdAt.toISOString(),
    })),
  });
}

/** POST /api/admin/products/[id]/stock — ajuste rápido (+/-) atómico o conteo físico exacto con OCC. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const session = await getServerSession(authOptions);
  if (!isAuthorized(session, 'MANAGE_PRODUCTS')) {
    return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
  }
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 });

  const modo = body.modo === 'delta' || body.modo === 'exacto' ? body.modo : null;
  if (!modo) return NextResponse.json({ error: 'Modo inválido: usa "delta" o "exacto"' }, { status: 400 });

  const nota = typeof body.nota === 'string' ? body.nota.trim().slice(0, 300) : null;
  const confirmarBajoApartado = body.confirmarBajoApartado === true;
  const quien = { id: session!.user.id, nombre: nombreDeSesion(session) };

  if (modo === 'delta') {
    const delta = enteroEstricto(body.delta);
    if (delta === null || delta === 0 || delta < -MAX_STOCK || delta > MAX_STOCK) {
      return NextResponse.json({ error: 'Cantidad de ajuste inválida (debe ser un entero distinto de 0)' }, { status: 400 });
    }
    const res = await prisma.$transaction((tx) =>
      aplicarDeltaStock(tx, {
        productId: id,
        delta,
        reason: 'ADMIN_DELTA',
        actorId: quien.id,
        actorName: quien.nombre,
        note: nota,
        confirmarBajoApartado,
      }),
    );

    if (!res.ok) {
      if (res.motivo === 'no_existe') return NextResponse.json({ error: 'Producto no encontrado o en la papelera' }, { status: 404 });
      if (res.motivo === 'digital') return NextResponse.json({ error: 'El stock de un producto digital se controla por sus códigos' }, { status: 400 });
      if (res.motivo === 'fuera_de_rango') {
        return NextResponse.json({ error: `El stock quedaría fuera de rango (0 a ${MAX_STOCK.toLocaleString('es-VE')}). Actual: ${res.stockActual}` }, { status: 400 });
      }
      if (res.motivo === 'bajo_apartado') {
        return NextResponse.json({
          error: `Hay ${res.apartado} ${res.apartado === 1 ? 'unidad apartada' : 'unidades apartadas'} por pagos en verificación. Dejar el stock en ${res.nuevoStock} afectaría lo apartado.`,
          codigo: 'bajo_apartado',
          apartado: res.apartado,
          stockActual: res.stockActual,
          nuevoStock: res.nuevoStock,
        }, { status: 409 });
      }
      return NextResponse.json({ error: 'No se pudo ajustar el stock' }, { status: 409 });
    }

    if (!res.sinCambio) {
      notificarCambioStock([id], { revalidar: res.status === 'PUBLISHED', recursoPor: quien, campos: ['stock'] });
      await registrarAccionAdmin(session, 'PRODUCT_STOCK_CHANGED', { type: 'PRODUCT', id }, {
        origen: 'Ajuste directo (+/-)',
        producto: res.name,
        antes: res.stockBefore,
        despues: res.stockAfter,
        delta: res.delta,
        ...(nota ? { nota } : {}),
      }, request);
    }

    return NextResponse.json({
      ok: true,
      stock: res.stockAfter,
      stockBefore: res.stockBefore,
      delta: res.delta,
      reservedStock: res.apartado,
      updatedAt: res.updatedAt.toISOString(),
    });
  }

  const nuevoStock = enteroEstricto(body.stock);
  if (nuevoStock === null || nuevoStock < 0 || nuevoStock > MAX_STOCK) {
    return NextResponse.json({ error: `Stock inválido: escribe un entero entre 0 y ${MAX_STOCK.toLocaleString('es-VE')}` }, { status: 400 });
  }
  const base = leerVersionBase(body.baseUpdatedAt);
  if (base === 'invalida') return NextResponse.json({ error: 'Versión inválida' }, { status: 400 });
  const expectedStock = body.expectedStock !== undefined ? enteroEstricto(body.expectedStock) : null;
  if (body.expectedStock !== undefined && expectedStock === null) {
    return NextResponse.json({ error: 'Stock base inválido' }, { status: 400 });
  }

  const res = await prisma.$transaction((tx) =>
    fijarStockExacto(tx, {
      productId: id,
      nuevoStock,
      reason: 'ADMIN_SET',
      baseUpdatedAt: base,
      expectedStock: expectedStock ?? undefined,
      actorId: quien.id,
      actorName: quien.nombre,
      note: nota,
      confirmarBajoApartado,
    }),
  );

  if (!res.ok) {
    if (res.motivo === 'no_existe') return NextResponse.json({ error: 'Producto no encontrado o en la papelera' }, { status: 404 });
    if (res.motivo === 'digital') return NextResponse.json({ error: 'El stock de un producto digital se controla por sus códigos' }, { status: 400 });
    if (res.motivo === 'conflicto') {
      return NextResponse.json({
        error: `El stock cambió mientras editabas (ahora hay ${res.stockActual} u.). Revisa antes de guardar el conteo.`,
        codigo: 'conflicto',
        stockActual: res.stockActual,
        updatedAt: res.updatedAt?.toISOString() ?? null,
      }, { status: 409 });
    }
    if (res.motivo === 'bajo_apartado') {
      return NextResponse.json({
        error: `Hay ${res.apartado} ${res.apartado === 1 ? 'unidad apartada' : 'unidades apartadas'} por pagos en verificación. Dejar el stock en ${res.nuevoStock} afectaría lo apartado.`,
        codigo: 'bajo_apartado',
        apartado: res.apartado,
        stockActual: res.stockActual,
        nuevoStock: res.nuevoStock,
      }, { status: 409 });
    }
    return NextResponse.json({ error: 'Stock fuera de rango' }, { status: 400 });
  }

  if (!res.sinCambio) {
    notificarCambioStock([id], { revalidar: res.status === 'PUBLISHED', recursoPor: quien, campos: ['stock'] });
    await registrarAccionAdmin(session, 'PRODUCT_STOCK_CHANGED', { type: 'PRODUCT', id }, {
      origen: 'Conteo físico directo',
      producto: res.name,
      antes: res.stockBefore,
      despues: res.stockAfter,
      delta: res.delta,
      ...(nota ? { nota } : {}),
    }, request);
  }

  return NextResponse.json({
    ok: true,
    stock: res.stockAfter,
    stockBefore: res.stockBefore,
    delta: res.delta,
    reservedStock: res.apartado,
    updatedAt: res.updatedAt.toISOString(),
  });
}
