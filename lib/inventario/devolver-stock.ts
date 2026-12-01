// G-78: devolución de stock por cancelación/reembolso de una orden. Solo servidor.
// Vive aparte de `lib/order-admin.ts` porque ese módulo lo importan componentes cliente
// (PildoraEstadoOrden) y no puede depender de `lib/inventario/stock.ts` (revalidatePath).

import type { Prisma } from '@prisma/client';
import { aplicarDeltaStock } from '@/lib/inventario/stock';

export type LineaOrden = { productId: string; quantity: number };

/**
 * Devuelve al stock lo que se había descontado, solo de productos físicos.
 * Antes se devolvía siempre: órdenes sin pagar (que nunca descontaron) y productos digitales
 * terminaban sumando existencias que no existían. Cada devolución queda en el Kardex.
 */
export async function devolverStock(
  tx: Prisma.TransactionClient,
  lineas: LineaOrden[],
  orderId?: string,
): Promise<void> {
  for (const linea of lineas) {
    if (!Number.isInteger(linea.quantity) || linea.quantity <= 0) continue;
    await aplicarDeltaStock(tx, {
      productId: linea.productId,
      delta: linea.quantity,
      reason: 'ORDER_CANCELLED',
      orderId: orderId ?? null,
      incluirPapelera: true,
    });
  }
}
