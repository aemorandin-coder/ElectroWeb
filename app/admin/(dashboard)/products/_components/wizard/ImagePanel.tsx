'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import { toast } from 'react-hot-toast';
import { IconoEliminar, IconoEstrella, IconoImagen, IconoMas } from '@/components/iconos';
import { uploadProductPhoto } from '@/lib/product-photo-upload';

const MAX_IMAGES = 8;

interface Props {
  images: string[];
  onChange: (images: string[]) => void;
  error?: string;
  /** Un producto nuevo puede recibir cinta ES; uno usado/reacondicionado no */
  badge?: boolean;
  /** En el editor por pestañas no hace falta pegarlo con sticky */
  sinSticky?: boolean;
}

/**
 * G-78 / PLAN.md §1.9: solo subir fotos reales (eliminado "Agregar por URL"),
 * `object-contain` para no recortar la cinta ES, `unoptimized` en URLs externas y botones >= 44 px accesibles por teclado.
 */
export default function ImagePanel({ images, onChange, error, badge = true, sinSticky = false }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    if (images.length + files.length > MAX_IMAGES) {
      toast.error(`Son ${MAX_IMAGES} fotos como máximo: quedan ${MAX_IMAGES - images.length}`);
      if (e.target) e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const results = await Promise.all(
        Array.from(files).map((file) => uploadProductPhoto(file, { badge })),
      );
      onChange([...images, ...results.map((r) => r.url)]);
      const badged = results.filter((r) => r.badged).length;
      if (badged) {
        toast.success(badged === 1 ? 'Foto lista con fondo blanco y la cinta ES' : `${badged} fotos listas con fondo blanco y la cinta ES`);
      }
      const enmarcadas = results.filter((r) => r.framed && !r.badged).length;
      if (enmarcadas) {
        toast.success(enmarcadas === 1
          ? 'Foto lista con fondo blanco, centrada (sin la cinta ES: no es un producto nuevo)'
          : `${enmarcadas} fotos listas con fondo blanco, centradas (sin la cinta ES: no es un producto nuevo)`);
      }
      const sinCinta = badge ? results.length - badged : 0;
      if (sinCinta > 0) {
        toast(sinCinta === 1
          ? 'Esta foto quedó sin la cinta ES: el fondo no es transparente ni blanco liso. Si es la principal, súbela con el fondo quitado.'
          : `${sinCinta} fotos quedaron sin la cinta ES: el fondo no es transparente ni blanco liso.`, { duration: 8000 });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo subir la foto');
    } finally {
      setUploading(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleRemove = (i: number) => onChange(images.filter((_, idx) => idx !== i));

  const handleSetMain = (i: number) => {
    const next = [...images];
    const [main] = next.splice(i, 1);
    onChange([main, ...next]);
  };

  return (
    <div className={`rounded-2xl border border-line bg-white p-5 ${sinSticky ? '' : 'lg:sticky lg:top-24'}`}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-ink">Fotos del producto</h3>
          <p className="mt-0.5 text-xs text-muted">{images.length} / {MAX_IMAGES}</p>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={images.length >= MAX_IMAGES || uploading}
          aria-label="Subir imágenes"
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <IconoMas className="h-4 w-4" aria-hidden="true" />
          Subir
        </button>
      </div>

      <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={handleFileSelect} className="hidden" />

      {images.length === 0 ? (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className={[
            'flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors focus-visible:outline-2 focus-visible:outline-brand-500',
            error ? 'border-deal bg-deal-bg' : 'border-line hover:border-brand-500 hover:bg-brand-50',
          ].join(' ')}
        >
          {uploading ? (
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" />
          ) : (
            <>
              <IconoImagen className="mx-auto mb-2 h-8 w-8 text-muted" aria-hidden="true" />
              <span className="text-sm font-semibold text-ink">Elegir o tomar fotos</span>
              <span className="mt-1 text-xs text-muted">JPG, PNG o WEBP</span>
              <span className="mt-1 text-xs text-muted">
                {badge ? 'Con fondo transparente o blanco liso: la tienda pone la cinta ES' : 'Fotos reales de esta unidad: frente, atrás y detalles (mínimo 3)'}
              </span>
            </>
          )}
        </button>
      ) : (
        <div className="space-y-2">
          <div className="relative aspect-square overflow-hidden rounded-xl border-2 border-brand-500/30 bg-white">
            <Image src={images[0]} alt="Principal" fill className="object-contain p-1" sizes="300px" unoptimized={!images[0].startsWith('/')} />
            <div className="absolute left-2 top-2 rounded bg-brand-500 px-2 py-0.5 text-xs font-bold text-white shadow-sm">Principal</div>
            <div className="absolute right-2 top-2">
              <button
                type="button"
                onClick={() => handleRemove(0)}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-deal shadow-md hover:bg-deal-bg"
                aria-label="Quitar la foto principal"
                title="Quitar"
              >
                <IconoEliminar className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {images.slice(1).map((url, idx) => (
              <div key={url + idx} className="relative aspect-square overflow-hidden rounded-lg border border-line bg-white">
                <Image src={url} alt="" fill className="object-contain p-1" sizes="100px" unoptimized={!url.startsWith('/')} />
                <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 p-1">
                  <button
                    type="button"
                    onClick={() => handleSetMain(idx + 1)}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-brand-600 shadow hover:bg-brand-50"
                    title="Hacer imagen principal"
                    aria-label={`Hacer principal la foto ${idx + 2}`}
                  >
                    <IconoEstrella className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemove(idx + 1)}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-deal shadow hover:bg-deal-bg"
                    title="Quitar"
                    aria-label={`Quitar la foto ${idx + 2}`}
                  >
                    <IconoEliminar className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}

            {images.length < MAX_IMAGES && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                aria-label="Agregar otra foto"
                className="flex aspect-square cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-line transition-colors hover:border-brand-500 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500"
              >
                {uploading ? (
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
                ) : (
                  <IconoMas className="h-5 w-5 text-muted" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-lg border border-deal/30 bg-deal-bg p-2">
          <p className="text-xs font-medium text-deal">{error}</p>
        </div>
      )}

      <p className="mt-3 text-center text-xs text-muted">
        La primera imagen es la principal. {badge ? 'Con fondo transparente o blanco liso, la tienda pone la cinta ES.' : 'Usado: fotos reales de esta unidad, mínimo 3.'}
      </p>
    </div>
  );
}
