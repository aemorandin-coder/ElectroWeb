'use client';

import { useId, useState } from 'react';
import { toast } from 'react-hot-toast';
import ModalDialog from '@/components/ui/ModalDialog';
import { IconoAdvertencia, IconoCerrar, IconoCheck, IconoEditar } from '@/components/iconos';
import {
  adminError, adminIconButton, adminInput, adminLabel, adminModalBody, adminModalFooter,
  adminModalHeader, adminModalTitle, adminPrimaryButton, adminSecondaryButton,
} from '@/lib/admin-ui';
import { formatUSD, formatVES } from '@/lib/currency';
import { desglosePrecio, formatMargen, precioSugerido } from '@/lib/precio-sugerido';
import type { ProductoLista } from './tipos';

interface Props {
  p: ProductoLista;
  tasaVES: number;
  ivaPercent: number;
  puedeEditar: boolean;
  onActualizado: (productoId: string, precioNuevo: number, tachadoNuevo: number | null, updatedAt: string) => void;
}

/**
 * G-78: clic directo en el precio para ajustarlo desde la lista sin abrir el editor completo ni revalidar medidas.
 */
export default function CeldaPrecioDirecto({ p, tasaVES, ivaPercent, puedeEditar, onActualizado }: Props) {
  const tituloId = useId();
  const [abierto, setAbierto] = useState(false);
  const [precioTxt, setPrecioTxt] = useState('');
  const [tachadoTxt, setTachadoTxt] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const contenidoPrecio = (
    <span className="block whitespace-nowrap">
      <span className="font-semibold tabular-nums text-ink">
        {p.hasVariants && <span className="mr-1 text-xs font-normal text-muted">desde</span>}
        {formatUSD(p.priceUSD)}
      </span>
      {p.compareAtPriceUSD && p.compareAtPriceUSD > p.priceUSD && (
        <span className="ml-1 text-xs text-muted line-through tabular-nums">{formatUSD(p.compareAtPriceUSD)}</span>
      )}
      {tasaVES > 0 && <span className="block text-xs tabular-nums text-muted">{formatVES(p.priceUSD * tasaVES)}</span>}
    </span>
  );

  if (!puedeEditar || p.productType === 'DIGITAL' || p.hasVariants) {
    return contenidoPrecio;
  }

  const abrir = () => {
    setPrecioTxt(String(p.priceUSD).replace('.', ','));
    setTachadoTxt(p.compareAtPriceUSD ? String(p.compareAtPriceUSD).replace('.', ',') : '');
    setError('');
    setAbierto(true);
  };

  const numPrecio = Number.parseFloat(precioTxt.replace(',', '.'));
  const numTachado = tachadoTxt.trim() ? Number.parseFloat(tachadoTxt.replace(',', '.')) : null;
  const sugerido = p.costPerItem && p.costPerItem > 0 ? precioSugerido(p.costPerItem, ivaPercent) : null;
  const desglose = Number.isFinite(numPrecio) && numPrecio > 0 && p.costPerItem && p.costPerItem > 0
    ? desglosePrecio(numPrecio, p.costPerItem, ivaPercent)
    : null;

  const guardar = async () => {
    setError('');
    if (!Number.isFinite(numPrecio) || numPrecio <= 0) {
      setError('El precio debe ser mayor a $0');
      return;
    }
    if (numTachado !== null && (!Number.isFinite(numTachado) || numTachado <= numPrecio)) {
      setError('El precio tachado debe ser mayor al precio de venta');
      return;
    }

    setGuardando(true);
    try {
      const r = await fetch(`/api/products/${p.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priceUSD: numPrecio,
          compareAtPriceUSD: numTachado,
          baseUpdatedAt: p.updatedAt,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(data.error || 'No se pudo actualizar el precio');
        return;
      }
      const finalPrecio = Number(data.priceUSD ?? numPrecio);
      const finalTachado = data.compareAtPriceUSD != null ? Number(data.compareAtPriceUSD) : null;
      onActualizado(p.id, finalPrecio, finalTachado, String(data.updatedAt || new Date().toISOString()));
      toast.success(`${p.name}: ${formatUSD(finalPrecio)}`);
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
        aria-label={`Editar precio de ${p.name} (actual ${formatUSD(p.priceUSD)})`}
        className="group inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500"
      >
        {contenidoPrecio}
        <IconoEditar className="h-3.5 w-3.5 shrink-0 text-subtle transition-colors group-hover:text-brand-600" aria-hidden="true" />
      </button>

      {abierto && (
        <ModalDialog open onClose={() => setAbierto(false)} ariaLabelledBy={tituloId} size="sm">
          <div className={adminModalHeader}>
            <div className="min-w-0">
              <h2 id={tituloId} className={adminModalTitle}>Cambiar precio</h2>
              <p className="truncate text-xs text-muted">{p.name}</p>
            </div>
            <button type="button" onClick={() => setAbierto(false)} className={`${adminIconButton} h-11 w-11 shrink-0`} aria-label="Cerrar">
              <IconoCerrar className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className={`${adminModalBody} space-y-4`}>
            <div>
              <label htmlFor="precio-directo-input" className={adminLabel}>Precio de venta (USD)</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">$</span>
                <input
                  id="precio-directo-input"
                  type="text"
                  inputMode="decimal"
                  value={precioTxt}
                  onChange={(e) => setPrecioTxt(e.target.value.replace(/[^\d.,]/g, ''))}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void guardar(); } }}
                  className={`${adminInput()} pl-7 text-base font-bold tabular-nums`}
                  autoFocus
                />
              </div>
              {tasaVES > 0 && Number.isFinite(numPrecio) && numPrecio > 0 && (
                <p className="mt-1 text-xs text-muted tabular-nums">Equivale a {formatVES(numPrecio * tasaVES)}</p>
              )}
            </div>

            {sugerido !== null && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs">
                <span>
                  Costo: <strong>{formatUSD(p.costPerItem!)}</strong> · Sugerido (+30%{ivaPercent > 0 ? ` + IVA` : ''}):{' '}
                  <strong className="tabular-nums">{formatUSD(sugerido)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setPrecioTxt(sugerido.toFixed(2).replace('.', ','))}
                  className="font-semibold text-brand-700 underline"
                >
                  Usar
                </button>
              </div>
            )}

            {desglose && desglose.margenPercent !== null && desglose.gananciaUSD !== null && (
              <div className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-semibold ${
                desglose.margenPercent <= 0 ? 'border-deal/30 bg-deal-bg text-deal' : 'border-success-strong/20 bg-success-strong/5 text-success-strong'
              }`}>
                {desglose.margenPercent <= 0 && <IconoAdvertencia className="h-4 w-4 shrink-0" aria-hidden="true" />}
                <span>
                  Margen: {formatMargen(desglose.margenPercent)} ({formatUSD(desglose.gananciaUSD)} por unidad)
                </span>
              </div>
            )}

            <div>
              <label htmlFor="precio-tachado-input" className={adminLabel}>Precio anterior / tachado (opcional)</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">$</span>
                <input
                  id="precio-tachado-input"
                  type="text"
                  inputMode="decimal"
                  value={tachadoTxt}
                  onChange={(e) => setTachadoTxt(e.target.value.replace(/[^\d.,]/g, ''))}
                  placeholder="Vacío si no está en oferta"
                  className={`${adminInput()} pl-7 tabular-nums`}
                />
              </div>
            </div>

            {error && <p className={adminError} role="alert">{error}</p>}
          </div>

          <div className={adminModalFooter}>
            <button type="button" onClick={() => setAbierto(false)} className={adminSecondaryButton}>Cancelar</button>
            <button type="button" onClick={() => void guardar()} disabled={guardando} className={adminPrimaryButton}>
              <IconoCheck className="h-4 w-4" aria-hidden="true" /> {guardando ? 'Guardando…' : 'Guardar precio'}
            </button>
          </div>
        </ModalDialog>
      )}
    </>
  );
}
