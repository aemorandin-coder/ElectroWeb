// Reservas de stock que apartan de verdad (C-132). Solo servidor, dentro de una transacción.
// G-78: delega el descuento en el servicio central de inventario (`lib/inventario/stock.ts`) para registrar el Kardex.

import { Prisma } from '@prisma/client';
import { apartadoPorOtros, aplicarDeltaStock } from '@/lib/inventario/stock';

type Tx = Prisma.TransactionClient;

export { apartadoPorOtros };

/**
 * Descuenta `cantidad` si alcanza lo que no está apartado por otras órdenes. Devuelve false si no alcanza
 * (sin tocar nada). Bloquea la fila con `FOR UPDATE` y registra el movimiento en `stock_movements`.
 */
export async function descontarDisponible(
  tx: Tx,
  productId: string,
  cantidad: number,
  excluirOrdenId?: string,
  meta?: { orderId?: string; quoteId?: string },
): Promise<boolean> {
  if (!Number.isInteger(cantidad) || cantidad <= 0) return false;
  const r = await aplicarDeltaStock(tx, {
    productId,
    delta: -cantidad,
    reason: meta?.quoteId ? 'QUOTE_APPROVED' : 'ORDER_PAID',
    exigirDisponibleConApartado: true,
    excluirOrdenId,
    orderId: meta?.orderId ?? null,
    quoteId: meta?.quoteId ?? null,
  });
  return r.ok;
}

/** ¿Hay `cantidad` sin apartar? Para crear una reserva nueva. */
export async function hayDisponible(tx: Tx, productId: string, cantidad: number): Promise<boolean> {
  const producto = await tx.product.findUnique({ where: { id: productId }, select: { stock: true } });
  const apartado = await apartadoPorOtros(tx, productId);
  return (producto?.stock ?? 0) - apartado >= cantidad;
}
