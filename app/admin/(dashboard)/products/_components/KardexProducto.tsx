'use client';

import { useCallback, useState } from 'react';
import { IconoReloj } from '@/components/iconos';
import { adminDato, adminEmpty, adminNotice, adminSpinner } from '@/lib/admin-ui';
import { useCargarAlMontar } from '@/lib/hooks/useCargarAlMontar';

export interface MovimientoKardex {
  id: string;
  delta: number;
  stockBefore: number;
  stockAfter: number;
  reason: string;
  reasonLabel: string;
  actorName: string | null;
  orderId: string | null;
  orderNumber: string | null;
  quoteId: string | null;
  quoteNumber: string | null;
  note: string | null;
  createdAt: string;
}

export interface RespuestaStockProducto {
  id: string;
  name: string;
  sku: string;
  stock: number;
  reservedStock: number;
  productType: string;
  updatedAt: string;
  movimientos: MovimientoKardex[];
}

const fechaHora = new Intl.DateTimeFormat('es-VE', {
  timeZone: 'America/Caracas',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

export default function KardexProducto({
  productId,
  recargar,
  compacto = false,
}: {
  productId: string;
  recargar?: string | number | null;
  compacto?: boolean;
}) {
  const [datos, setDatos] = useState<RespuestaStockProducto | null>(null);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setError('');
    const r = await fetch(`/api/admin/products/${productId}/stock`, { cache: 'no-store' }).catch(() => null);
    if (!r) {
      setError('No se pudieron cargar los movimientos de inventario');
      return;
    }
    const json = await r.json().catch(() => null);
    if (!r.ok || !json) {
      setError(json?.error || 'No se pudo cargar el Kardex');
      return;
    }
    setDatos(json as RespuestaStockProducto);
  }, [productId]);

  useCargarAlMontar(cargar, [cargar, recargar]);

  if (error) return <p className={adminNotice('danger')}>{error}</p>;
  if (!datos) {
    return (
      <div className="flex justify-center py-8" role="status" aria-label="Cargando movimientos de stock">
        <div className={adminSpinner} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm">
        <span>
          Existencia actual: <strong className="tabular-nums text-ink">{datos.stock} u.</strong>
        </span>
        {datos.reservedStock > 0 && (
          <span className={adminDato}>
            {datos.reservedStock} {datos.reservedStock === 1 ? 'apartada' : 'apartadas'} por pagos en verificación
          </span>
        )}
      </div>

      {datos.movimientos.length === 0 ? (
        <div className={adminEmpty}>
          <IconoReloj className="mb-2 h-6 w-6 text-subtle" aria-hidden="true" />
          <p className="font-semibold text-ink">Sin movimientos registrados todavía</p>
          <p className="mt-1 text-xs text-muted">
            Cada venta, cancelación, ajuste manual o carga de proveedor quedará aquí.
          </p>
        </div>
      ) : (
        <ol className={`divide-y divide-line rounded-xl border border-line bg-white ${compacto ? 'max-h-80 overflow-y-auto' : ''}`}>
          {datos.movimientos.map((m) => {
            const positivo = m.delta > 0;
            return (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">
                    {m.reasonLabel}
                    {m.orderNumber && <span className="ml-1.5 font-mono text-xs text-brand-700">#{m.orderNumber}</span>}
                    {m.quoteNumber && <span className="ml-1.5 font-mono text-xs text-brand-700">Cot. {m.quoteNumber}</span>}
                  </p>
                  <p className="text-xs text-muted">
                    {m.actorName ?? 'Sistema'} · {fechaHora.format(new Date(m.createdAt))}
                    {m.note ? ` · "${m.note}"` : ''}
                  </p>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${positivo ? 'bg-success-strong text-white' : 'bg-deal text-white'}`}>
                    {positivo ? `+${m.delta}` : m.delta}
                  </span>
                  <p className="mt-0.5 text-xs text-muted">
                    {m.stockBefore} → <strong className="text-ink">{m.stockAfter}</strong> u.
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
