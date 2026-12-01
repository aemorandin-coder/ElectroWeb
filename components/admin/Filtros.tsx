'use client';

import type { ComponentType, SVGProps } from 'react';

// C-205: los filtros de una lista como píldoras con ícono, cuenta y un subtítulo corto que dice qué juntan (pedido de
// Andrés del 13/11: "usas píldoras, perfecto: coloca íconos con subtítulos pequeños"). Botones con aria-pressed: filtran
// la misma tabla, no son pestañas. En el teléfono se deslizan de lado. Regla en PLAN.md §1.7.

export interface Filtro<T extends string> {
  valor: T;
  etiqueta: string;
  /** Qué junta, en pocas palabras */
  ayuda: string;
  Icono: ComponentType<SVGProps<SVGSVGElement>>;
  cuenta?: number | null;
  /** "aviso": junta lo que alguien tiene que revisar (el azul claro con su borde, §1.7) */
  tono?: 'aviso';
}

const COLUMNAS_GRID: Record<3 | 4 | 5 | 6, string> = {
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
  5: 'sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5',
  6: 'sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6',
};

export default function Filtros<T extends string>({ filtros, valor, onCambiar, etiqueta, tamano = 'normal', columnas, ocultarAyudaElegida = false }: {
  filtros: ReadonlyArray<Filtro<T>>;
  valor: T;
  onCambiar: (v: T) => void;
  etiqueta: string;
  /**
   * C-265: "chica" es una línea (ícono, nombre y cuenta) para las listas del cliente, donde la píldora de 52 px pesaba más
   * que la lista. Lo que junta la elegida se lee debajo (y el de cada una, en su title y para el lector de pantalla).
   */
  tamano?: 'normal' | 'chica';
  /** G-70: en modo normal, alinea las tarjetas en una cuadrícula simétrica en lugar de anchos irregulares. */
  columnas?: 3 | 4 | 5 | 6;
  /** G-78: cuando el padre ya muestra el detalle de la píldora activa en un aviso propio. */
  ocultarAyudaElegida?: boolean;
}) {
  if (tamano === 'chica') {
    const elegida = filtros.find((f) => f.valor === valor);
    return (
      <div className="min-w-0">
        {/* C-267: relative, para que la fila recorte el texto para el lector de pantalla de cada píldora (sr-only es absolute).
            Sin eso quedaba en su lugar, a la derecha de la pantalla, y en el teléfono la página se agrandaba a lo ancho */}
        <div role="group" aria-label={etiqueta} className="scrollbar-hide relative -mx-3 flex snap-x gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          {filtros.map(({ valor: v, etiqueta: texto, ayuda, Icono, cuenta, tono }) => {
            const activo = v === valor;
            const vacio = cuenta === 0 && !activo;
            return (
              <button
                key={v}
                type="button"
                aria-pressed={activo}
                onClick={() => onCambiar(v)}
                title={ayuda}
                className={[
                  'inline-flex h-9 shrink-0 snap-start items-center gap-1.5 rounded-full border pl-2.5 pr-3 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500',
                  activo ? 'border-brand-500 bg-brand-50 text-brand-700 shadow-[inset_0_0_0_1px_var(--color-brand-500)]'
                    : tono === 'aviso' ? 'border-brand-200 bg-brand-50 text-brand-900 hover:border-brand-500' : 'border-line-strong bg-white text-ink hover:border-brand-200 hover:bg-brand-50',
                  vacio ? 'opacity-60' : '',
                ].join(' ')}
              >
                <Icono className={`h-4 w-4 shrink-0 ${activo ? 'text-brand-600' : 'text-ink-soft'}`} aria-hidden="true" />
                {texto}
                {cuenta !== undefined && cuenta !== null && <span className={`text-xs font-bold tabular-nums ${activo ? 'text-brand-700' : 'text-ink-soft'}`}>{cuenta.toLocaleString('es-VE')}</span>}
                <span className="sr-only">: {ayuda}</span>
              </button>
            );
          })}
        </div>
        {!ocultarAyudaElegida && elegida && elegida.valor !== filtros[0]?.valor && (
          <p className="mt-1.5 text-xs text-muted" aria-live="polite">{elegida.ayuda}</p>
        )}
      </div>
    );
  }
  return (
    <div
      role="group"
      aria-label={etiqueta}
      className={[
        'relative -mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 scrollbar-hide sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0',
        columnas ? `sm:grid ${COLUMNAS_GRID[columnas]}` : 'sm:flex-wrap',
      ].join(' ')}
    >
      {filtros.map(({ valor: v, etiqueta: texto, ayuda, Icono, cuenta, tono }) => {
        const activo = v === valor;
        const vacio = cuenta === 0 && !activo;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={activo}
            onClick={() => onCambiar(v)}
            className={[
              'flex min-h-[3.25rem] shrink-0 snap-start items-center gap-2.5 rounded-xl border py-2 pl-2.5 pr-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500',
              columnas ? 'sm:w-full' : '',
              activo ? 'border-brand-500 bg-brand-50 shadow-[inset_0_0_0_1px_var(--color-brand-500)]' : 'border-line-strong bg-white hover:border-brand-200 hover:bg-brand-50',
              vacio ? 'opacity-60' : '',
            ].join(' ')}
          >
            <span
              className={[
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                activo ? 'bg-brand-500 text-white' : tono === 'aviso' ? 'bg-brand-50 text-brand-900 ring-1 ring-inset ring-brand-200' : 'bg-surface text-ink-soft',
              ].join(' ')}
            >
              <Icono className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={`flex items-baseline gap-1.5 text-sm font-semibold leading-tight ${activo ? 'text-brand-700' : 'text-ink'}`}>
                <span className="truncate">{texto}</span>
                {cuenta !== undefined && cuenta !== null && <span className={`shrink-0 text-xs font-bold tabular-nums ${activo ? 'text-brand-700' : 'text-ink-soft'}`}>{cuenta.toLocaleString('es-VE')}</span>}
              </span>
              <span className="block truncate text-xs leading-tight text-muted">{ayuda}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
