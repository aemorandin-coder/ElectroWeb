import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { IconoBolsa, IconoBuscar, IconoCerrar, IconoInfo } from '@/components/iconos';
import CategoryIconRenderer from '@/components/CategoryIconRenderer';
import CatalogFilters from '@/components/catalog/CatalogFilters';
import CatalogPagination from '@/components/catalog/CatalogPagination';
import FiltersDrawer from '@/components/catalog/FiltersDrawer';
import SortSelect from '@/components/catalog/SortSelect';
import Footer from '@/components/Footer';
import PublicHeader from '@/components/public/PublicHeader';
import Container from '@/components/ui/Container';
import PageHeader from '@/components/ui/PageHeader';
import ProductCard from '@/components/ui/ProductCard';
import { formatUSD } from '@/lib/currency';
import { prisma } from '@/lib/prisma';
import {
  CATALOG_PAGE_SIZE,
  catalogHref,
  categoryText,
  getCatalog,
  getCategorySummary,
  hasActiveFilters,
  isIndexableCatalog,
  parseCatalogParams,
  SORT_OPTIONS,
  SORT_RELEVANCIA,
  type CatalogParams,
} from '@/lib/queries/catalog';
import { getAutoIcon } from '@/lib/category-icons';
import { getHomeSettings, getRubros, rubrosEnPalabras } from '@/lib/queries/home';

/** "Tecnología, ferretería…": la primera letra en mayúscula */
const mayuscula = (texto: string) => texto.charAt(0).toLocaleUpperCase('es') + texto.slice(1);
import { getPublicSettings } from '@/lib/site-settings';
import JsonLd from '@/components/seo/JsonLd';
import { compartirPagina, imagenDeCategoria } from '@/lib/og/datos';
import { breadcrumbJsonLd, plainText, productListJsonLd } from '@/lib/seo';

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = parseCatalogParams(await searchParams);
  const [settings, publicSettings, category] = await Promise.all([
    prisma.companySettings.findFirst({
      select: { productsMetaTitle: true, productsMetaDescription: true, productsMetaKeywords: true, productsMetaImage: true },
    }),
    getPublicSettings(),
    params.category ? getCategorySummary(params.category) : null,
  ]);

  // C-149: cada categoría tiene su propio texto en los buscadores (antes todas repetían el del catálogo)
  const description = category
    ? plainText(categoryText(category, publicSettings.deliveryEnabled), 160)
    : settings?.productsMetaDescription || `${mayuscula(rubrosEnPalabras(await getRubros()))} con envíos a toda Venezuela. Precios en dólares y bolívares.`;
  // La dirección propia de la categoría es /categorias/<slug>: /productos?category=<slug> apunta a ella
  const canonical = category ? `/categorias/${category.slug}` : '/productos';
  // C-178: la categoría lleva su tarjeta con sus productos; el catálogo, la imagen de Configuración → SEO o la generada
  const imagenCategoria = category ? await imagenDeCategoria(category) : null;
  const compartir = imagenCategoria
    ? { openGraph: { url: canonical, type: 'website' as const, locale: 'es_VE', images: [imagenCategoria] }, twitter: { card: 'summary_large_image' as const, images: [imagenCategoria.url] } }
    : await compartirPagina('productos', canonical, settings?.productsMetaImage);

  // El layout agrega " | Empresa": el título propio del admin se usa tal cual para no repetirla
  const title: Metadata['title'] = params.search
    ? `Resultados para "${params.search}"`
    : category
      ? `${category.name} en Venezuela`
      : settings?.productsMetaTitle
        ? { absolute: settings.productsMetaTitle }
        : 'Productos';


  return {
    title,
    description,
    keywords: settings?.productsMetaKeywords ? settings.productsMetaKeywords.split(',').map((k) => k.trim()) : undefined,
    alternates: { canonical },
    // Búsquedas, filtros, páginas siguientes y categorías vacías (G-79) no se indexan
    robots: isIndexableCatalog(params) && (!category || category.hasVisibleProducts) ? undefined : { index: false, follow: true },
    openGraph: { ...compartir.openGraph, description },
    twitter: compartir.twitter,
  };
}

/** Filtros aplicados como chips con enlace para quitar cada uno. */
function activeChips(params: CatalogParams, categoryName: string | null, lugar: string | null): Array<{ label: string; href: string }> {
  const chips: Array<{ label: string; href: string }> = [];
  if (params.search) chips.push({ label: `"${params.search}"`, href: catalogHref(params, { search: '' }) });
  if (params.category) chips.push({ label: categoryName ?? params.category, href: catalogHref(params, { category: null }) });
  if (params.min !== null) chips.push({ label: `Desde ${formatUSD(params.min)}`, href: catalogHref(params, { min: null }) });
  if (params.max !== null) chips.push({ label: `Hasta ${formatUSD(params.max)}`, href: catalogHref(params, { max: null }) });
  if (params.offers) chips.push({ label: 'Ofertas', href: catalogHref(params, { offers: false }) });
  if (params.inStock) chips.push({ label: 'Disponibles', href: catalogHref(params, { inStock: false }) });
  if (params.type) chips.push({ label: params.type === 'digital' ? 'Digitales' : 'Físicos', href: catalogHref(params, { type: null }) });
  if (params.condition) chips.push({ label: params.condition === 'nuevo' ? 'Nuevos' : 'Usados y reacondicionados', href: catalogHref(params, { condition: null }) });
  // C-222: desde dónde sale
  if (params.desde && lugar) chips.push({ label: `Desde ${lugar}`, href: catalogHref(params, { desde: null }) });
  return chips;
}

/**
 * Catálogo (C-30). Todo sale del servidor según la URL: búsqueda (`search`, la usa el buscador del header),
 * `category`, `min`/`max`, `oferta`, `disponible`, `tipo`, `sort` y `page`.
 * Lo primero que se ve en el teléfono son productos, no un mensaje.
 */
export default async function ProductosPage({ searchParams }: PageProps) {
  const raw = await searchParams;
  const params = parseCatalogParams(raw);
  // El formulario de filtros envía también los campos vacíos (max=&tipo=): se redirige a la URL limpia
  if (Object.values(raw).some((value) => value === '' || (Array.isArray(value) && value.includes('')))) {
    redirect(catalogHref(params, { page: params.page }));
  }
  const [settings, homeSettings, catalog, summary] = await Promise.all([
    getPublicSettings(),
    getHomeSettings(),
    getCatalog(params),
    params.category ? getCategorySummary(params.category) : null,
  ]);
  const { products, total, page, totalPages, categories, currentCategory, aproximado, ubicaciones, totalSinDesde } = catalog;
  // C-225: lo que vende la tienda, para el texto del catálogo
  const rubros = await getRubros();
  const current = { ...params, page };
  // Solo la página que se indexa (el catálogo o una categoría, sin búsqueda ni filtros) lleva datos estructurados
  const indexable = isIndexableCatalog(params);

  const heading = params.search ? `Resultados para "${params.search}"` : currentCategory?.name ?? 'Productos';
  const chips = activeChips(current, currentCategory?.name ?? null, ubicaciones.find((u) => u.slug === current.desde)?.estado ?? null);
  const filterCount = chips.filter((chip) => !chip.label.startsWith('"')).length;
  // "Más relevantes" solo con una búsqueda (C-160)
  const sortOptions = (params.search ? [SORT_RELEVANCIA, ...SORT_OPTIONS] : SORT_OPTIONS).map((option) => ({ ...option, href: catalogHref(current, { sort: option.value }) }));
  const rangeStart = total === 0 ? 0 : (page - 1) * CATALOG_PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * CATALOG_PAGE_SIZE, total);
  // G-79: tanto departamentos como categorías padre de tecnología muestran sus subcategorías en chips
  const departamento = currentCategory?.departamento ?? null;
  const grupo = currentCategory?.grupo ?? null;
  const chipClass = (activo: boolean) => `inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-medium ${activo ? 'border-brand-500 bg-brand-500 text-white' : 'border-line bg-white text-ink-soft hover:border-brand-200'}`;

  return (
    <div className="min-h-dvh bg-surface">
      <PublicHeader />
      {indexable && (
        <>
          <JsonLd
            data={breadcrumbJsonLd([
              { name: 'Inicio', path: '/' },
              { name: 'Productos', path: '/productos' },
              ...(currentCategory ? [{ name: 'Categorías', path: '/categorias' }] : []),
              ...(currentCategory?.parent ? [{ name: currentCategory.parent.name, path: `/categorias/${currentCategory.parent.slug}` }] : []),
              ...(currentCategory ? [{ name: currentCategory.name, path: `/categorias/${currentCategory.slug}` }] : []),
            ])}
          />
          {products.length > 0 && <JsonLd data={productListJsonLd(heading, products)} />}
        </>
      )}

      <main>
        <PageHeader
          breadcrumbs={[
            { label: 'Productos', href: currentCategory || params.search ? '/productos' : undefined },
            ...(currentCategory ? [{ label: 'Categorías', href: '/categorias' }] : []),
            ...(currentCategory?.parent ? [{ label: currentCategory.parent.name, href: `/categorias/${currentCategory.parent.slug}` }] : []),
            ...(currentCategory ? [{ label: currentCategory.name }] : []),
          ]}
          icon={
            currentCategory ? <CategoryIconRenderer iconName={currentCategory.icon || getAutoIcon(currentCategory.name)} />
              : params.search ? <IconoBuscar /> : <IconoBolsa />
          }
          eyebrow={params.search ? 'Búsqueda' : currentCategory?.departamento ? 'Departamento' : currentCategory ? 'Categoría' : 'Catálogo'}
          title={heading}
          description={
            params.search ? undefined
              : summary ? categoryText(summary, settings.deliveryEnabled)
                : `${mayuscula(rubrosEnPalabras(rubros))} con envíos a toda Venezuela. Precios en dólares y bolívares.`
          }
          meta={
            <p className="text-sm text-muted" aria-live="polite">
              {total === 0 ? 'Sin resultados' : totalPages > 1 ? `${rangeStart}–${rangeEnd} de ${total} productos` : `${total} ${total === 1 ? 'producto' : 'productos'}`}
            </p>
          }
          actions={
            <div className="hidden lg:block">
              <SortSelect id="sort-desktop" value={params.sort} options={sortOptions} />
            </div>
          }
        />
        <Container className="pb-10 pt-3 lg:pt-6">
          {/* Móvil: filtros y orden en una fila, categorías deslizables debajo */}
          <div className="mt-3 flex gap-2 lg:hidden">
            <FiltersDrawer activeCount={filterCount}>
              <CatalogFilters params={current} categories={categories} ubicaciones={ubicaciones} totalSinDesde={totalSinDesde} idPrefix="movil" />
            </FiltersDrawer>
            <SortSelect id="sort-mobile" value={params.sort} options={sortOptions} />
          </div>
          {grupo && (
            <div className="mt-3 lg:mb-5 lg:mt-0">
              {/* En una de las subcategorías de un departamento, el aviso del departamento (en el departamento ya va arriba) */}
              {departamento?.description && currentCategory?.slug !== departamento.slug && (
                <p className="mb-2 flex items-start gap-1.5 text-sm text-ink-soft">
                  <IconoInfo className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  {departamento.description}
                </p>
              )}
              <ul className="scrollbar-hide -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0" aria-label={`Categorías de ${grupo.name}`}>
                <li className="shrink-0">
                  <Link href={catalogHref(current, { category: grupo.slug })} aria-current={currentCategory?.slug === grupo.slug ? 'true' : undefined} className={chipClass(currentCategory?.slug === grupo.slug)}>
                    Todas
                  </Link>
                </li>
                {grupo.hijos.map((hijo) => (
                  <li key={hijo.id} className="shrink-0">
                    <Link href={catalogHref(current, { category: hijo.slug })} aria-current={currentCategory?.slug === hijo.slug ? 'true' : undefined} className={chipClass(currentCategory?.slug === hijo.slug)}>
                      <CategoryIconRenderer iconName={hijo.icon} categoryName={hijo.name} className="h-4 w-4" />
                      {hijo.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {categories.length > 1 && !grupo && (
            <ul className="scrollbar-hide -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:hidden" aria-label="Categorías">
              <li className="shrink-0">
                <Link
                  href={catalogHref(current, { category: null })}
                  aria-current={!params.category ? 'true' : undefined}
                  className={`inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium ${!params.category ? 'border-brand-500 bg-brand-500 text-white' : 'border-line bg-white text-ink-soft'}`}
                >
                  Todas
                </Link>
              </li>
              {categories.map((category) => (
                <li key={category.id} className="shrink-0">
                  <Link
                    href={catalogHref(current, { category: category.slug })}
                    aria-current={params.category === category.slug ? 'true' : undefined}
                    className={`inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium ${params.category === category.slug ? 'border-brand-500 bg-brand-500 text-white' : 'border-line bg-white text-ink-soft'}`}
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {chips.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Filtros aplicados">
              {chips.map((chip) => (
                <li key={chip.label}>
                  <Link
                    href={chip.href}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-brand-50 pl-3 pr-2 text-xs font-semibold text-brand-700 hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-brand-500"
                    aria-label={`Quitar filtro ${chip.label}`}
                  >
                    {chip.label}
                    <IconoCerrar className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 lg:mt-6 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8">
            <aside className="hidden lg:block" aria-label="Filtros">
              <div className="sticky top-28 rounded-xl border border-line bg-white p-4">
                <CatalogFilters params={current} categories={categories} ubicaciones={ubicaciones} totalSinDesde={totalSinDesde} idPrefix="escritorio" />
              </div>
            </aside>

            <section aria-label="Resultados">
              {products.length > 0 ? (
                <>
                  {aproximado && (
                    <p role="status" className="mb-3 rounded-lg bg-brand-50 px-3 py-2 text-sm text-ink-soft">
                      No encontramos «{params.search}» tal cual. Estos productos se le parecen.
                    </p>
                  )}
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:gap-4 xl:grid-cols-4">
                    {products.map((product, index) => (
                      <li key={product.id}>
                        <ProductCard product={product} exchangeRateVES={settings.exchangeRateVES} lowStockThreshold={homeSettings.lowStockThreshold} priority={index < 4} />
                      </li>
                    ))}
                  </ul>
                  <CatalogPagination params={current} page={page} totalPages={totalPages} />
                </>
              ) : (
                <div className="rounded-xl border border-line bg-white px-6 py-12 text-center">
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                    <IconoBuscar className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h2 className="mt-4 text-lg font-semibold text-ink">No encontramos productos</h2>
                  <p className="mx-auto mt-1 max-w-md text-sm text-muted">
                    {hasActiveFilters(params) ? 'Prueba quitando algún filtro o buscando con otras palabras.' : 'Pronto tendremos productos en esta sección.'}
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {hasActiveFilters(params) && (
                      <Link href="/productos" className="inline-flex h-11 items-center rounded-lg border border-line bg-white px-4 text-sm font-semibold text-ink-soft hover:bg-surface">
                        Ver todos los productos
                      </Link>
                    )}
                    <Link href="/solicitar-producto" className="inline-flex h-11 items-center rounded-lg bg-brand-500 px-4 text-sm font-semibold text-white hover:bg-brand-600">
                      Solicitar un producto
                    </Link>
                  </div>
                </div>
              )}
            </section>
          </div>

          <section aria-labelledby="solicitar-title" className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl bg-gradient-to-r from-brand-700 via-brand-600 to-brand-500 p-5 text-white sm:flex-row sm:items-center lg:p-6">
            <div>
              <h2 id="solicitar-title" className="text-lg font-bold lg:text-xl">¿No encuentras lo que buscas?</h2>
              <p className="mt-1 text-sm text-white/90">Dinos qué producto necesitas y te lo conseguimos al mejor precio.</p>
            </div>
            <Link href="/solicitar-producto" className="inline-flex h-11 shrink-0 items-center rounded-lg bg-white px-5 text-sm font-semibold text-brand-700 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              Solicitar un producto
            </Link>
          </section>
        </Container>
      </main>

      <Footer />
    </div>
  );
}
