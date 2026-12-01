'use client';

import { useId, useState } from 'react';
import ModalDialog from '@/components/ui/ModalDialog';
import { IconoAdvertencia, IconoCerrar, IconoCheck, IconoGuardar } from '@/components/iconos';
import {
  adminIconButton, adminModalBody, adminModalFooter, adminModalHeader, adminModalTitle,
  adminNotice, adminPrimaryButton, adminSecondaryButton,
} from '@/lib/admin-ui';
import { formatUSD } from '@/lib/currency';
import { desglosePrecio } from '@/lib/precio-sugerido';
import { parseDimensionesCaja } from '@/lib/productos/reglas-publicacion';
import type { BorradorFilaLote, Categoria, ProductoLista } from './tipos';

export interface CambioLoteResumen {
  id: string;
  nombre: string;
  cambios: Array<{ etiqueta: string; antes: string; despues: string; alerta?: boolean }>;
}

export function resumirCambiosLote(
  borradores: Record<string, BorradorFilaLote>,
  conocidos: Map<string, ProductoLista>,
  categorias: Categoria[],
  ivaPercent: number,
): CambioLoteResumen[] {
  const catMap = new Map(categorias.map((c) => [c.id, c.name]));
  const salida: CambioLoteResumen[] = [];

  for (const [id, b] of Object.entries(borradores)) {
    const p = conocidos.get(id);
    if (!p) continue;
    const items: CambioLoteResumen['cambios'] = [];

    if (b.priceUSD !== undefined) {
      const nuevo = Number.parseFloat(b.priceUSD.replace(',', '.'));
      const costoEff = b.costPerItem !== undefined
        ? (b.costPerItem.trim() ? Number.parseFloat(b.costPerItem.replace(',', '.')) : null)
        : p.costPerItem;
      const margen = Number.isFinite(nuevo) && costoEff && costoEff > 0
        ? desglosePrecio(nuevo, costoEff, ivaPercent)?.margenPercent ?? null
        : null;
      items.push({
        etiqueta: 'Precio',
        antes: formatUSD(p.priceUSD),
        despues: Number.isFinite(nuevo) ? formatUSD(nuevo) : b.priceUSD,
        alerta: margen !== null && margen <= 0,
      });
    }
    if (b.costPerItem !== undefined) {
      const nuevo = b.costPerItem.trim() ? Number.parseFloat(b.costPerItem.replace(',', '.')) : null;
      items.push({
        etiqueta: 'Costo',
        antes: p.costPerItem !== null ? formatUSD(p.costPerItem) : 'Sin costo',
        despues: nuevo !== null && Number.isFinite(nuevo) ? formatUSD(nuevo) : 'Sin costo',
      });
    }
    if (b.stockExacto !== undefined) {
      items.push({
        etiqueta: 'Stock',
        antes: `${p.stock} u.`,
        despues: `${b.stockExacto || '0'} u.`,
        alerta: Number(b.stockExacto) < p.reservedStock,
      });
    }
    if (b.weightKg !== undefined) {
      items.push({
        etiqueta: 'Peso',
        antes: p.weightKg ? `${p.weightKg} kg` : 'Sin peso',
        despues: `${b.weightKg} kg`,
      });
    }
    if (b.length !== undefined || b.width !== undefined || b.height !== undefined) {
      const dims = parseDimensionesCaja(p.dimensions);
      items.push({
        etiqueta: 'Caja (L×A×H)',
        antes: dims ? `${dims.length}×${dims.width}×${dims.height} cm` : 'Sin medidas',
        despues: `${b.length ?? (dims?.length ?? '?')}×${b.width ?? (dims?.width ?? '?')}×${b.height ?? (dims?.height ?? '?')} cm`,
      });
    }
    if (b.brandName !== undefined) {
      items.push({
        etiqueta: 'Marca',
        antes: p.brandName || 'Sin marca',
        despues: b.brandName.trim() || 'Sin marca',
      });
    }
    if (b.categoryId !== undefined) {
      items.push({
        etiqueta: 'Categoría',
        antes: p.category?.name ?? '—',
        despues: catMap.get(b.categoryId) ?? '—',
      });
    }
    if (items.length > 0) salida.push({ id, nombre: p.name, cambios: items });
  }
  return salida;
}

export default function BarraEdicionLote({
  borradores,
  conocidos,
  categorias,
  ivaPercent,
  guardando,
  onDescartar,
  onGuardar,
}: {
  borradores: Record<string, BorradorFilaLote>;
  conocidos: Map<string, ProductoLista>;
  categorias: Categoria[];
  ivaPercent: number;
  guardando: boolean;
  onDescartar: () => void;
  onGuardar: () => Promise<void>;
}) {
  const tituloId = useId();
  const [confirmar, setConfirmar] = useState(false);
  const resumen = resumirCambiosLote(borradores, conocidos, categorias, ivaPercent);
  const totalFilas = resumen.length;
  const hayAlertas = resumen.some((r) => r.cambios.some((c) => c.alerta));

  return (
    <>
      <div className="sticky bottom-3 z-[var(--z-sticky)] flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-700 px-4 py-3 text-white shadow-lg">
        <div className="min-w-0">
          <p className="text-sm font-bold">
            {totalFilas === 0
              ? (
                <>
                  <span className="sm:hidden">Edición en lote activa</span>
                  <span className="hidden sm:inline">Modo edición en lote activo: cambia celdas y usa Tab o Enter para avanzar</span>
                </>
              )
              : `${totalFilas} ${totalFilas === 1 ? 'producto modificado' : 'productos modificados'} en esta vista`}
          </p>
          {hayAlertas && (
            <p className="text-xs text-white/90">Hay filas con margen ≤ 0 % o stock por debajo de lo apartado. Revísalas antes de guardar.</p>
          )}
        </div>
        <div className="grid w-full grid-cols-2 items-center gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <button
            type="button"
            onClick={onDescartar}
            disabled={guardando}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/30 px-4 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-50"
          >
            Salir sin guardar
          </button>
          <button
            type="button"
            onClick={() => setConfirmar(true)}
            disabled={guardando || totalFilas === 0}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-bold text-brand-700 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <IconoGuardar className="h-4 w-4" aria-hidden="true" />
            {guardando ? 'Guardando…' : `Revisar y guardar (${totalFilas})`}
          </button>
        </div>
      </div>

      {confirmar && (
        <ModalDialog open onClose={() => setConfirmar(false)} ariaLabelledBy={tituloId} size="2xl">
          <div className={adminModalHeader}>
            <h2 id={tituloId} className={adminModalTitle}>Revisar antes → después ({totalFilas})</h2>
            <button type="button" onClick={() => setConfirmar(false)} className={`${adminIconButton} h-11 w-11 shrink-0`} aria-label="Cerrar">
              <IconoCerrar className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className={`${adminModalBody} space-y-3`}>
            {hayAlertas && (
              <div className={`${adminNotice('warning')} flex items-start gap-2`}>
                <IconoAdvertencia className="h-5 w-5 shrink-0" aria-hidden="true" />
                <p className="text-xs">Algunas filas muestran margen en rojo o stock menor al apartado. Si una fila chocó con una venta o cambio de otra persona, se te avisará aparte sin perder las demás.</p>
              </div>
            )}

            <ul className="divide-y divide-line rounded-xl border border-line bg-white">
              {resumen.map((r) => (
                <li key={r.id} className="space-y-1.5 px-4 py-3 text-sm">
                  <p className="font-semibold text-ink">{r.nombre}</p>
                  <div className="flex flex-wrap gap-2">
                    {r.cambios.map((c) => (
                      <span
                        key={c.etiqueta}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs tabular-nums ${
                          c.alerta ? 'border-deal/40 bg-deal-bg text-deal font-semibold' : 'border-line bg-surface text-ink-soft'
                        }`}
                      >
                        <span className="font-semibold">{c.etiqueta}:</span>
                        <span>{c.antes}</span>
                        <span aria-hidden="true">→</span>
                        <strong className={c.alerta ? 'text-deal' : 'text-ink'}>{c.despues}</strong>
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className={adminModalFooter}>
            <button type="button" onClick={() => setConfirmar(false)} disabled={guardando} className={adminSecondaryButton}>Seguir editando</button>
            <button
              type="button"
              disabled={guardando}
              onClick={async () => {
                setConfirmar(false);
                await onGuardar();
              }}
              className={adminPrimaryButton}
            >
              <IconoCheck className="h-4 w-4" aria-hidden="true" /> Confirmar y guardar ({totalFilas})
            </button>
          </div>
        </ModalDialog>
      )}
    </>
  );
}
