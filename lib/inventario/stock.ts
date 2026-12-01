// G-78: servicio central de inventario y Kardex (`stock_movements`). Solo servidor.
// ÚNICO punto autorizado para modificar `products.stock` en toda la aplicación:
// toda venta, cancelación, cotización, ajuste rápido, edición en lote o lista de proveedor
// registra el movimiento (`delta`, `stockBefore`, `stockAfter`, motivo) en la misma transacción SQL.

import type { Prisma, StockMovementReason } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { revalidateStorefront } from '@/lib/revalidate-storefront';
import { publicarRecursoCambiado, publicarStock } from '@/lib/realtime/bus';

export const MAX_STOCK = 1_000_000;

export type Tx = Prisma.TransactionClient;

interface LockedProductRow {
  id: string;
  name: string;
  stock: number;
  productType: 'PHYSICAL' | 'DIGITAL';
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  updatedAt: Date;
}

async function lockProduct(tx: Tx, productId: string, incluirPapelera = false): Promise<LockedProductRow | null> {
  const rows = incluirPapelera
    ? await tx.$queryRaw<LockedProductRow[]>`
        SELECT id, name, stock, "productType", status, "updatedAt"
        FROM products
        WHERE id = ${productId}
        FOR UPDATE
      `
    : await tx.$queryRaw<LockedProductRow[]>`
        SELECT id, name, stock, "productType", status, "updatedAt"
        FROM products
        WHERE id = ${productId} AND "deletedAt" IS NULL
        FOR UPDATE
      `;
  return rows[0] ?? null;
}

/** Unidades apartadas por reservas vigentes, sin contar las de `excluirOrdenId`. */
export async function apartadoPorOtros(tx: Tx, productId: string, excluirOrdenId?: string): Promise<number> {
  const suma = await tx.stockReservation.aggregate({
    _sum: { quantity: true },
    where: {
      productId,
      expiresAt: { gt: new Date() },
      ...(excluirOrdenId ? { OR: [{ orderId: null }, { orderId: { not: excluirOrdenId } }] } : {}),
    },
  });
  return suma._sum.quantity ?? 0;
}

/** Apartado vigente por producto en una sola consulta `groupBy` (para tablas y fichas). */
export async function reservasVigentesPorProductos(
  productIds: string[],
  db: Pick<typeof prisma, 'stockReservation'> = prisma,
): Promise<Map<string, number>> {
  const ids = [...new Set(productIds)].filter(Boolean);
  const map = new Map<string, number>();
  if (ids.length === 0) return map;
  const rows = await db.stockReservation.groupBy({
    by: ['productId'],
    where: { productId: { in: ids }, expiresAt: { gt: new Date() } },
    _sum: { quantity: true },
  });
  for (const r of rows) map.set(r.productId, r._sum.quantity ?? 0);
  return map;
}

export type ResultadoCambioStock =
  | {
      ok: true;
      sinCambio: boolean;
      productId: string;
      name: string;
      status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
      stockBefore: number;
      stockAfter: number;
      delta: number;
      apartado: number;
      updatedAt: Date;
    }
  | {
      ok: false;
      motivo: 'no_existe' | 'digital' | 'sin_disponible' | 'bajo_apartado' | 'conflicto' | 'fuera_de_rango';
      stockActual?: number;
      apartado?: number;
      nuevoStock?: number;
      updatedAt?: Date;
    };

export interface AplicarDeltaParams {
  productId: string;
  delta: number;
  reason: StockMovementReason;
  actorId?: string | null;
  actorName?: string | null;
  orderId?: string | null;
  quoteId?: string | null;
  note?: string | null;
  /** En órdenes o cotizaciones exige `stockBefore >= -delta + apartado`. */
  exigirDisponibleConApartado?: boolean;
  excluirOrdenId?: string;
  /** Cuando un admin resta por debajo del apartado actual, exige confirmación explícita. */
  confirmarBajoApartado?: boolean;
  /** Solo para `DIGITAL_CODE_POOL`. */
  permitirDigital?: boolean;
  /** Permite devolver inventario aunque el producto esté en la papelera (`ORDER_CANCELLED`, `QUOTE_CLOSED`). */
  incluirPapelera?: boolean;
}

/** Aplica una suma o resta atómica con bloqueo de fila (`FOR UPDATE`) y registra el Kardex. */
export async function aplicarDeltaStock(tx: Tx, params: AplicarDeltaParams): Promise<ResultadoCambioStock> {
  if (!Number.isInteger(params.delta)) return { ok: false, motivo: 'fuera_de_rango' };
  const row = await lockProduct(tx, params.productId, params.incluirPapelera);
  if (!row) return { ok: false, motivo: 'no_existe' };
  if (row.productType === 'DIGITAL' && !params.permitirDigital) {
    return { ok: false, motivo: 'digital', stockActual: row.stock };
  }

  const stockBefore = row.stock;
  const stockAfter = stockBefore + params.delta;
  const apartado = params.delta < 0 ? await apartadoPorOtros(tx, params.productId, params.excluirOrdenId) : 0;

  if (params.exigirDisponibleConApartado && params.delta < 0) {
    if (stockBefore < -params.delta + apartado || stockAfter < 0) {
      return { ok: false, motivo: 'sin_disponible', stockActual: stockBefore, apartado };
    }
  }

  if (stockAfter < 0 || stockAfter > MAX_STOCK) {
    return { ok: false, motivo: 'fuera_de_rango', stockActual: stockBefore, nuevoStock: stockAfter };
  }

  if (!params.exigirDisponibleConApartado && params.delta < 0 && stockAfter < apartado && !params.confirmarBajoApartado) {
    return { ok: false, motivo: 'bajo_apartado', stockActual: stockBefore, apartado, nuevoStock: stockAfter };
  }

  if (params.delta === 0) {
    return {
      ok: true,
      sinCambio: true,
      productId: row.id,
      name: row.name,
      status: row.status,
      stockBefore,
      stockAfter,
      delta: 0,
      apartado,
      updatedAt: row.updatedAt,
    };
  }

  const updated = await tx.product.update({
    where: { id: params.productId },
    data: { stock: stockAfter },
    select: { updatedAt: true },
  });

  await tx.stockMovement.create({
    data: {
      productId: params.productId,
      delta: params.delta,
      stockBefore,
      stockAfter,
      reason: params.reason,
      actorId: params.actorId ?? null,
      actorName: params.actorName ?? null,
      orderId: params.orderId ?? null,
      quoteId: params.quoteId ?? null,
      note: params.note ? params.note.trim().slice(0, 300) || null : null,
    },
  });

  return {
    ok: true,
    sinCambio: false,
    productId: row.id,
    name: row.name,
    status: row.status,
    stockBefore,
    stockAfter,
    delta: params.delta,
    apartado,
    updatedAt: updated.updatedAt,
  };
}

export interface FijarStockParams {
  productId: string;
  nuevoStock: number;
  reason: StockMovementReason;
  baseUpdatedAt?: Date | null;
  expectedStock?: number;
  actorId?: string | null;
  actorName?: string | null;
  note?: string | null;
  confirmarBajoApartado?: boolean;
  supplierSyncedAt?: Date | null;
}

/** Fija un stock exacto verificando concurrencia optimista, reservas activas y registrando Kardex. */
export async function fijarStockExacto(tx: Tx, params: FijarStockParams): Promise<ResultadoCambioStock> {
  if (!Number.isInteger(params.nuevoStock) || params.nuevoStock < 0 || params.nuevoStock > MAX_STOCK) {
    return { ok: false, motivo: 'fuera_de_rango', nuevoStock: params.nuevoStock };
  }
  const row = await lockProduct(tx, params.productId);
  if (!row) return { ok: false, motivo: 'no_existe' };
  if (row.productType === 'DIGITAL') return { ok: false, motivo: 'digital', stockActual: row.stock };

  if (
    (params.baseUpdatedAt && row.updatedAt.getTime() !== params.baseUpdatedAt.getTime()) ||
    (params.expectedStock !== undefined && params.expectedStock !== row.stock)
  ) {
    return { ok: false, motivo: 'conflicto', stockActual: row.stock, updatedAt: row.updatedAt };
  }

  const apartado = await apartadoPorOtros(tx, params.productId);
  if (params.nuevoStock < apartado && !params.confirmarBajoApartado) {
    return { ok: false, motivo: 'bajo_apartado', stockActual: row.stock, apartado, nuevoStock: params.nuevoStock };
  }

  const delta = params.nuevoStock - row.stock;
  if (delta === 0) {
    if (params.supplierSyncedAt) {
      await tx.product.update({
        where: { id: params.productId },
        data: { supplierSyncedAt: params.supplierSyncedAt },
      });
    }
    return {
      ok: true,
      sinCambio: true,
      productId: row.id,
      name: row.name,
      status: row.status,
      stockBefore: row.stock,
      stockAfter: row.stock,
      delta: 0,
      apartado,
      updatedAt: row.updatedAt,
    };
  }

  const updated = await tx.product.update({
    where: { id: params.productId },
    data: {
      stock: params.nuevoStock,
      ...(params.supplierSyncedAt ? { supplierSyncedAt: params.supplierSyncedAt } : {}),
    },
    select: { updatedAt: true },
  });

  await tx.stockMovement.create({
    data: {
      productId: params.productId,
      delta,
      stockBefore: row.stock,
      stockAfter: params.nuevoStock,
      reason: params.reason,
      actorId: params.actorId ?? null,
      actorName: params.actorName ?? null,
      note: params.note ? params.note.trim().slice(0, 300) || null : null,
    },
  });

  return {
    ok: true,
    sinCambio: false,
    productId: row.id,
    name: row.name,
    status: row.status,
    stockBefore: row.stock,
    stockAfter: params.nuevoStock,
    delta,
    apartado,
    updatedAt: updated.updatedAt,
  };
}

/** Registra el movimiento inicial al crear un producto físico con existencia positiva. */
export async function registrarStockInicial(
  tx: Tx,
  params: { productId: string; stock: number; actorId?: string | null; actorName?: string | null; note?: string | null },
): Promise<void> {
  if (!Number.isInteger(params.stock) || params.stock <= 0) return;
  await tx.stockMovement.create({
    data: {
      productId: params.productId,
      delta: params.stock,
      stockBefore: 0,
      stockAfter: params.stock,
      reason: 'INITIAL_STOCK',
      actorId: params.actorId ?? null,
      actorName: params.actorName ?? null,
      note: params.note ? params.note.trim().slice(0, 300) || null : null,
    },
  });
}

/** Notifica a la tienda, al bus SSE de stock y opcionalmente al recurso del panel tras confirmar la transacción. */
export function notificarCambioStock(
  productIds: string[],
  opts?: {
    revalidar?: boolean;
    recursoPor?: { id: string; nombre: string };
    campos?: string[];
  },
): void {
  const ids = [...new Set(productIds)].filter(Boolean);
  if (ids.length === 0) return;
  if (opts?.revalidar !== false) revalidateStorefront();
  void publicarStock(ids);
  if (opts?.recursoPor) {
    for (const id of ids) {
      publicarRecursoCambiado(`product:${id}`, 'actualizado', opts.recursoPor, opts.campos ?? ['stock']);
    }
  }
}

export const ETIQUETA_MOTIVO_STOCK: Record<StockMovementReason, string> = {
  ORDER_PAID: 'Venta confirmada',
  ORDER_CANCELLED: 'Orden cancelada / devuelta',
  QUOTE_APPROVED: 'Cotización aprobada',
  QUOTE_CLOSED: 'Cotización cerrada',
  ADMIN_DELTA: 'Ajuste rápido (+/-)',
  ADMIN_SET: 'Conteo físico directo',
  ADMIN_EDIT: 'Edición de ficha',
  BULK_EDIT: 'Edición en lote',
  SUPPLIER_SYNC: 'Lista de proveedor',
  SUPPLIER_OUT_OF_LIST: 'Agotado en lista de proveedor',
  DIGITAL_CODE_POOL: 'Códigos digitales',
  INITIAL_STOCK: 'Stock inicial',
};
