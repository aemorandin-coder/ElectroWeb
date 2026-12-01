'use client';

import { useId, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import ModalDialog from '@/components/ui/ModalDialog';
import CampoUnidad from '@/components/admin/CampoUnidad';
import { IconoAbrirAparte, IconoAdvertencia, IconoCerrar, IconoCheck, IconoImagen, IconoMas } from '@/components/iconos';
import { adminError, adminHint, adminInput, adminLabel, adminModalBody, adminModalFooter, adminModalHeader, adminModalTitle, adminNotice, adminPrimaryButton, adminSecondaryButton, adminIconButton } from '@/lib/admin-ui';
import { parseDimensionesCaja, type FaltantePublicacion } from '@/lib/productos/reglas-publicacion';
import { uploadProductPhoto } from '@/lib/product-photo-upload';
import type { ProductoLista } from './tipos';

interface Props {
  producto: ProductoLista;
  faltantes: FaltantePublicacion[];
  onClose: () => void;
  onPublicado: () => void;
}

/**
 * G-78: cuando alguien intenta activar desde la lista un borrador/archivado al que le faltan datos obligatorios
 * (ej. peso, medidas, precio o foto), muestra únicamente los campos faltantes + "Guardar y activar".
 */
export default function ModalCompletarPublicacion({ producto, faltantes, onClose, onPublicado }: Props) {
  const tituloId = useId();
  const fileRef = useRef<HTMLInputElement>(null);

  const dimsInicial = parseDimensionesCaja(producto.dimensions);
  const [priceUSD, setPriceUSD] = useState(producto.priceUSD > 0 ? String(producto.priceUSD).replace('.', ',') : '');
  const [weightKg, setWeightKg] = useState(producto.weightKg && producto.weightKg > 0 ? String(producto.weightKg).replace('.', ',') : '');
  const [length, setLength] = useState(dimsInicial ? String(dimsInicial.length).replace('.', ',') : '');
  const [width, setWidth] = useState(dimsInicial ? String(dimsInicial.width).replace('.', ',') : '');
  const [height, setHeight] = useState(dimsInicial ? String(dimsInicial.height).replace('.', ',') : '');
  const [images, setImages] = useState<string[]>(producto.images.length > 0 ? producto.images : producto.mainImage ? [producto.mainImage] : []);
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const camposFaltantes = new Set(faltantes.map((f) => f.campo));
  const faltaPrecio = camposFaltantes.has('priceUSD');
  const faltaPeso = camposFaltantes.has('weightKg');
  const faltaMedidas = camposFaltantes.has('dimensions');
  const faltaFotos = camposFaltantes.has('images');
  // Si faltan datos de condición (usado) o variantes digitales, dirigimos directo a la pestaña exacta
  const soloEnFicha = faltantes.filter((f) => !['priceUSD', 'weightKg', 'dimensions', 'images'].includes(f.campo));

  const subirFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    setSubiendo(true);
    try {
      const res = await Promise.all(
        Array.from(files).slice(0, 8 - images.length).map((f) => uploadProductPhoto(f, { badge: !producto.condition || producto.condition === 'NEW' })),
      );
      setImages((prev) => [...prev, ...res.map((r) => r.url)]);
      setError('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo subir la foto');
    } finally {
      setSubiendo(false);
      if (e.target) e.target.value = '';
    }
  };

  const guardarYActivar = async () => {
    setError('');
    const body: Record<string, unknown> = {
      status: 'PUBLISHED',
      baseUpdatedAt: producto.updatedAt,
    };
    const num = (v: string) => Number.parseFloat(v.trim().replace(',', '.'));

    if (faltaPrecio) {
      const p = num(priceUSD);
      if (!Number.isFinite(p) || p <= 0) { setError('Escribe un precio de venta mayor a $0'); return; }
      body.priceUSD = p;
    }
    if (faltaPeso) {
      const w = num(weightKg);
      if (!Number.isFinite(w) || w <= 0) { setError('Escribe el peso en kilogramos (> 0)'); return; }
      body.weightKg = w;
    }
    if (faltaMedidas) {
      const l = num(length);
      const a = num(width);
      const h = num(height);
      if (![l, a, h].every((n) => Number.isFinite(n) && n > 0)) {
        setError('Completa largo, ancho y alto de la caja en cm');
        return;
      }
      body.dimensions = JSON.stringify({ length: l, width: a, height: h });
    }
    if (faltaFotos) {
      if (images.length === 0) { setError('Sube al menos una foto del producto'); return; }
      body.images = images;
    }

    setGuardando(true);
    try {
      const r = await fetch(`/api/products/${producto.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(json.error || 'Faltan datos para activar este producto');
        return;
      }
      toast.success(`"${producto.name}" ya está activo en la tienda`);
      onPublicado();
      onClose();
    } finally {
      setGuardando(false);
    }
  };

  return (
    <ModalDialog open onClose={onClose} ariaLabelledBy={tituloId} size="lg">
      <div className={adminModalHeader}>
        <div className="min-w-0">
          <h2 id={tituloId} className={adminModalTitle}>Completa lo necesario para activar</h2>
          <p className="truncate text-xs text-muted">{producto.name}</p>
        </div>
        <button type="button" onClick={onClose} className={`${adminIconButton} h-11 w-11 shrink-0`} aria-label="Cerrar">
          <IconoCerrar className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className={`${adminModalBody} space-y-4`}>
        <div className={`${adminNotice('warning')} flex items-start gap-3`}>
          <IconoAdvertencia className="h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Antes de verse en la tienda le falta:</p>
            <ul className="mt-1 list-disc pl-4 text-xs">
              {faltantes.map((f) => <li key={f.campo}>{f.etiqueta}</li>)}
            </ul>
          </div>
        </div>

        {faltaPrecio && (
          <div>
            <label htmlFor="pub-precio" className={adminLabel}>Precio de venta (USD)</label>
            <div className="relative max-w-44">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">$</span>
              <input
                id="pub-precio"
                type="text"
                inputMode="decimal"
                value={priceUSD}
                onChange={(e) => setPriceUSD(e.target.value.replace(/[^\d.,]/g, ''))}
                placeholder="0,00"
                className={`${adminInput()} pl-7 tabular-nums`}
              />
            </div>
          </div>
        )}

        {faltaPeso && (
          <div>
            <label htmlFor="pub-peso" className={adminLabel}>Peso con empaque</label>
            <CampoUnidad
              id="pub-peso"
              unidad="kg"
              type="text"
              inputMode="decimal"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value.replace(/[^\d.,]/g, ''))}
              placeholder="0,5"
            />
          </div>
        )}

        {faltaMedidas && (
          <fieldset>
            <legend className={adminLabel}>Medidas de la caja (cm)</legend>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="pub-l" className="mb-1 block text-xs font-medium text-muted">Largo</label>
                <input id="pub-l" type="text" inputMode="decimal" value={length} onChange={(e) => setLength(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="cm" className={`${adminInput()} tabular-nums`} />
              </div>
              <div>
                <label htmlFor="pub-a" className="mb-1 block text-xs font-medium text-muted">Ancho</label>
                <input id="pub-a" type="text" inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="cm" className={`${adminInput()} tabular-nums`} />
              </div>
              <div>
                <label htmlFor="pub-h" className="mb-1 block text-xs font-medium text-muted">Alto</label>
                <input id="pub-h" type="text" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="cm" className={`${adminInput()} tabular-nums`} />
              </div>
            </div>
          </fieldset>
        )}

        {faltaFotos && (
          <div>
            <span className={adminLabel}>Fotos del producto</span>
            <input ref={fileRef} type="file" accept="image/*" multiple onChange={subirFoto} className="hidden" />
            <div className="flex flex-wrap items-center gap-2">
              {images.map((url, idx) => (
                <div key={url + idx} className="relative h-16 w-16 overflow-hidden rounded-lg border border-line bg-white">
                  <Image src={url} alt="" fill sizes="64px" className="object-contain p-1" unoptimized={!url.startsWith('/')} />
                </div>
              ))}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={subiendo || images.length >= 8}
                className={adminSecondaryButton}
              >
                {subiendo ? 'Subiendo…' : <><IconoImagen className="h-4 w-4" aria-hidden="true" /><IconoMas className="h-3.5 w-3.5" aria-hidden="true" /> Subir foto</>}
              </button>
            </div>
            <p className={adminHint}>Se sube directo a la tienda; no hace falta abrir la ficha completa.</p>
          </div>
        )}

        {soloEnFicha.length > 0 && (
          <p className="text-sm text-ink-soft">
            Algunos requisitos ({soloEnFicha.map((f) => f.etiqueta).join(', ')}) se completan en la ficha del producto.
          </p>
        )}

        {error && <p className={adminError} role="alert">{error}</p>}
      </div>

      <div className={adminModalFooter}>
        <Link href={`/admin/products/${producto.id}?seccion=${soloEnFicha[0]?.seccion ?? faltantes[0]?.seccion ?? 'general'}`} className={adminSecondaryButton}>
          <IconoAbrirAparte className="h-4 w-4" aria-hidden="true" /> Abrir ficha
        </Link>
        {soloEnFicha.length === 0 && (
          <button type="button" onClick={() => void guardarYActivar()} disabled={guardando || subiendo} className={adminPrimaryButton}>
            <IconoCheck className="h-4 w-4" aria-hidden="true" /> {guardando ? 'Activando…' : 'Guardar y activar'}
          </button>
        )}
      </div>
    </ModalDialog>
  );
}
