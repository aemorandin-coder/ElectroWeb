'use client';

import { VistaPrevia } from '@/components/admin/Asistente';
import CategoryIconRenderer from '@/components/CategoryIconRenderer';
import { IconoFlechaDerecha } from '@/components/iconos';
import { CUENTA_VISIBLE_DESDE, MIN_CATEGORIA_SOLA } from '@/lib/inicio/reparto';

interface Props {
  nombre: string;
  slug: string;
  descripcion: string;
  iconName: string;
  esSubcategoria: boolean;
  nombrePadre?: string;
  esDepartamento: boolean;
  publicados?: number;
}

/**
 * Vista previa fiel de cómo aparece la categoría en /categorias, el inicio, chips móviles y Google/WhatsApp (G-79).
 */
export default function VistaPreviaCategoria({
  nombre,
  slug,
  descripcion,
  iconName,
  esSubcategoria,
  nombrePadre,
  esDepartamento,
  publicados = 0,
}: Props) {
  const titulo = nombre.trim() || 'Nombre de la categoría';
  const ruta = slug || 'nueva-categoria';
  const visible = publicados > 0;
  const textoSeo =
    descripcion.trim() ||
    `Todo lo que tenemos en ${titulo}. Precios en dólares y en bolívares, con envíos a toda Venezuela.`;

  return (
    <div className="space-y-4">
      <VistaPrevia
        rotulo="Tarjeta en /categorias"
        nota={
          visible
            ? `Visible en tienda con ${publicados} ${publicados === 1 ? 'producto publicado' : 'productos publicados'}.`
            : 'Oculta en /categorias hasta que tenga al menos 1 producto publicado.'
        }
      >
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="iconos-marca flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <CategoryIconRenderer iconName={iconName || null} categoryName={titulo} className="h-6 w-6" />
            </span>
            <IconoFlechaDerecha className="mt-1 h-4 w-4 text-subtle" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="line-clamp-2 text-sm font-semibold text-ink">{titulo}</p>
            <p className="mt-0.5 text-xs tabular-nums text-muted">
              {publicados} {publicados === 1 ? 'producto' : 'productos'}
              {esSubcategoria && nombrePadre ? ` · en ${nombrePadre}` : ''}
            </p>
            {descripcion.trim() && (
              <p className="mt-1.5 line-clamp-2 text-xs text-ink-soft">{descripcion.trim()}</p>
            )}
          </div>
        </div>
      </VistaPrevia>

      {!esSubcategoria && (
        <VistaPrevia
          rotulo="En el inicio (sin foto aún)"
          nota={
            esDepartamento || publicados >= MIN_CATEGORIA_SOLA
              ? 'En el inicio muestra la foto de un producto real y, si falta foto, este ícono.'
              : `Con menos de ${MIN_CATEGORIA_SOLA} productos sale agrupada dentro de «Más categorías».`
          }
        >
          <div className="flex overflow-hidden rounded-xl border border-line bg-white">
            <span className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3">
              <span className="line-clamp-2 text-base font-semibold text-ink">{titulo}</span>
              {publicados >= CUENTA_VISIBLE_DESDE && (
                <span className="mt-0.5 text-sm text-muted">{publicados} productos</span>
              )}
            </span>
            <span className="flex h-24 w-24 shrink-0 items-center justify-center bg-white">
              <span className="iconos-marca flex h-full w-full items-center justify-center text-brand-700">
                <CategoryIconRenderer iconName={iconName || null} categoryName={titulo} className="h-8 w-8" />
              </span>
            </span>
          </div>
        </VistaPrevia>
      )}

      {!esSubcategoria && (
        <VistaPrevia rotulo="En el teléfono, arriba del inicio">
          <div className="flex flex-wrap gap-2 rounded-xl bg-brand-100 p-3">
            <span
              className={`flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full border bg-white px-4 text-sm ${
                esDepartamento ? 'border-brand-200 font-semibold text-brand-600' : 'border-line font-medium text-ink-soft'
              }`}
            >
              {esDepartamento && (
                <CategoryIconRenderer iconName={iconName || null} categoryName={titulo} className="h-4 w-4" />
              )}
              {titulo}
            </span>
            <span className="flex h-10 items-center whitespace-nowrap rounded-full border border-brand-200 bg-white px-4 text-sm font-semibold text-brand-600">
              Todas
            </span>
          </div>
        </VistaPrevia>
      )}

      <VistaPrevia rotulo="En Google y WhatsApp">
        <div className="rounded-xl border border-line bg-white p-3.5 text-left">
          <p className="truncate text-xs text-muted">/categorias/{ruta}</p>
          <p className="mt-0.5 truncate text-sm font-semibold text-brand-700">{titulo} en Venezuela | Electro Shop</p>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-soft">{textoSeo}</p>
        </div>
      </VistaPrevia>
    </div>
  );
}
