// Catálogo /productos (C-30). La URL es la fuente de verdad: búsqueda, filtros, orden y página
// se leen de searchParams y se resuelven en la base de datos (nada de traer todo y filtrar en el cliente).
// Mismas reglas de visibilidad que el home (publicados; sin stock ocultos si el admin lo pide).

import { cache } from 'react';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { publicProductInclude, toPublicProduct, type PublicProduct } from '@/lib/dto/product';
import { conOfertas, filtroEnOferta, getOfertasVigentes } from '@/lib/promotions';
import { mejorOferta } from '@/lib/promotions-core';
import { visibleProducts } from '@/lib/queries/home';
import { buscarEnCatalogo } from '@/lib/queries/busqueda-catalogo';
import { ORIGEN_TIENDA_CIUDAD, ORIGEN_TIENDA_ESTADO, slugEstado } from '@/lib/origen';
import { ordenarCategoriasLista } from '@/lib/validations/category';

export const CATALOG_PAGE_SIZE = 24;
const MAX_PRICE = 10_000_000;

export const SORT_OPTIONS = [
  { value: 'recientes', label: 'Más recientes' },
  { value: 'destacados', label: 'Destacados primero' },
  { value: 'precio-asc', label: 'Precio: menor a mayor' },
  { value: 'precio-desc', label: 'Precio: mayor a menor' },
  { value: 'nombre', label: 'Nombre (A-Z)' },
] as const;
/** "Más relevantes" solo existe con una búsqueda (C-160); sin ella el orden es "recientes". */
export const SORT_RELEVANCIA = { value: 'relevancia', label: 'Más relevantes' } as const;
export type CatalogSort = (typeof SORT_OPTIONS)[number]['value'] | typeof SORT_RELEVANCIA.value;

/** El orden cuando la URL no dice cuál: por relevancia si hay búsqueda, si no el más reciente. */
export const ordenPorDefecto = (search: string): CatalogSort => (search ? 'relevancia' : 'recientes');

export type CatalogType = 'digital' | 'fisico';
export type CatalogCondition = 'nuevo' | 'usado';

export interface CatalogParams {
  search: string;
  category: string | null;
  sort: CatalogSort;
  min: number | null;
  max: number | null;
  offers: boolean;
  inStock: boolean;
  type: CatalogType | null;
  /** C-119: nuevos, o usados/reacondicionados/caja abierta */
  condition: CatalogCondition | null;
  /** C-222: desde dónde sale, por estado (`?desde=aragua`); null = de todas partes */
  desde: string | null;
  page: number;
}

type RawSearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';

function parsePrice(value: string): number | null {
  if (!value.trim()) return null;
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Math.min(n, MAX_PRICE) : null;
}

/** Lee y sanea los parámetros. Acepta los nombres viejos (`q`, `categoria`) que puedan quedar en enlaces. */
export function parseCatalogParams(raw: RawSearchParams): CatalogParams {
  const search = (first(raw.search) || first(raw.q)).trim().slice(0, 100);
  const categoryRaw = (first(raw.category) || first(raw.categoria)).trim().toLowerCase();
  const category = /^[a-z0-9-]{1,80}$/.test(categoryRaw) ? categoryRaw : null;
  const sortRaw = first(raw.sort);
  const valido = SORT_OPTIONS.some((o) => o.value === sortRaw) || (sortRaw === SORT_RELEVANCIA.value && search !== '');
  const sort = (valido ? sortRaw : ordenPorDefecto(search)) as CatalogSort;
  let min = parsePrice(first(raw.min));
  let max = parsePrice(first(raw.max));
  if (min !== null && max !== null && min > max) [min, max] = [max, min];
  const typeRaw = first(raw.tipo);
  const conditionRaw = first(raw.condicion);
  const desdeRaw = first(raw.desde).trim().toLowerCase();
  const page = Math.min(1000, Math.max(1, Number.parseInt(first(raw.page), 10) || 1));
  return {
    search,
    category,
    sort,
    min,
    max,
    offers: first(raw.oferta) === '1',
    inStock: first(raw.disponible) === '1',
    type: typeRaw === 'digital' || typeRaw === 'fisico' ? typeRaw : null,
    condition: conditionRaw === 'nuevo' || conditionRaw === 'usado' ? conditionRaw : null,
    desde: /^[a-z0-9-]{2,40}$/.test(desdeRaw) ? desdeRaw : null,
    page,
  };
}

/**
 * URL de /productos con los parámetros actuales cambiados por `changes`.
 * Cualquier cambio que no sea de página vuelve a la página 1. Solo se escriben los valores que no son por defecto.
 */
export function catalogHref(params: CatalogParams, changes: Partial<CatalogParams> = {}): string {
  const next = { ...params, ...changes };
  if (!('page' in changes)) next.page = 1;
  // Sin búsqueda no hay "relevancia": al quitarla, el orden vuelve al más reciente
  if (!next.search && next.sort === 'relevancia') next.sort = 'recientes';
  // G-79: si solo hay categoría sin filtros, búsqueda, orden ni paginación extra, usar siempre la URL canónica /categorias/<slug>
  if (
    next.category &&
    !next.search &&
    next.min === null &&
    next.max === null &&
    !next.offers &&
    !next.inStock &&
    !next.type &&
    !next.condition &&
    !next.desde &&
    next.sort === ordenPorDefecto('') &&
    next.page === 1
  ) {
    return `/categorias/${next.category}`;
  }
  const query = new URLSearchParams();
  if (next.search) query.set('search', next.search);
  if (next.category) query.set('category', next.category);
  if (next.min !== null) query.set('min', String(next.min));
  if (next.max !== null) query.set('max', String(next.max));
  if (next.offers) query.set('oferta', '1');
  if (next.inStock) query.set('disponible', '1');
  if (next.type) query.set('tipo', next.type);
  if (next.condition) query.set('condicion', next.condition);
  if (next.desde) query.set('desde', next.desde);
  if (next.sort !== ordenPorDefecto(next.search)) query.set('sort', next.sort);
  if (next.page > 1) query.set('page', String(next.page));
  const qs = query.toString();
  return qs ? `/productos?${qs}` : '/productos';
}

/** ¿Hay algún filtro aplicado (sin contar orden ni página)? */
export function hasActiveFilters(params: CatalogParams): boolean {
  return Boolean(params.search || params.category || params.min !== null || params.max !== null || params.offers || params.inStock || params.type || params.condition || params.desde);
}

/** La página que se indexa: el catálogo o una categoría, sin búsqueda, filtros, orden ni páginas siguientes. */
export function isIndexableCatalog(params: CatalogParams): boolean {
  return !hasActiveFilters({ ...params, category: null }) && params.page === 1 && params.sort === ordenPorDefecto(params.search);
}

function filterConditions(params: CatalogParams, { withCategory, ofertas, busqueda, desde = null }: { withCategory: boolean; ofertas: Prisma.ProductWhereInput; busqueda: string[] | null; desde?: Prisma.ProductWhereInput | null }): Prisma.ProductWhereInput[] {
  const conditions: Prisma.ProductWhereInput[] = [];
  // La búsqueda (C-158) ya se resolvió sin acentos ni mayúsculas: aquí solo se pide esos productos
  if (busqueda) conditions.push({ id: { in: busqueda } });
  // C-200: una categoría madre (el departamento Ferretería) trae también lo de sus subcategorías
  if (withCategory && params.category) conditions.push({ category: { OR: [{ slug: params.category }, { parent: { slug: params.category } }] } });
  if (params.min !== null) conditions.push({ priceUSD: { gte: params.min } });
  if (params.max !== null) conditions.push({ priceUSD: { lte: params.max } });
  if (params.offers) conditions.push(ofertas);
  if (params.inStock) conditions.push({ OR: [{ productType: 'DIGITAL' }, { stock: { gt: 0 } }] });
  if (params.condition === 'nuevo') conditions.push({ condition: 'NEW' });
  if (params.condition === 'usado') conditions.push({ condition: { not: 'NEW' } });
  if (params.type) conditions.push({ productType: params.type === 'digital' ? 'DIGITAL' : 'PHYSICAL' });
  if (desde) conditions.push(desde);
  return conditions;
}

/** C-222: un lugar desde donde sale lo físico: la tienda o el estado de los proveedores que despachan ellos mismos */
export interface CatalogUbicacion {
  /** El estado en la dirección (`?desde=aragua`) */
  slug: string;
  estado: string;
  ciudades: string[];
  /** Es la tienda (Guanare): se puede retirar ahí */
  propio: boolean;
  count: number;
}

type Ubicacion = Omit<CatalogUbicacion, 'count'> & { proveedores: string[] };

/** Los lugares desde donde sale algo: la tienda y cada estado de los proveedores que despachan ellos mismos (C-199) */
async function ubicaciones(): Promise<Ubicacion[]> {
  const proveedores = await prisma.supplier.findMany({ where: { dispatchCityCode: { not: null } }, select: { id: true, dispatchCityName: true, dispatchStateName: true } });
  const porSlug = new Map<string, Ubicacion>();
  porSlug.set(slugEstado(ORIGEN_TIENDA_ESTADO), { slug: slugEstado(ORIGEN_TIENDA_ESTADO), estado: ORIGEN_TIENDA_ESTADO, ciudades: [ORIGEN_TIENDA_CIUDAD], propio: true, proveedores: [] });
  for (const p of proveedores) {
    const estado = p.dispatchStateName || p.dispatchCityName || 'Otra ciudad';
    const slug = slugEstado(estado);
    const u = porSlug.get(slug) ?? { slug, estado, ciudades: [], propio: false, proveedores: [] };
    if (p.dispatchCityName && !u.ciudades.includes(p.dispatchCityName)) u.ciudades.push(p.dispatchCityName);
    u.proveedores.push(p.id);
    porSlug.set(slug, u);
  }
  return [...porSlug.values()];
}

/** Lo físico que sale de ese lugar: de la tienda (sin proveedor que despache) o de esos proveedores */
function condicionDe(u: Ubicacion): Prisma.ProductWhereInput {
  const partes: Prisma.ProductWhereInput[] = [];
  if (u.propio) partes.push({ OR: [{ supplierId: null }, { supplier: { dispatchCityCode: null } }] });
  if (u.proveedores.length > 0) partes.push({ supplierId: { in: u.proveedores } });
  return { productType: 'PHYSICAL', OR: partes };
}

const ORDER_BY: Record<CatalogSort, Prisma.ProductOrderByWithRelationInput[]> = {
  // "relevancia" no la da la base: la resuelve `idsEnOrden`. Si algo la pide aquí, cae al más reciente.
  relevancia: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }, { id: 'asc' }],
  recientes: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }, { id: 'asc' }],
  destacados: [{ isFeatured: 'desc' }, { publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }, { id: 'asc' }],
  'precio-asc': [{ priceUSD: 'asc' }, { id: 'asc' }],
  'precio-desc': [{ priceUSD: 'desc' }, { id: 'asc' }],
  nombre: [{ name: 'asc' }, { id: 'asc' }],
};

export interface CatalogCategoryFacet {
  id: string;
  name: string;
  slug: string;
  count: number;
  isDepartment?: boolean;
  sortOrder?: number;
  hijos?: Array<{ id: string; name: string; slug: string; count: number; sortOrder?: number }>;
}

/** Categoría elegida: además del conteo, ícono y descripción para el encabezado (C-54). */
export interface CatalogCurrentCategory extends CatalogCategoryFacet {
  icon: string | null;
  description: string | null;
  /**
   * C-200: el departamento aparte al que pertenece (ella misma, si es el departamento), con sus subcategorías para los
   * chips de arriba y su aviso del envío. null si no es de un departamento.
   */
  departamento: {
    name: string;
    slug: string;
    description: string | null;
    hijos: Array<{ id: string; name: string; slug: string; icon: string | null; count: number }>;
  } | null;
  /** G-79: grupo padre (departamento o categoría principal de tecnología) si tiene subcategorías con productos */
  grupo: {
    id: string;
    name: string;
    slug: string;
    isDepartment: boolean;
    hijos: Array<{ id: string; name: string; slug: string; icon: string | null; count: number }>;
  } | null;
  /** C-200: la categoría madre, para la miga de pan ("Productos › Categorías › Ferretería › Pinturas") */
  parent: { name: string; slug: string } | null;
}

export interface CatalogResult {
  products: PublicProduct[];
  total: number;
  page: number;
  totalPages: number;
  /** Categorías con productos para los filtros actuales (ignorando la categoría elegida) */
  categories: CatalogCategoryFacet[];
  /** Categoría elegida, si existe */
  currentCategory: CatalogCurrentCategory | null;
  /** La búsqueda no coincidió exacto: se muestran productos que se parecen (C-158) */
  aproximado: boolean;
  /** C-222: desde dónde sale, con cuántos productos hay en cada lugar para los demás filtros (sin los que no tienen) */
  ubicaciones: CatalogUbicacion[];
  /** C-222: cuántos hay de todas partes con los demás filtros (el "De todas partes" del filtro) */
  totalSinDesde: number;
}

/**
 * Los ids que cumplen `where`, en el orden que la base no puede dar (C-160); null si basta con ordenar en la base.
 * - Relevancia: el orden de `buscarEnCatalogo`.
 * - Precio con una oferta de la tienda vigente: se ordena por el precio que paga el cliente (con la oferta), no por el
 *   precio de lista: con la base, un producto rebajado salía en un lugar que no era el de su precio.
 * Son pocos productos: se trae la lista de ids y se pagina aquí.
 */
async function idsEnOrden(where: Prisma.ProductWhereInput, params: CatalogParams, coincidencias: { ids: string[] } | null): Promise<string[] | null> {
  if (params.sort === 'relevancia' && coincidencias) {
    const puesto = new Map(coincidencias.ids.map((id, i) => [id, i]));
    const filas = await prisma.product.findMany({ where, select: { id: true } });
    return filas.map((f) => f.id).sort((a, b) => (puesto.get(a) ?? Infinity) - (puesto.get(b) ?? Infinity));
  }
  if (params.sort === 'precio-asc' || params.sort === 'precio-desc') {
    const ofertas = (await getOfertasVigentes()).filter((o) => o.kind === 'AUTOMATIC');
    if (ofertas.length === 0) return null;
    const filas = await prisma.product.findMany({ where, select: { id: true, priceUSD: true, categoryId: true, productType: true } });
    const sentido = params.sort === 'precio-asc' ? 1 : -1;
    return filas
      .map((f) => {
        const lista = Number(f.priceUSD);
        return { id: f.id, precio: mejorOferta(ofertas, { id: f.id, categoryId: f.categoryId, productType: f.productType }, lista)?.priceUSD ?? lista };
      })
      .sort((a, b) => sentido * (a.precio - b.precio) || a.id.localeCompare(b.id))
      .map((f) => f.id);
  }
  return null;
}

export async function getCatalog(params: CatalogParams): Promise<CatalogResult> {
  // "Solo ofertas" incluye las ofertas de la tienda vigentes (C-102), no solo el precio anterior
  const ofertas = params.offers ? await filtroEnOferta() : {};
  const coincidencias = params.search ? await buscarEnCatalogo(params.search) : null;
  const busqueda = coincidencias?.ids ?? null;
  // C-222: desde dónde sale (un estado que no existe se ignora)
  const lugares = await ubicaciones();
  const elegido = params.desde ? lugares.find((u) => u.slug === params.desde) ?? null : null;
  const desde = elegido ? condicionDe(elegido) : null;
  const where = await visibleProducts({ AND: filterConditions(params, { withCategory: true, ofertas, busqueda, desde }) });
  const whereWithoutCategory = await visibleProducts({ AND: filterConditions(params, { withCategory: false, ofertas, busqueda, desde }) });
  const whereSinDesde = await visibleProducts({ AND: filterConditions(params, { withCategory: true, ofertas, busqueda }) });

  const [total, counts, porLugar, totalSinDesde] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.groupBy({ by: ['categoryId'], where: whereWithoutCategory, _count: { categoryId: true } }),
    Promise.all(lugares.map((u) => prisma.product.count({ where: { AND: [whereSinDesde, condicionDe(u)] } }))),
    elegido ? prisma.product.count({ where: whereSinDesde }) : null,
  ]);

  const totalPages = Math.max(1, Math.ceil(total / CATALOG_PAGE_SIZE));
  // Una página fuera de rango muestra la última en vez de una lista vacía
  const page = Math.min(params.page, totalPages);

  const enOrden = await idsEnOrden(where, params, coincidencias);
  const idsDeLaPagina = enOrden?.slice((page - 1) * CATALOG_PAGE_SIZE, page * CATALOG_PAGE_SIZE) ?? null;

  const [filas, allCategoryRows, selected] = await Promise.all([
    idsDeLaPagina
      ? prisma.product.findMany({ where: { id: { in: idsDeLaPagina } }, include: publicProductInclude })
      : prisma.product.findMany({
          where,
          include: publicProductInclude,
          orderBy: ORDER_BY[params.sort],
          skip: (page - 1) * CATALOG_PAGE_SIZE,
          take: CATALOG_PAGE_SIZE,
        }),
    prisma.category.findMany({
      select: { id: true, name: true, slug: true, parentId: true, isDepartment: true, sortOrder: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    }),
    params.category ? prisma.category.findUnique({
      where: { slug: params.category },
      select: {
        id: true, name: true, slug: true, icon: true, description: true, isDepartment: true, sortOrder: true,
        children: { select: { id: true, name: true, slug: true, icon: true, sortOrder: true } },
        parent: { select: { id: true, name: true, slug: true, description: true, isDepartment: true, sortOrder: true, children: { select: { id: true, name: true, slug: true, icon: true, sortOrder: true } } } },
      },
    }) : null,
  ]);

  // Con orden en memoria, la base devuelve la página sin orden: se acomoda como dijo `idsEnOrden`
  const rows = idsDeLaPagina
    ? [...filas].sort((a, b) => idsDeLaPagina.indexOf(a.id) - idsDeLaPagina.indexOf(b.id))
    : filas;

  const countById = new Map(counts.map((c) => [c.categoryId, c._count.categoryId]));
  const hijosPorPadre = new Map<string, typeof allCategoryRows>();
  for (const cat of allCategoryRows) {
    if (cat.parentId) {
      hijosPorPadre.set(cat.parentId, [...(hijosPorPadre.get(cat.parentId) ?? []), cat]);
    }
  }
  const categories = ordenarCategoriasLista(
    allCategoryRows
      .filter((c) => c.parentId === null)
      .map((raiz) => {
        const hijos = ordenarCategoriasLista(
          (hijosPorPadre.get(raiz.id) ?? [])
            .map((h) => ({ id: h.id, name: h.name, slug: h.slug, sortOrder: h.sortOrder, count: countById.get(h.id) ?? 0, productCount: countById.get(h.id) ?? 0 }))
            .filter((h) => h.count > 0),
        ).map(({ id, name, slug, count, sortOrder }) => ({ id, name, slug, count, sortOrder }));
        const totalRaiz = (countById.get(raiz.id) ?? 0) + hijos.reduce((s, h) => s + h.count, 0);
        return {
          id: raiz.id,
          name: raiz.name,
          slug: raiz.slug,
          isDepartment: raiz.isDepartment,
          sortOrder: raiz.sortOrder,
          count: totalRaiz,
          productCount: totalRaiz,
          hijos,
        };
      })
      .filter((c) => c.count > 0),
  ).map(({ id, name, slug, isDepartment, sortOrder, count, hijos }) => ({
    id, name, slug, isDepartment, sortOrder, count, hijos,
  }));

  return {
    products: await conOfertas(rows.map(toPublicProduct)),
    total,
    page,
    totalPages,
    categories,
    currentCategory: selected ? categoriaElegida(selected, countById) : null,
    aproximado: coincidencias?.aproximado ?? false,
    ubicaciones: lugares
      .map((u, i) => ({ slug: u.slug, estado: u.estado, ciudades: u.ciudades, propio: u.propio, count: porLugar[i] }))
      .filter((u) => u.count > 0 || u.slug === elegido?.slug),
    totalSinDesde: totalSinDesde ?? total,
  };
}

type HijoBase = { id: string; name: string; slug: string; icon: string | null; sortOrder: number };
type CategoriaDeLaBase = {
  id: string; name: string; slug: string; icon: string | null; description: string | null; isDepartment: boolean; sortOrder: number;
  children: HijoBase[];
  parent: { id: string; name: string; slug: string; description: string | null; isDepartment: boolean; sortOrder: number; children: HijoBase[] } | null;
};

/** C-200 / G-79: categoría elegida con conteo sumado de hijas y chips para cualquier padre (departamento o tecnología) */
function categoriaElegida(c: CategoriaDeLaBase, countById: Map<string, number>): CatalogCurrentCategory {
  const contar = (id: string) => countById.get(id) ?? 0;
  const conConteo = (hijos: HijoBase[]) =>
    ordenarCategoriasLista(
      hijos
        .map((h) => ({ id: h.id, name: h.name, slug: h.slug, icon: h.icon, sortOrder: h.sortOrder, count: contar(h.id), productCount: contar(h.id) }))
        .filter((h) => h.count > 0),
    ).map(({ id, name, slug, icon, count }) => ({ id, name, slug, icon, count }));

  const hijosDirectos = conConteo(c.children);
  const departamento = c.isDepartment
    ? { name: c.name, slug: c.slug, description: c.description, hijos: hijosDirectos }
    : c.parent?.isDepartment
      ? { name: c.parent.name, slug: c.parent.slug, description: c.parent.description, hijos: conConteo(c.parent.children) }
      : null;

  const grupoBase = c.parent ?? c;
  const hijosGrupo = c.parent ? conConteo(c.parent.children) : hijosDirectos;
  const grupo = hijosGrupo.length > 0
    ? { id: grupoBase.id, name: grupoBase.name, slug: grupoBase.slug, isDepartment: grupoBase.isDepartment, hijos: hijosGrupo }
    : null;

  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    icon: c.icon,
    description: c.description,
    isDepartment: c.isDepartment,
    sortOrder: c.sortOrder,
    count: contar(c.id) + c.children.reduce((suma, h) => suma + contar(h.id), 0),
    departamento,
    grupo,
    parent: c.parent ? { name: c.parent.name, slug: c.parent.slug } : null,
  };
}

export interface CategorySummary {
  name: string;
  slug: string;
  /** Texto que escribió el equipo en Categorías; null si no hay */
  description: string | null;
  /** Hasta 4 marcas, primero las que tienen más productos */
  brands: string[];
  /** G-79: true si tiene al menos 1 producto visible (para emitir noindex si está vacía) */
  hasVisibleProducts: boolean;
}

/**
 * C-149: lo que hay hoy en una categoría, para su texto en la página y en los buscadores.
 * `cache()`: generateMetadata y la página comparten la consulta.
 */
export const getCategorySummary = cache(async (slug: string): Promise<CategorySummary | null> => {
  const category = await prisma.category.findUnique({ where: { slug }, select: { id: true, name: true, slug: true, description: true, children: { select: { id: true } } } });
  if (!category) return null;
  const ids = [category.id, ...category.children.map((c) => c.id)];
  const [byBrand, unoVisible] = await Promise.all([
    prisma.product.groupBy({
      by: ['brandId'],
      // C-200: con las de sus subcategorías (el departamento Ferretería no tiene productos propios)
      where: await visibleProducts({ categoryId: { in: ids }, brandId: { not: null } }),
      _count: { brandId: true },
      orderBy: { _count: { brandId: 'desc' } },
      take: 4,
    }),
    prisma.product.findFirst({
      where: await visibleProducts({ categoryId: { in: ids } }),
      select: { id: true },
    }),
  ]);
  const idsMarcas = byBrand.map((row) => row.brandId).filter((id): id is string => Boolean(id));
  const names = idsMarcas.length > 0 ? await prisma.brand.findMany({ where: { id: { in: idsMarcas } }, select: { id: true, name: true } }) : [];
  const nameById = new Map(names.map((brand) => [brand.id, brand.name]));
  return {
    name: category.name,
    slug: category.slug,
    description: category.description?.trim() || null,
    brands: idsMarcas.map((id) => nameById.get(id)).filter((name): name is string => Boolean(name)),
    hasVisibleProducts: Boolean(unoVisible),
  };
});

const listaEs = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}` : items[0] ?? '');

/**
 * Texto propio de la categoría: el que escribió el equipo o, si no hay, uno armado con las marcas que la tienda
 * tiene hoy en ella. Sin la cantidad: la página ya la dice debajo. El envío solo se menciona si está activo en Configuración.
 */
export function categoryText(summary: CategorySummary, deliveryEnabled: boolean): string {
  if (summary.description) return summary.description;
  const que = summary.brands.length > 0
    ? `${summary.name} de ${summary.brands.length === 1 ? 'la marca' : 'marcas como'} ${listaEs(summary.brands)}`
    : `Todo lo que tenemos en ${summary.name}`;
  return `${que}. Precios en dólares y en bolívares${deliveryEnabled ? ', con envíos a toda Venezuela' : ''}.`;
}
