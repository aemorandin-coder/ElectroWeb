'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import CategoryIconRenderer from '@/components/CategoryIconRenderer';
import { IconoBuscar, IconoCerrar, IconoCuadricula, IconoFlechaDerecha } from '@/components/iconos';
import { normalizarTexto } from '@/lib/validations/category';

export interface PublicSubcategoryChip {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  count: number;
}

export interface PublicCategoryCard {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  isDepartment: boolean;
  count: number;
  hijos: PublicSubcategoryChip[];
}

const contar = (n: number) => `${n} ${n === 1 ? 'producto' : 'productos'}`;

/**
 * Rejilla de categorías (G-79): oculta las vacías, separa departamentos de Tecnología, busca sin acentos
 * incluyendo subcategorías y evita truncados agresivos a 360 px.
 */
function filtrarCategorias(lista: PublicCategoryCard[], termino: string) {
  if (!termino) return lista.map((cat) => ({ cat, hijosCoincidentes: cat.hijos }));
  return lista
    .map((cat) => {
      const coincidePadre =
        normalizarTexto(cat.name).includes(termino) ||
        normalizarTexto(cat.description ?? '').includes(termino);
      const hijosCoincidentes = cat.hijos.filter((h) => normalizarTexto(h.name).includes(termino));
      if (!coincidePadre && hijosCoincidentes.length === 0) return null;
      return { cat, hijosCoincidentes: coincidePadre ? cat.hijos : hijosCoincidentes };
    })
    .filter((x): x is { cat: PublicCategoryCard; hijosCoincidentes: PublicSubcategoryChip[] } => x !== null);
}

export default function CategoriasClient({
  departamentos,
  categories,
}: {
  departamentos: PublicCategoryCard[];
  categories: PublicCategoryCard[];
}) {
  const [search, setSearch] = useState('');
  const termino = normalizarTexto(search);

  const depsVisibles = useMemo(() => filtrarCategorias(departamentos, termino), [departamentos, termino]);
  const catsVisibles = useMemo(() => filtrarCategorias(categories, termino), [categories, termino]);
  const totalCoincidencias = depsVisibles.length + catsVisibles.length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full max-w-sm">
          <label htmlFor="category-search" className="sr-only">Buscar categoría o subcategoría</label>
          <div className="relative">
            <IconoBuscar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
            <input
              id="category-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar categoría (ej. taladros, laptops…)"
              className="h-11 w-full rounded-lg border border-line-strong bg-white pl-9 pr-10 text-sm text-ink placeholder:text-subtle focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-ink"
              >
                <IconoCerrar className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        {termino && totalCoincidencias > 0 && (
          <p className="text-sm text-muted tabular-nums" aria-live="polite">
            {totalCoincidencias} {totalCoincidencias === 1 ? 'sección encontrada' : 'secciones encontradas'}
          </p>
        )}
      </div>

      {totalCoincidencias === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white px-6 py-12 text-center">
          <IconoCuadricula className="mb-3 h-10 w-10 text-subtle" aria-hidden="true" />
          <p className="font-semibold text-ink">
            {termino ? `No hay categorías para «${search.trim()}»` : 'Aún no hay categorías con productos publicados'}
          </p>
          <p className="mt-1 max-w-prose text-sm text-muted">
            {termino
              ? 'Puedes limpiar la búsqueda o buscar directamente entre todos los productos.'
              : 'Pronto iremos publicando nuevas secciones en el catálogo.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {termino && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="inline-flex h-11 items-center rounded-lg border border-line bg-white px-4 text-sm font-semibold text-ink-soft hover:bg-surface"
              >
                Limpiar búsqueda
              </button>
            )}
            <Link
              href={termino ? `/productos?search=${encodeURIComponent(search.trim())}` : '/productos'}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-brand-500 px-4 text-sm font-semibold text-white hover:bg-brand-600"
            >
              {termino ? `Buscar «${search.trim()}» en productos` : 'Ver todos los productos'}
              <IconoFlechaDerecha className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : (
        <>
          {depsVisibles.length > 0 && (
            <section aria-labelledby="departamentos-heading" className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 id="departamentos-heading" className="text-base font-bold text-ink sm:text-lg">Departamentos</h2>
              </div>
              <ul className="grid gap-4 lg:grid-cols-2">
                {depsVisibles.map(({ cat: dep, hijosCoincidentes }) => (
                  <li key={dep.id}>
                    <article className="flex h-full flex-col gap-4 rounded-2xl border border-brand-200 bg-white p-4 transition-colors hover:border-brand-300 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <Link
                          href={`/categorias/${dep.slug}`}
                          className="group flex min-w-0 flex-1 items-start gap-3.5 focus-visible:outline-2 focus-visible:outline-brand-500"
                        >
                          <span className="iconos-marca flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-100">
                            <CategoryIconRenderer iconName={dep.icon} categoryName={dep.name} className="h-6 w-6" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-base font-bold text-ink group-hover:text-brand-600 sm:text-lg">
                              {dep.name}
                            </span>
                            <span className="mt-0.5 block text-xs font-medium tabular-nums text-muted">
                              {contar(dep.count)}
                            </span>
                            {dep.description && (
                              <span className="mt-1.5 block max-w-prose text-xs leading-relaxed text-ink-soft">
                                {dep.description}
                              </span>
                            )}
                          </span>
                        </Link>
                        <Link
                          href={`/categorias/${dep.slug}`}
                          className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-brand-600 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500"
                        >
                          Ver todo <IconoFlechaDerecha className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>

                      {hijosCoincidentes.length > 0 && (
                        <ul className="flex flex-wrap gap-2 border-t border-line pt-3" aria-label={`Subcategorías de ${dep.name}`}>
                          {hijosCoincidentes.map((hijo) => (
                            <li key={hijo.id}>
                              <Link
                                href={`/categorias/${hijo.slug}`}
                                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink-soft transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-500"
                              >
                                <CategoryIconRenderer iconName={hijo.icon} categoryName={hijo.name} className="h-3.5 w-3.5 text-brand-700" />
                                <span>{hijo.name}</span>
                                <span className="tabular-nums text-muted">{hijo.count}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {catsVisibles.length > 0 && (
            <section aria-labelledby="tecnologia-heading" className="space-y-3">
              {depsVisibles.length > 0 && (
                <h2 id="tecnologia-heading" className="text-base font-bold text-ink sm:text-lg">Tecnología y digital</h2>
              )}
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4">
                {catsVisibles.map(({ cat: category, hijosCoincidentes }) => (
                  <li key={category.id}>
                    <article className="flex h-full flex-col gap-3 rounded-2xl border border-line bg-white p-3.5 transition-colors hover:border-brand-200 sm:p-4 lg:p-5">
                      <Link
                        href={`/categorias/${category.slug}`}
                        className="group flex flex-1 flex-col gap-3 focus-visible:outline-2 focus-visible:outline-brand-500"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="iconos-marca flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-100 sm:h-12 sm:w-12">
                            <CategoryIconRenderer iconName={category.icon} categoryName={category.name} className="h-6 w-6" />
                          </span>
                          <IconoFlechaDerecha className="mt-1 h-4 w-4 shrink-0 text-subtle transition-colors group-hover:text-brand-600" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="line-clamp-2 text-sm font-semibold text-ink group-hover:text-brand-600 lg:text-base">
                            {category.name}
                          </h3>
                          <p className="mt-0.5 text-xs tabular-nums text-muted">{contar(category.count)}</p>
                          {category.description && (
                            <p className="mt-1.5 hidden text-xs leading-relaxed text-ink-soft line-clamp-2 sm:block">
                              {category.description}
                            </p>
                          )}
                        </div>
                      </Link>

                      {hijosCoincidentes.length > 0 && (
                        <ul className="flex flex-wrap gap-1.5 border-t border-line pt-2.5" aria-label={`Subcategorías de ${category.name}`}>
                          {hijosCoincidentes.slice(0, 4).map((hijo) => (
                            <li key={hijo.id}>
                              <Link
                                href={`/categorias/${hijo.slug}`}
                                className="inline-flex min-h-7 items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-ink-soft transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-500"
                              >
                                <span className="truncate max-w-28">{hijo.name}</span>
                                <span className="tabular-nums text-muted">{hijo.count}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
