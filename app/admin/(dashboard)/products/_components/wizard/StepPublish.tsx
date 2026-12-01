'use client';

import Image from 'next/image';
import { IconoCheck, IconoDigital, IconoEnvio, IconoError, IconoFlechaDerecha, IconoMonitor } from '@/components/iconos';
import { formatUSD } from '@/lib/currency';
import { DELIVERY_MODES, getPlatform } from '@/lib/digital-catalog';
import { isSecondHand, needsGrade } from '@/lib/product-condition';
import { parseDimensionesCaja, validarParaPublicar, type SeccionProducto } from '@/lib/productos/reglas-publicacion';
import { leerNumero, type WizardData } from './types';
import { wizardPrimaryButton, wizardSecondaryButton, wizardSectionHelp, wizardSectionTitle } from './ui';

interface Props {
  data: WizardData;
  errors: Record<string, string>;
  isLoading: boolean;
  isEditing: boolean;
  /** Estado con el que se cargó el producto (al editar): cambia qué dicen los botones */
  estadoActual?: 'PUBLISHED' | 'DRAFT' | 'ARCHIVED';
  onPublish: () => void;
  onDraft: () => void;
  onIrSeccion?: (seccion: SeccionProducto) => void;
}

const num = (value: string) => Number.parseFloat((value || '').replace(',', '.'));

/** Último paso: vista previa como tarjeta de la tienda, lista de verificación y publicar o guardar borrador. */
export default function StepPublish({ data, errors, isLoading, isEditing, estadoActual, onPublish, onDraft, onIrSeccion }: Props) {
  const mainImage = data.images[0] ?? null;
  const isPhysical = data.productType === 'PHYSICAL';
  const activeVariants = data.digitalVariants.filter((v) => v.isActive && num(v.priceUSD) > 0);
  const displayPrice = isPhysical ? num(data.priceUSD) || 0 : activeVariants.length > 0 ? Math.min(...activeVariants.map((v) => num(v.priceUSD))) : 0;
  const comparePrice = num(data.compareAtPriceUSD);
  const hasDeal = isPhysical && comparePrice > displayPrice && displayPrice > 0;
  const platform = getPlatform(data.digitalPlatform);

  const pesoVal = leerNumero(data.weightKg);
  const dimsObj = [data.dimensionLength, data.dimensionWidth, data.dimensionHeight].every((m) => leerNumero(m) > 0)
    ? { length: leerNumero(data.dimensionLength), width: leerNumero(data.dimensionWidth), height: leerNumero(data.dimensionHeight) }
    : null;

  const validacion = validarParaPublicar({
    name: data.name,
    sku: data.sku,
    categoryId: data.categoryId,
    productType: data.productType ?? 'PHYSICAL',
    priceUSD: displayPrice,
    images: data.images,
    weightKg: Number.isFinite(pesoVal) ? pesoVal : null,
    dimensions: parseDimensionesCaja(dimsObj),
    condition: data.condition,
    conditionGrade: data.conditionGrade || null,
    packaging: data.packaging || null,
    includedItems: data.includedItems || null,
    digitalPlatform: data.digitalPlatform || null,
    deliveryMethod: data.deliveryMethod,
    accountFieldLabel: data.accountFieldLabel || null,
    activeVariantsWithPriceCount: activeVariants.length,
  });

  const cond = data.condition || 'NEW';
  const secondHand = isPhysical && isSecondHand(cond);
  const checks: Array<{ ok: boolean; label: string; seccion: SeccionProducto }> = isPhysical
    ? [
        { ok: Boolean(data.name.trim()), label: 'Nombre del producto', seccion: 'general' },
        { ok: Boolean(data.sku.trim()), label: 'SKU', seccion: 'general' },
        { ok: Boolean(data.categoryId), label: 'Categoría', seccion: 'general' },
        { ok: displayPrice > 0, label: 'Precio de venta', seccion: 'general' },
        {
          ok: secondHand ? data.images.length >= 3 : data.images.length > 0,
          label: secondHand ? `Mínimo 3 fotos reales (tiene ${data.images.length})` : 'Al menos una imagen',
          seccion: 'fotos',
        },
        ...(secondHand && needsGrade(cond) ? [{ ok: Boolean(data.conditionGrade), label: 'Estado estético (grado)', seccion: 'condicion' as const }] : []),
        ...(secondHand ? [
          { ok: Boolean(data.packaging), label: 'Tipo de empaque', seccion: 'condicion' as const },
          { ok: Boolean(data.includedItems.trim()), label: 'Qué incluye', seccion: 'condicion' as const },
        ] : []),
        { ok: Number.isFinite(pesoVal) && pesoVal > 0, label: 'Peso (para calcular el envío)', seccion: 'envio' },
        { ok: Boolean(dimsObj), label: 'Medidas de la caja', seccion: 'envio' },
      ]
    : [
        { ok: Boolean(data.name.trim()), label: 'Nombre del producto', seccion: 'general' },
        { ok: Boolean(data.sku.trim()), label: 'SKU', seccion: 'general' },
        { ok: Boolean(data.digitalPlatform), label: 'Plataforma', seccion: 'general' },
        { ok: Boolean(data.categoryId), label: 'Categoría', seccion: 'general' },
        { ok: data.images.length > 0, label: 'Al menos una imagen', seccion: 'fotos' },
        { ok: activeVariants.length > 0, label: 'Al menos un monto activo con precio', seccion: 'montos' },
        ...(data.deliveryMethod === 'MANUAL'
          ? [{ ok: Boolean(data.accountFieldLabel.trim()), label: 'Dato de cuenta para la recarga directa', seccion: 'entrega' as const }]
          : []),
      ];

  const missing = validacion.faltantes.length;
  const publicado = estadoActual === 'PUBLISHED';

  return (
    <div className="space-y-8">
      <div>
        <h2 className={wizardSectionTitle}>Revisar y publicar</h2>
        <p className={wizardSectionHelp}>Así se verá la tarjeta en la tienda.</p>
      </div>

      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Tarjeta en la tienda</p>
          <article className="max-w-xs overflow-hidden rounded-xl border border-line bg-white">
            <div className="relative aspect-square bg-white">
              {mainImage ? (
                <Image
                  src={mainImage}
                  alt={data.name || 'Producto'}
                  fill
                  sizes="320px"
                  unoptimized={!mainImage.startsWith('/')}
                  className="object-contain"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center text-muted">
                  {isPhysical ? <IconoEnvio className="mb-2 h-10 w-10" aria-hidden="true" /> : <IconoMonitor className="mb-2 h-10 w-10" aria-hidden="true" />}
                  <p className="text-xs font-medium">Sin imagen</p>
                </div>
              )}
              <div className="absolute left-2 top-2 flex flex-wrap gap-1">
                {hasDeal && <span className="rounded bg-deal px-1.5 py-0.5 text-[11px] font-semibold text-white">-{Math.round((1 - displayPrice / comparePrice) * 100)}%</span>}
                {!isPhysical && <span className="inline-flex items-center gap-0.5 rounded bg-brand-600 px-1.5 py-0.5 text-[11px] font-semibold text-white"><IconoDigital className="h-3 w-3" aria-hidden="true" />DIGITAL</span>}
              </div>
            </div>
            <div className="space-y-2 p-3">
              <p className="text-xs font-medium text-muted">{platform?.label ?? (isPhysical ? 'Producto físico' : 'Producto digital')}</p>
              <h3 className="line-clamp-2 min-h-10 text-sm font-medium text-ink">{data.name || 'Nombre del producto'}</h3>
              <p className="text-xl font-bold text-ink">
                {!isPhysical && activeVariants.length > 1 && <span className="mr-1 text-xs font-medium text-muted">Desde</span>}
                {displayPrice > 0 ? formatUSD(displayPrice) : '—'}
              </p>
              {hasDeal && <p className="text-xs text-muted line-through">{formatUSD(comparePrice)}</p>}
              <p className={`flex items-center gap-1.5 text-xs font-medium ${isPhysical && !(Number(data.stock) > 0) ? 'text-deal' : 'text-success-strong'}`}>
                <span className="h-2 w-2 shrink-0 rounded-full bg-current" aria-hidden="true" />
                {isPhysical ? (Number(data.stock) > 0 ? `En stock (${data.stock})` : 'Agotado') : DELIVERY_MODES[data.deliveryMethod].store}
              </p>
              <div className="flex h-10 items-center justify-center rounded-lg bg-brand-500 text-sm font-semibold text-white">
                {isPhysical ? 'Agregar al carrito' : 'Elegir monto'}
              </div>
            </div>
          </article>
          {!isPhysical && activeVariants.length > 0 && (
            <div className="mt-3 flex max-w-xs flex-wrap gap-1.5">
              {activeVariants.map((v) => (
                <span key={v.key} className="rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-ink-soft ring-1 ring-inset ring-line">
                  {v.label} · {formatUSD(num(v.priceUSD))}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className={`rounded-2xl border-2 p-4 ${missing === 0 ? 'border-success-strong/30 bg-success-strong/5' : 'border-brand-200 bg-brand-50'}`}>
            <p className={`mb-3 flex items-center gap-2 text-sm font-bold ${missing === 0 ? 'text-success-strong' : 'text-ink'}`}>
              {missing === 0 ? <IconoCheck className="h-5 w-5" aria-hidden="true" /> : <IconoError className="h-7 w-7 shrink-0 rounded-lg bg-brand-500 p-1.5 text-white" aria-hidden="true" />}
              {missing === 0 ? 'Listo para publicar' : `Falta${missing === 1 ? '' : 'n'} ${missing} dato${missing === 1 ? '' : 's'}`}
            </p>
            <ul className="space-y-2">
              {checks.map((c) => (
                <li key={c.label} className={`flex items-center justify-between gap-2 text-sm ${c.ok ? 'text-ink' : 'text-ink'}`}>
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${c.ok ? 'bg-success-strong text-white' : 'bg-brand-500 text-white'}`}>
                      {c.ok ? <IconoCheck className="h-3 w-3" aria-hidden="true" /> : <IconoError className="h-3 w-3" aria-hidden="true" />}
                    </span>
                    <span className="min-w-0">{c.label}</span>
                  </span>
                  {!c.ok && onIrSeccion && (
                    <button
                      type="button"
                      onClick={() => onIrSeccion(c.seccion)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100"
                    >
                      Completar <IconoFlechaDerecha className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {errors.images && <p className="rounded-xl border border-deal/30 bg-deal-bg p-3 text-sm font-semibold text-deal">{errors.images}</p>}

        </div>
      </div>

      {/* sm:flex-1: en columna, flex-1 les quitaba la altura y los botones salían aplastados en el teléfono (C-134) */}
      <div className="flex flex-col gap-3 border-t border-line pt-6 sm:flex-row">
        {/* C-134: al editar un borrador, el botón principal decía "Guardar cambios" y lo publicaba */}
        <button type="button" onClick={onDraft} disabled={isLoading} className={`${wizardSecondaryButton} h-12 sm:flex-1`}>
          {isEditing && publicado ? 'Pasar a borrador' : 'Guardar como borrador'}
        </button>
        <button type="button" onClick={onPublish} disabled={isLoading || missing > 0} className={`${wizardPrimaryButton} h-12 sm:flex-1`}>
          {isLoading ? (
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" aria-label="Guardando" />
          ) : (
            <>
              <IconoCheck className="h-5 w-5" aria-hidden="true" />
              {isEditing && publicado ? 'Guardar cambios' : 'Publicar producto'}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
