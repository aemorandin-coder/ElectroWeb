'use client';

import { StepProps } from './types';
import { wizardInput, wizardSectionTitle, wizardSectionHelp } from './ui';
import { Campo } from './Campo';

// C-134: sin el selector "Estado del producto: Publicado / Borrador". No hacía nada: lo que decide son los botones
// del último paso ("Publicar" o "Guardar como borrador") y, al editar, el producto conserva su estado.
// La vista previa usa los colores de la tienda (tenía hex de Google) y el dominio real (decía "tutienda.com").
const TITULO_MAX = 70;
const DESCRIPCION_MAX = 160;

interface StepSEOProps extends StepProps {
  /** G-78: al editar, muestra el slug real del producto en lugar de recalcularlo desde el nombre */
  slugActual?: string | null;
}

export default function StepSEO({ data, onChange, slugActual }: StepSEOProps) {
  const titulo = data.seoTitle || data.name;
  const descripcion = data.seoDescription || data.description?.substring(0, DESCRIPCION_MAX) || '';
  const slugCalculado = data.name ? data.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : 'producto';
  const slug = slugActual?.trim() || slugCalculado;

  return (
    <div className="space-y-5">
      <div>
        <h2 className={wizardSectionTitle}>Google y redes</h2>
        <p className={wizardSectionHelp}>Opcional. Si lo dejas vacío, se usan el nombre y la descripción.</p>
      </div>

      <Campo
        id="seo-titulo"
        label={
          <span className="flex w-full justify-between gap-2">
            Título{' '}
            <span className={`font-normal tabular-nums ${titulo.length >= TITULO_MAX ? 'font-semibold text-deal' : titulo.length > 60 ? 'font-semibold text-brand-700' : 'text-muted'}`}>
              {titulo.length}/{TITULO_MAX}
            </span>
          </span>
        }
      >
        <input
          id="seo-titulo"
          type="text"
          value={data.seoTitle}
          maxLength={TITULO_MAX}
          onChange={(e) => onChange({ seoTitle: e.target.value })}
          placeholder={data.name || 'Título del producto'}
          className={wizardInput()}
        />
      </Campo>

      <Campo
        id="seo-descripcion"
        label={
          <span className="flex w-full justify-between gap-2">
            Descripción{' '}
            <span className={`font-normal tabular-nums ${data.seoDescription.length >= DESCRIPCION_MAX ? 'font-semibold text-deal' : data.seoDescription.length > 150 ? 'font-semibold text-brand-700' : 'text-muted'}`}>
              {data.seoDescription.length}/{DESCRIPCION_MAX}
            </span>
          </span>
        }
      >
        <textarea
          id="seo-descripcion"
          value={data.seoDescription}
          maxLength={DESCRIPCION_MAX}
          onChange={(e) => onChange({ seoDescription: e.target.value })}
          rows={3}
          placeholder={data.description?.substring(0, DESCRIPCION_MAX) || 'Una o dos frases que hagan clic'}
          className={`${wizardInput()} h-auto resize-none py-2.5`}
        />
      </Campo>

      <div className="rounded-xl border border-line p-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Así se ve en Google</p>
        <p className="truncate text-base font-medium text-brand-700">{titulo || 'Título del producto'} | Electro Shop</p>
        <p className="truncate text-xs text-success-strong">electroshopve.com › productos › {slug}</p>
        <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{descripcion || 'Descripción del producto…'}</p>
      </div>
    </div>
  );
}
