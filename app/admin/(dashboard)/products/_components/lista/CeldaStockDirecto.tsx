'use client';

import { useId, useState } from 'react';
import { toast } from 'react-hot-toast';
import ModalDialog from '@/components/ui/ModalDialog';
import {
  IconoAdvertencia, IconoCerrar, IconoCheck, IconoEditar, IconoMas, IconoMenos, IconoReloj,
} from '@/components/iconos';
import {
  adminDato, adminError, adminIconButton, adminInput, adminLabel, adminModalBody, adminModalFooter,
  adminModalHeader, adminModalTitle, adminNotice, adminPrimaryButton, adminSecondaryButton, adminTab, adminTabList, adminTabScroll,
} from '@/lib/admin-ui';
import KardexProducto from '../KardexProducto';
import type { ProductoLista } from './tipos';

const DELTAS_RAPIDOS = [-5, -1, 1, 5, 10];

interface Props {
  p: ProductoLista;
  stockBajo: number;
  puedeEditar: boolean;
  onActualizado: (productoId: string, nuevoStock: number, nuevoUpdatedAt: string, reservedStock?: number) => void;
}

/**
 * G-78 (Dolor #1): edición directa del stock desde la primera pantalla de Productos.
 * Permite ajuste rápido (+/- atómico, compatible con ventas en vivo) o conteo físico exacto (con OCC y alerta de apartado),
 * además de consultar el Kardex del producto.
 */
export default function CeldaStockDirecto({ p, stockBajo, puedeEditar, onActualizado }: Props) {
  const tituloId = useId();
  const [abierto, setAbierto] = useState(false);
  const [pestana, setPestana] = useState<'delta' | 'exacto' | 'kardex'>('delta');
  const [delta, setDelta] = useState('1');
  const [exacto, setExacto] = useState(String(p.stock));
  const [nota, setNota] = useState('');
  const [stockVivo, setStockVivo] = useState(p.stock);
  const [apartadoVivo, setApartadoVivo] = useState(p.reservedStock);
  const [versionViva, setVersionViva] = useState(p.updatedAt);
  const [bajoApartado, setBajoApartado] = useState<{ apartado: number; nuevoStock: number } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  if (p.productType === 'DIGITAL') {
    return <span className="text-sm text-muted">Digital</span>;
  }

  const tono = p.stock <= 0 ? 'text-deal font-semibold' : p.stock <= stockBajo ? 'text-warning-strong font-semibold' : 'text-ink';
  const etiquetaStock = (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className={`text-sm tabular-nums ${tono}`}>
        {p.stock <= 0 ? 'Sin stock' : `${p.stock} u.`}
      </span>
      {p.reservedStock > 0 && (
        <span className={adminDato} title="Unidades apartadas por pagos pendientes de verificar">
          {p.reservedStock} apart.
        </span>
      )}
    </span>
  );

  if (!puedeEditar) return etiquetaStock;

  const abrir = () => {
    setStockVivo(p.stock);
    setApartadoVivo(p.reservedStock);
    setVersionViva(p.updatedAt);
    setExacto(String(p.stock));
    setDelta('1');
    setNota('');
    setBajoApartado(null);
    setError('');
    setPestana('delta');
    setAbierto(true);
  };

  const deltaNum = /^-?\d+$/.test(delta.trim()) ? Number(delta.trim()) : NaN;
  const exactoNum = /^\d+$/.test(exacto.trim()) ? Number(exacto.trim()) : NaN;
  const previstoDelta = Number.isInteger(deltaNum) ? stockVivo + deltaNum : null;

  const guardar = async (confirmarBajoApartado = false) => {
    setError('');
    if (pestana === 'delta') {
      if (!Number.isInteger(deltaNum) || deltaNum === 0) {
        setError('Escribe cuánto sumar o restar (distinto de 0)');
        return;
      }
      if (stockVivo + deltaNum < 0) {
        setError(`No puede quedar negativo (stock actual: ${stockVivo})`);
        return;
      }
    } else if (pestana === 'exacto') {
      if (!Number.isInteger(exactoNum) || exactoNum < 0) {
        setError('Escribe un número entero desde 0');
        return;
      }
    }

    setGuardando(true);
    try {
      const payload = pestana === 'delta'
        ? { modo: 'delta', delta: deltaNum, nota: nota.trim() || undefined, confirmarBajoApartado }
        : { modo: 'exacto', stock: exactoNum, baseUpdatedAt: versionViva, nota: nota.trim() || undefined, confirmarBajoApartado };

      const r = await fetch(`/api/admin/products/${p.id}/stock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await r.json().catch(() => ({}));

      if (r.status === 409 && data.codigo === 'bajo_apartado') {
        setApartadoVivo(Number(data.apartado) || apartadoVivo);
        setBajoApartado({ apartado: Number(data.apartado) || 0, nuevoStock: Number(data.nuevoStock) || 0 });
        return;
      }
      if (r.status === 409 && data.codigo === 'conflicto') {
        const real = Number(data.stockActual);
        if (Number.isInteger(real)) setStockVivo(real);
        if (data.updatedAt) setVersionViva(String(data.updatedAt));
        setError(data.error || 'El stock cambió mientras editabas');
        return;
      }
      if (!r.ok) {
        setError(data.error || 'No se pudo guardar el stock');
        return;
      }

      const finalStock = Number(data.stock);
      const finalUpdated = String(data.updatedAt || new Date().toISOString());
      onActualizado(p.id, finalStock, finalUpdated, typeof data.reservedStock === 'number' ? data.reservedStock : undefined);
      toast.success(`${p.name}: stock en ${finalStock} u.`);
      setAbierto(false);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        aria-label={`Editar stock de ${p.name} (actual ${p.stock})`}
        className="group inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500"
      >
        {etiquetaStock}
        <IconoEditar className="h-3.5 w-3.5 shrink-0 text-subtle transition-colors group-hover:text-brand-600" aria-hidden="true" />
      </button>

      {abierto && (
        <ModalDialog open onClose={() => setAbierto(false)} ariaLabelledBy={tituloId} size="md">
          <div className={adminModalHeader}>
            <div className="min-w-0">
              <h2 id={tituloId} className={adminModalTitle}>Ajustar existencia</h2>
              <p className="truncate text-xs text-muted">{p.name} · Actual: <strong className="text-ink tabular-nums">{stockVivo} u.</strong></p>
            </div>
            <button type="button" onClick={() => setAbierto(false)} className={`${adminIconButton} h-11 w-11 shrink-0`} aria-label="Cerrar">
              <IconoCerrar className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className={`${adminModalBody} space-y-4`}>
            <div className={adminTabScroll}>
              <div className={`${adminTabList} w-full grid grid-cols-3`} role="tablist" aria-label="Modo de ajuste">
                <button type="button" role="tab" aria-selected={pestana === 'delta'} onClick={() => { setPestana('delta'); setBajoApartado(null); setError(''); }} className={`${adminTab(pestana === 'delta')} justify-center px-2! text-xs! sm:px-3.5! sm:text-sm!`}>
                  Sumar / restar
                </button>
                <button type="button" role="tab" aria-selected={pestana === 'exacto'} onClick={() => { setPestana('exacto'); setExacto(String(stockVivo)); setBajoApartado(null); setError(''); }} className={`${adminTab(pestana === 'exacto')} justify-center px-2! text-xs! sm:px-3.5! sm:text-sm!`}>
                  Conteo exacto
                </button>
                <button type="button" role="tab" aria-selected={pestana === 'kardex'} onClick={() => { setPestana('kardex'); setError(''); }} className={`${adminTab(pestana === 'kardex')} justify-center px-2! text-xs! sm:px-3.5! sm:text-sm!`}>
                  <IconoReloj className="h-4 w-4 shrink-0" aria-hidden="true" /> Kardex
                </button>
              </div>
            </div>

            {pestana === 'kardex' ? (
              <KardexProducto productId={p.id} recargar={versionViva} compacto />
            ) : (
              <>
                {apartadoVivo > 0 && (
                  <p className={`${adminNotice('neutral')} text-xs`}>
                    Hay <strong className="tabular-nums">{apartadoVivo} {apartadoVivo === 1 ? 'unidad apartada' : 'unidades apartadas'}</strong> por órdenes en verificación de pago.
                  </p>
                )}

                {pestana === 'delta' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {DELTAS_RAPIDOS.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => { setDelta(String(d)); setBajoApartado(null); setError(''); }}
                          className={`min-h-11 min-w-12 rounded-lg border px-3 text-sm font-semibold tabular-nums transition-colors ${
                            delta === String(d) ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink hover:bg-surface'
                          }`}
                        >
                          {d > 0 ? `+${d}` : d}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => { setDelta(String((Number.isInteger(deltaNum) ? deltaNum : 0) - 1)); setBajoApartado(null); }}
                        aria-label="Restar 1 al ajuste"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-ink hover:bg-surface"
                      >
                        <IconoMenos className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <label htmlFor="stock-delta-input" className="sr-only">Cantidad a sumar o restar</label>
                        <input
                          id="stock-delta-input"
                          type="text"
                          inputMode="numeric"
                          value={delta}
                          onChange={(e) => { setDelta(e.target.value.replace(/[^\d-]/g, '')); setBajoApartado(null); }}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void guardar(); } }}
                          className={`${adminInput()} text-center text-base font-bold tabular-nums`}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => { setDelta(String((Number.isInteger(deltaNum) ? deltaNum : 0) + 1)); setBajoApartado(null); }}
                        aria-label="Sumar 1 al ajuste"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-ink hover:bg-surface"
                      >
                        <IconoMas className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="text-sm text-muted">
                      Resultado:{' '}
                      <strong className="tabular-nums text-ink">
                        {previstoDelta !== null ? `${stockVivo} → ${Math.max(0, previstoDelta)} u.` : '—'}
                      </strong>{' '}
                      <span className="text-xs">(si entra una venta al mismo tiempo, se suman sin pisarse)</span>
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label htmlFor="stock-exacto-input" className={adminLabel}>Existencia física contada</label>
                    <input
                      id="stock-exacto-input"
                      type="text"
                      inputMode="numeric"
                      value={exacto}
                      onChange={(e) => { setExacto(e.target.value.replace(/\D/g, '')); setBajoApartado(null); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void guardar(); } }}
                      className={`${adminInput()} max-w-44 text-base font-bold tabular-nums`}
                    />
                    <p className="text-xs text-muted">
                      {Number.isInteger(exactoNum) ? `${stockVivo} → ${exactoNum} u.` : 'Escribe las unidades totales en estante.'}
                    </p>
                  </div>
                )}

                <div>
                  <label htmlFor="stock-nota-input" className={adminLabel}>Motivo breve (opcional)</label>
                  <input
                    id="stock-nota-input"
                    type="text"
                    maxLength={120}
                    value={nota}
                    onChange={(e) => setNota(e.target.value)}
                    placeholder="Ej: Reposición, conteo semanal, garantía…"
                    className={adminInput()}
                  />
                </div>

                {bajoApartado && (
                  <div className={`${adminNotice('warning')} flex items-start gap-2.5`} role="alert">
                    <IconoAdvertencia className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <div className="space-y-2">
                      <p className="text-xs font-semibold">
                        Dejar el stock en {bajoApartado.nuevoStock} u. queda por debajo de las {bajoApartado.apartado} unidades apartadas por pagos pendientes.
                      </p>
                      <button type="button" onClick={() => void guardar(true)} disabled={guardando} className={adminPrimaryButton}>
                        Confirmar y dejar en {bajoApartado.nuevoStock} u.
                      </button>
                    </div>
                  </div>
                )}

                {error && <p className={adminError} role="alert">{error}</p>}
              </>
            )}
          </div>

          {pestana !== 'kardex' && (
            <div className={adminModalFooter}>
              <button type="button" onClick={() => setAbierto(false)} className={adminSecondaryButton}>Cancelar</button>
              <button
                type="button"
                disabled={guardando || (pestana === 'delta' ? (!Number.isInteger(deltaNum) || deltaNum === 0) : !Number.isInteger(exactoNum))}
                onClick={() => void guardar(false)}
                className={adminPrimaryButton}
              >
                <IconoCheck className="h-4 w-4" aria-hidden="true" />
                {guardando ? 'Guardando…' : pestana === 'delta' && previstoDelta !== null
                  ? `Guardar ${stockVivo} → ${Math.max(0, previstoDelta)}`
                  : 'Guardar stock'}
              </button>
            </div>
          )}
        </ModalDialog>
      )}
    </>
  );
}
