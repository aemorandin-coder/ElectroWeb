'use client';

import { useId, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import ModalDialog from '@/components/ui/ModalDialog';
import { IconoAbrirAparte, IconoAdvertencia, IconoCerrar, IconoCheck, IconoDigital, IconoEstrella, IconoPaquete, IconoReloj } from '@/components/iconos';
import {
  adminBadge, adminDato, adminHint, adminIconButton, adminInput, adminLabel, adminModalBody, adminModalFooter,
  adminModalHeader, adminModalTitle, adminNotice, adminPrimaryButton, adminSecondaryButton, adminTab, adminTabList,
} from '@/lib/admin-ui';
import { formatUSD, formatVES } from '@/lib/currency';
import { desglosePrecio, formatMargen } from '@/lib/precio-sugerido';
import { parseDimensionesCaja } from '@/lib/productos/reglas-publicacion';
import KardexProducto from '../KardexProducto';
import { ETIQUETA_ESTADO, type CampoMasivo, type Categoria, type ProductoLista } from './tipos';

export function VistaRapida({
  p,
  tasaVES,
  ivaPercent = 0,
  verCosto = false,
  puedeEditar = true,
  onClose,
  onEstado,
}: {
  p: ProductoLista;
  tasaVES: number;
  ivaPercent?: number;
  verCosto?: boolean;
  puedeEditar?: boolean;
  onClose: () => void;
  onEstado: (p: ProductoLista) => void;
}) {
  const tituloId = useId();
  const [pestana, setPestana] = useState<'resumen' | 'kardex'>('resumen');
  const src = p.mainImage || p.images[0];
  const dims = parseDimensionesCaja(p.dimensions);
  const margen = verCosto && p.costPerItem && p.costPerItem > 0 && !p.hasVariants
    ? desglosePrecio(p.priceUSD, p.costPerItem, ivaPercent)?.margenPercent ?? null
    : null;

  return (
    <ModalDialog open onClose={onClose} ariaLabelledBy={tituloId} size="2xl">
      <div className={adminModalHeader}>
        <div className="min-w-0">
          <h2 id={tituloId} className={adminModalTitle}>Vista rápida</h2>
        </div>
        <button type="button" onClick={onClose} className={`${adminIconButton} h-11 w-11 shrink-0`} aria-label="Cerrar">
          <IconoCerrar className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className={`${adminModalBody} space-y-4`}>
        {p.productType === 'PHYSICAL' && verCosto && (
          <div className={adminTabList} role="tablist" aria-label="Detalle rápido">
            <button type="button" role="tab" aria-selected={pestana === 'resumen'} onClick={() => setPestana('resumen')} className={adminTab(pestana === 'resumen')}>
              <IconoPaquete className="h-4 w-4" aria-hidden="true" /> Resumen
            </button>
            <button type="button" role="tab" aria-selected={pestana === 'kardex'} onClick={() => setPestana('kardex')} className={adminTab(pestana === 'kardex')}>
              <IconoReloj className="h-4 w-4" aria-hidden="true" /> Movimientos de stock
            </button>
          </div>
        )}

        {pestana === 'kardex' ? (
          <KardexProducto productId={p.id} compacto />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[12rem_1fr]">
            <div className="relative aspect-square overflow-hidden rounded-xl border border-line bg-white">
              {src ? (
                <Image src={src} alt={p.name} fill sizes="192px" className="object-contain p-2" unoptimized={!src.startsWith('/')} />
              ) : (
                <div className="flex h-full items-center justify-center text-subtle">
                  <IconoPaquete className="h-10 w-10" aria-hidden="true" />
                </div>
              )}
            </div>
            <div className="min-w-0 space-y-3">
              <div>
                <p className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-bold text-ink">{p.name}</span>
                  <span className={adminBadge(p.status === 'PUBLISHED' ? 'success' : 'neutral')}>{ETIQUETA_ESTADO[p.status]}</span>
                </p>
                <p className="font-mono text-sm text-muted">
                  SKU: {p.sku}
                  {p.brandName && <span className="font-sans"> · Marca: {p.brandName}</span>}
                </p>
                {p.isFeatured && p.status !== 'ARCHIVED' && (
                  <p className="mt-1 flex items-center gap-1 text-sm font-medium text-brand-600">
                    <IconoEstrella lleno className="h-4 w-4" aria-hidden="true" /> Destacado
                    {p.status !== 'PUBLISHED' && ' (no se ve mientras esté en borrador)'}
                  </p>
                )}
              </div>
              <dl className="grid grid-cols-2 gap-2.5 text-sm">
                <div className="rounded-lg bg-surface p-2.5">
                  <dt className="text-xs text-muted">Precio</dt>
                  <dd className="font-semibold text-ink tabular-nums">
                    {p.hasVariants && 'desde '}
                    {formatUSD(p.priceUSD)}
                    {tasaVES > 0 && <span className="block text-xs font-normal text-muted">{formatVES(p.priceUSD * tasaVES)}</span>}
                  </dd>
                </div>
                <div className="rounded-lg bg-surface p-2.5">
                  <dt className="text-xs text-muted">Stock</dt>
                  <dd className="font-semibold text-ink tabular-nums">
                    {p.productType === 'DIGITAL' ? 'Digital' : `${p.stock} u.`}
                    {p.reservedStock > 0 && <span className={`${adminDato} mt-1`}>{p.reservedStock} apart.</span>}
                  </dd>
                </div>
                {verCosto && p.productType === 'PHYSICAL' && (
                  <div className="rounded-lg bg-surface p-2.5">
                    <dt className="text-xs text-muted">Costo / Margen</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {p.costPerItem && p.costPerItem > 0 ? formatUSD(p.costPerItem) : 'Sin costo'}
                      {margen !== null && (
                        <span className={`block text-xs ${margen <= 0 ? 'text-deal' : 'text-success-strong'}`}>
                          {formatMargen(margen)}
                        </span>
                      )}
                    </dd>
                  </div>
                )}
                <div className="rounded-lg bg-surface p-2.5">
                  <dt className="text-xs text-muted">Categoría</dt>
                  <dd className="text-ink">{p.category?.name ?? '—'}</dd>
                </div>
                {p.productType === 'PHYSICAL' && (
                  <div className="rounded-lg bg-surface p-2.5">
                    <dt className="text-xs text-muted">Peso y caja</dt>
                    <dd className="text-xs text-ink tabular-nums">
                      {p.weightKg && p.weightKg > 0 ? `${p.weightKg} kg` : 'Sin peso'} · {dims ? `${dims.length}×${dims.width}×${dims.height} cm` : 'Sin medidas'}
                    </dd>
                  </div>
                )}
                <div className="rounded-lg bg-surface p-2.5">
                  <dt className="text-xs text-muted">Tipo</dt>
                  <dd className="flex items-center gap-1 text-ink">
                    {p.productType === 'DIGITAL' ? <><IconoDigital className="h-4 w-4" aria-hidden="true" />Digital</> : <><IconoPaquete className="h-4 w-4" aria-hidden="true" />Físico</>}
                  </dd>
                </div>
              </dl>
              {p.description && <p className="line-clamp-5 whitespace-pre-line text-sm text-ink-soft">{p.description}</p>}
            </div>
          </div>
        )}
      </div>

      <div className={adminModalFooter}>
        {puedeEditar && (
          <button type="button" onClick={() => { onEstado(p); onClose(); }} className={adminSecondaryButton}>
            {p.status === 'PUBLISHED' ? 'Desactivar' : 'Activar'}
          </button>
        )}
        {p.status === 'PUBLISHED' ? (
          <a href={`/productos/${p.slug || p.id}`} target="_blank" rel="noopener noreferrer" className={adminSecondaryButton}>
            <IconoAbrirAparte className="h-4 w-4" aria-hidden="true" /> Ver en tienda
          </a>
        ) : (
          <span className="inline-flex h-11 items-center justify-center px-2 text-sm text-muted">No se ve en la tienda</span>
        )}
        {puedeEditar && (
          <Link href={`/admin/products/${p.id}`} className={adminPrimaryButton}>Editar producto</Link>
        )}
      </div>
    </ModalDialog>
  );
}

const OPERACIONES: Array<{ value: CampoMasivo; label: string }> = [
  { value: 'status', label: 'Cambiar estado' },
  { value: 'pricePercent', label: 'Subir o bajar el precio en %' },
  { value: 'price', label: 'Poner un precio fijo (USD)' },
  { value: 'stock', label: 'Poner un stock fijo' },
  { value: 'category', label: 'Mover a otra categoría' },
];

export function EdicionMasiva({
  cantidad,
  digitales,
  campoInicial,
  valorInicial,
  categorias,
  muestras,
  onClose,
  onAplicar,
}: {
  cantidad: number;
  digitales: number;
  campoInicial: CampoMasivo;
  valorInicial: string;
  categorias: Categoria[];
  muestras?: ProductoLista[];
  onClose: () => void;
  onAplicar: (campo: CampoMasivo, valor: string) => Promise<boolean>;
}) {
  const tituloId = useId();
  const [campo, setCampo] = useState<CampoMasivo>(campoInicial);
  const [valor, setValor] = useState(valorInicial || (campoInicial === 'status' ? 'PUBLISHED' : ''));
  const [pasoConfirmar, setPasoConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const esPrecio = campo === 'price' || campo === 'pricePercent';
  const esSoloFisicos = esPrecio || campo === 'stock';
  const invalido = campo !== 'status' && !valor.trim();

  const resumenOperacion = () => {
    if (campo === 'status') {
      return valor === 'PUBLISHED' ? 'Pasarán a Activo (se validarán foto, peso y medidas)' : valor === 'ARCHIVED' ? 'Pasarán a Archivado (fuera de tienda)' : 'Pasarán a Borrador';
    }
    if (campo === 'category') return `Mover a categoría: ${categorias.find((c) => c.id === valor)?.name ?? ''}`;
    if (campo === 'pricePercent') {
      const pct = Number.parseFloat(valor.replace(',', '.'));
      return Number.isFinite(pct) ? `Ajustar precio en ${pct > 0 ? `+${pct}` : pct}%` : '';
    }
    if (campo === 'price') return `Fijar precio en ${formatUSD(Number.parseFloat(valor.replace(',', '.')) || 0)}`;
    return `Fijar stock en ${valor} unidades`;
  };

  return (
    <ModalDialog open onClose={onClose} ariaLabelledBy={tituloId} size="lg">
      <div className={adminModalHeader}>
        <h2 id={tituloId} className={adminModalTitle}>
          {pasoConfirmar ? 'Confirmar cambio masivo' : `Cambiar ${cantidad} producto${cantidad === 1 ? '' : 's'}`}
        </h2>
        <button type="button" onClick={onClose} className={`${adminIconButton} h-11 w-11 shrink-0`} aria-label="Cerrar">
          <IconoCerrar className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className={`${adminModalBody} space-y-4`}>
        {!pasoConfirmar ? (
          <>
            <div>
              <label htmlFor="masivo-op" className={adminLabel}>Qué cambiar</label>
              <select
                id="masivo-op"
                className={adminInput()}
                value={campo}
                onChange={(e) => {
                  const next = e.target.value as CampoMasivo;
                  setCampo(next);
                  setValor(next === 'status' ? 'PUBLISHED' : '');
                }}
              >
                {OPERACIONES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>

            {campo === 'status' && (
              <div>
                <label htmlFor="masivo-estado" className={adminLabel}>Nuevo estado</label>
                <select id="masivo-estado" className={adminInput()} value={valor} onChange={(e) => setValor(e.target.value)}>
                  <option value="PUBLISHED">Activo (se ve en la tienda)</option>
                  <option value="DRAFT">Borrador (no se ve)</option>
                  <option value="ARCHIVED">Archivado</option>
                </select>
              </div>
            )}

            {campo === 'category' && (
              <div>
                <label htmlFor="masivo-cat" className={adminLabel}>Categoría</label>
                <select id="masivo-cat" className={adminInput()} value={valor} onChange={(e) => setValor(e.target.value)}>
                  <option value="">Elige una categoría</option>
                  {categorias.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}

            {(campo === 'price' || campo === 'pricePercent' || campo === 'stock') && (
              <div>
                <label htmlFor="masivo-valor" className={adminLabel}>
                  {campo === 'pricePercent' ? 'Porcentaje' : campo === 'price' ? 'Precio en USD' : 'Unidades'}
                </label>
                <input
                  id="masivo-valor"
                  inputMode={campo === 'stock' ? 'numeric' : 'decimal'}
                  className={adminInput()}
                  value={valor}
                  onChange={(e) => setValor(e.target.value.replace(campo === 'pricePercent' ? /[^0-9.,-]/g : campo === 'stock' ? /\D/g : /[^0-9.,]/g, ''))}
                  placeholder={campo === 'pricePercent' ? '10 para +10 %, -5 para -5 %' : campo === 'price' ? '0,00' : '0'}
                />
                {campo === 'pricePercent' && <p className={adminHint}>Positivo sube el precio; negativo lo baja.</p>}
              </div>
            )}

            {esSoloFisicos && digitales > 0 && (
              <div className={`${adminNotice('warning')} flex items-start gap-2.5`}>
                <IconoAdvertencia className="h-5 w-5 shrink-0" aria-hidden="true" />
                <p>{digitales} {digitales === 1 ? 'digital se omitirá' : 'digitales se omitirán'}: su precio y stock se manejan dentro del producto.</p>
              </div>
            )}
          </>
        ) : (
          <div className="space-y-3">
            <div className={`${adminNotice('warning')} flex items-start gap-2.5`}>
              <IconoAdvertencia className="h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">Vas a actualizar {cantidad} producto{cantidad === 1 ? '' : 's'}</p>
                <p className="text-xs mt-0.5">{resumenOperacion()}</p>
              </div>
            </div>
            {muestras && muestras.length > 0 && esPrecio && (
              <div className="rounded-xl border border-line bg-surface p-3 text-xs space-y-1.5">
                <p className="font-semibold text-ink">Ejemplo antes → después (primeros seleccionados):</p>
                {muestras.filter((m) => m.productType === 'PHYSICAL').slice(0, 4).map((m) => {
                  const pct = Number.parseFloat(valor.replace(',', '.'));
                  const nuevo = campo === 'pricePercent' && Number.isFinite(pct)
                    ? Math.max(0.01, m.priceUSD * (1 + pct / 100))
                    : Number.parseFloat(valor.replace(',', '.')) || m.priceUSD;
                  return (
                    <p key={m.id} className="flex justify-between gap-2 text-ink-soft">
                      <span className="truncate">{m.name}</span>
                      <span className="shrink-0 tabular-nums font-semibold text-ink">{formatUSD(m.priceUSD)} → {formatUSD(nuevo)}</span>
                    </p>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div className={adminModalFooter}>
        {pasoConfirmar ? (
          <>
            <button type="button" onClick={() => setPasoConfirmar(false)} disabled={enviando} className={adminSecondaryButton}>Volver</button>
            <button
              type="button"
              disabled={enviando}
              onClick={async () => {
                setEnviando(true);
                const ok = await onAplicar(campo, valor || 'PUBLISHED');
                setEnviando(false);
                if (ok) onClose();
              }}
              className={adminPrimaryButton}
            >
              <IconoCheck className="h-4 w-4" aria-hidden="true" /> {enviando ? 'Aplicando…' : `Confirmar en ${cantidad}`}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={onClose} className={adminSecondaryButton}>Cancelar</button>
            <button type="button" disabled={invalido} onClick={() => setPasoConfirmar(true)} className={adminPrimaryButton}>
              Revisar y aplicar
            </button>
          </>
        )}
      </div>
    </ModalDialog>
  );
}
