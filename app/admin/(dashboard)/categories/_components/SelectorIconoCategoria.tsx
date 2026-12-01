'use client';

import { useMemo, useState } from 'react';
import { IconoBuscar, IconoCerrar } from '@/components/iconos';
import { adminInput } from '@/lib/admin-ui';
import {
  ICON_GROUPS,
  ICON_OPTIONS,
  getAutoIcon,
  getCategoryIconOption,
  type CategoryIconGroup,
} from '@/lib/category-icons';
import { normalizarTexto } from '@/lib/validations/category';

interface Props {
  nombreCategoria: string;
  value: string;
  onChange: (nextIconName: string) => void;
}

/**
 * Selector de íconos propios (G-79): agrupado por los 6 rubros, con buscador sin acentos,
 * etiquetas siempre visibles en móvil y sugerencia automática por el nombre.
 */
export default function SelectorIconoCategoria({ nombreCategoria, value, onChange }: Props) {
  const [busqueda, setBusqueda] = useState('');
  const [grupo, setGrupo] = useState<'Todos' | CategoryIconGroup>('Todos');

  const elegido = getCategoryIconOption(value);
  const autoName = nombreCategoria.trim() ? getAutoIcon(nombreCategoria) : 'IconoCuadricula';
  const autoOption = getCategoryIconOption(autoName);

  const opciones = useMemo(() => {
    const q = normalizarTexto(busqueda);
    return ICON_OPTIONS.filter((opt) => {
      if (grupo !== 'Todos' && opt.group !== grupo) return false;
      if (!q) return true;
      return normalizarTexto(opt.label).includes(q) || normalizarTexto(opt.group).includes(q);
    });
  }, [busqueda, grupo]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-sm">
        <div className="flex min-w-0 items-center gap-2.5">
          {autoOption && (
            <span className="iconos-marca flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-700">
              <autoOption.Icon className="h-5 w-5" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-brand-900">
              {elegido ? `Elegido: ${elegido.label}` : `Sugerido por el nombre: ${autoOption?.label ?? 'Otros'}`}
            </p>
            <p className="text-xs text-ink-soft">
              {elegido ? 'Puedes volver al automático cuando quieras.' : 'Si no eliges ninguno, se asigna este automáticamente.'}
            </p>
          </div>
        </div>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-brand-200 bg-white px-3 text-xs font-semibold text-brand-700 hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-brand-500"
          >
            Usar automático
          </button>
        )}
      </div>

      <div className="relative sm:max-w-sm">
        <IconoBuscar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar ícono (taladro, audio, laptop…)"
          aria-label="Buscar ícono"
          className={`${adminInput()} pl-9 pr-10`}
        />
        {busqueda && (
          <button
            type="button"
            onClick={() => setBusqueda('')}
            aria-label="Limpiar búsqueda de ícono"
            className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-ink"
          >
            <IconoCerrar className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div
        role="group"
        aria-label="Grupos de íconos"
        className="scrollbar-hide -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
      >
        {(['Todos', ...ICON_GROUPS] as const).map((g) => {
          const activo = grupo === g;
          return (
            <button
              key={g}
              type="button"
              aria-pressed={activo}
              onClick={() => setGrupo(g)}
              className={`inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-brand-500 ${
                activo
                  ? 'border-brand-500 bg-brand-500 text-white'
                  : 'border-line-strong bg-white text-ink-soft hover:border-brand-200 hover:bg-brand-50'
              }`}
            >
              {g}
            </button>
          );
        })}
      </div>

      {opciones.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-surface p-4 text-center text-sm text-muted">
          No hay íconos para «{busqueda.trim()}».{' '}
          <button type="button" onClick={() => { setBusqueda(''); setGrupo('Todos'); }} className="font-semibold text-brand-600 hover:underline">
            Ver todos
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
          {opciones.map(({ name, label, Icon }) => {
            const seleccionado = elegido?.name === name;
            const esAuto = !elegido && autoName === name;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={seleccionado}
                onClick={() => onChange(seleccionado ? '' : name)}
                className={`relative flex min-h-14 flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-2.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-brand-500 ${
                  seleccionado
                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                    : esAuto
                      ? 'border-brand-300 bg-white text-ink hover:border-brand-400'
                      : 'border-line bg-white text-ink-soft hover:border-brand-200 hover:text-ink'
                }`}
              >
                {esAuto && (
                  <span className="absolute right-1.5 top-1 rounded bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand-700">
                    Auto
                  </span>
                )}
                <Icon className={`h-5 w-5 shrink-0 ${seleccionado ? 'text-brand-700' : 'text-brand-700'}`} aria-hidden="true" />
                <span className="line-clamp-2 text-xs font-medium leading-tight">{label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
