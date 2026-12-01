// Consultas del home (C-13). Solo servidor: los Server Components las llaman directamente.
// Todas devuelven el DTO público (lib/dto/product.ts) y respetan autoHideOutOfStock:
// con el ajuste activo, los productos físicos sin stock no aparecen (los digitales sí).
// Envueltas en React cache(): varias secciones de la misma página no repiten la consulta.

import { cache } from 'react';
import type { PaymentMethodType, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { expandirCategoryIds, getCategoriasArbol } from '@/lib/categorias/arbol';
import { publicProductInclude, toPublicProduct, type PublicProduct } from '@/lib/dto/product';
import { conOfertas, filtroEnOferta } from '@/lib/promotions';
import { repartirCategorias } from '@/lib/inicio/reparto';
import { ordenarCategoriasLista } from '@/lib/validations/category';
import {
  etiquetaPlataforma, extraerYoutubeId, lanzamientoActivo, nombreBaseJuego, paletaLanzamiento, type PaletaLanzamiento,
} from '@/lib/lanzamiento';
import {
  leerConfigSeccionesPortada, normalizarPosicionVideo, type HomeSectionsConfig, type PosicionVideoPortada,
} from '@/lib/portada';

const MAX_LIMIT = 50;
const clampLimit = (value: number) => Math.min(MAX_LIMIT, Math.max(1, Math.floor(value) || 1));

export interface HomeSettings {
  autoHideOutOfStock: boolean;
  maxFeaturedProducts: number;
  lowStockThreshold: number;
  showCategories: boolean;
  maxCategoriesDisplay: number;
  homeSectionsConfig: HomeSectionsConfig;
  homeBannerEnabled: boolean;
  homeBannerText: string | null;
  homeBannerLink: string | null;
  homeRotateFeatured: boolean;
  homeCategoryShelves: number;
  homeVideoPosition: PosicionVideoPortada;
}

export const getHomeSettings = cache(async (): Promise<HomeSettings> => {
  const settings = await prisma.companySettings.findUnique({
    where: { id: 'default' },
    select: {
      autoHideOutOfStock: true,
      maxFeaturedProducts: true,
      lowStockThreshold: true,
      showCategories: true,
      maxCategoriesDisplay: true,
      homeSectionsConfig: true,
      homeBannerEnabled: true,
      homeBannerText: true,
      homeBannerLink: true,
      homeRotateFeatured: true,
      homeCategoryShelves: true,
      homeVideoPosition: true,
    },
  });
  return {
    autoHideOutOfStock: settings?.autoHideOutOfStock ?? false,
    maxFeaturedProducts: settings?.maxFeaturedProducts ?? 8,
    lowStockThreshold: settings?.lowStockThreshold ?? 10,
    showCategories: settings?.showCategories ?? true,
    maxCategoriesDisplay: settings?.maxCategoriesDisplay ?? 6,
    homeSectionsConfig: leerConfigSeccionesPortada(settings?.homeSectionsConfig),
    homeBannerEnabled: settings?.homeBannerEnabled ?? false,
    homeBannerText: settings?.homeBannerText?.trim() || null,
    homeBannerLink: settings?.homeBannerLink?.trim() || null,
    homeRotateFeatured: settings?.homeRotateFeatured ?? true,
    homeCategoryShelves: Math.min(6, Math.max(0, settings?.homeCategoryShelves ?? 3)),
    homeVideoPosition: normalizarPosicionVideo(settings?.homeVideoPosition),
  };
});

/** Publicados y, si autoHideOutOfStock está activo, con stock (salvo digitales). */
export async function visibleProducts(extra?: Prisma.ProductWhereInput): Promise<Prisma.ProductWhereInput> {
  const { autoHideOutOfStock } = await getHomeSettings();
  const conditions: Prisma.ProductWhereInput[] = [{ status: 'PUBLISHED' }];
  if (autoHideOutOfStock) {
    conditions.push({ OR: [{ productType: 'DIGITAL' }, { stock: { gt: 0 } }] });
  }
  if (extra) conditions.push(extra);
  return { AND: conditions };
}

export interface HomeCategory {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  color: string | null;
  image: string | null;
  productCount: number;
  sortOrder?: number;
  /** C-200: es un departamento aparte (Ferretería): los chips del inicio lo muestran con su ícono */
  esDepartamento?: boolean;
}

/** C-200: un departamento aparte (Ferretería), con sus subcategorías. */
export interface Departamento extends HomeCategory {
  /** Lo que escribió el equipo en Categorías: va como aviso arriba de su vitrina y de su página */
  description: string | null;
  /** Sus subcategorías con productos visibles, según orden manual o de más a menos */
  hijos: HomeCategory[];
  /** Su id y los de todas sus subcategorías (para filtrar sus productos) */
  ids: string[];
}

/**
 * C-200: los departamentos aparte (categorías marcadas `isDepartment`), con cuántos productos visibles tienen entre
 * ellos y sus subcategorías. Uno sin productos visibles no sale: ni en la franja ni en el inicio.
 */
export const getDepartamentos = cache(async (): Promise<Departamento[]> => {
  const filas = await prisma.category.findMany({
    where: { isDepartment: true },
    select: {
      id: true, name: true, slug: true, icon: true, description: true, sortOrder: true,
      children: { select: { id: true, name: true, slug: true, icon: true, sortOrder: true } },
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  if (filas.length === 0) return [];
  const todos = filas.flatMap((d) => [d.id, ...d.children.map((c) => c.id)]);
  const cuentas = await prisma.product.groupBy({
    by: ['categoryId'],
    where: await visibleProducts({ categoryId: { in: todos } }),
    _count: { categoryId: true },
  });
  const cuenta = new Map(cuentas.map((c) => [c.categoryId, c._count.categoryId]));
  const resultado = filas
    .map(({ children, ...d }) => {
      const hijos = ordenarCategoriasLista(
        children
          .map((c) => ({ ...c, color: null, image: null, productCount: cuenta.get(c.id) ?? 0 }))
          .filter((c) => c.productCount > 0),
      );
      const productCount = (cuenta.get(d.id) ?? 0) + hijos.reduce((suma, h) => suma + h.productCount, 0);
      return { ...d, color: null, image: null, productCount, hijos, ids: [d.id, ...children.map((c) => c.id)] };
    })
    .filter((d) => d.productCount > 0);
  return ordenarCategoriasLista(resultado);
});

/**
 * C-225: lo que vende la tienda, en palabras, armado con lo que tiene publicado: tecnología (lo físico fuera de los
 * departamentos aparte), cada departamento con productos (C-200, "ferretería") y las gift cards (lo digital). Los textos
 * para buscadores lo usan cuando el panel no tiene uno propio: así crecen con la tienda (el equipo, 14/11: "ya estamos
 * creciendo, eso debe cambiar desde ya").
 */
export const getRubros = cache(async (): Promise<string[]> => {
  const departamentos = await getDepartamentos();
  const fuera = departamentos.flatMap((d) => d.ids);
  const [tecnologia, digitales] = await Promise.all([
    prisma.product.count({ where: await visibleProducts(fuera.length > 0 ? { productType: 'PHYSICAL', categoryId: { notIn: fuera } } : { productType: 'PHYSICAL' }) }),
    prisma.product.count({ where: await visibleProducts({ productType: 'DIGITAL' }) }),
  ]);
  return [
    ...(tecnologia > 0 ? ['tecnología'] : []),
    ...departamentos.map((d) => d.name.toLocaleLowerCase('es')),
    ...(digitales > 0 ? ['gift cards'] : []),
  ];
});

/** "tecnología, ferretería y gift cards"; sin nada publicado, "tecnología" */
export function rubrosEnPalabras(rubros: string[]): string {
  const lista = rubros.length > 0 ? rubros : ['tecnología'];
  return lista.length === 1 ? lista[0] : `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}`;
}

/**
 * Lo visible del inicio de tecnología: lo publicado, fuera de los departamentos aparte (C-200). Sin esto, los productos
 * de la ferretería llenarían "Recién llegados" el día que se publiquen y sus categorías pasarían a ser los estantes.
 */
async function visiblesDelInicio(extra?: Prisma.ProductWhereInput): Promise<Prisma.ProductWhereInput> {
  const fuera = (await getDepartamentos()).flatMap((d) => d.ids);
  const condiciones: Prisma.ProductWhereInput[] = [];
  if (extra) condiciones.push(extra);
  if (fuera.length > 0) condiciones.push({ categoryId: { notIn: fuera } });
  return visibleProducts(condiciones.length === 0 ? undefined : condiciones.length === 1 ? condiciones[0] : { AND: condiciones });
}

/** C-200: la vitrina de un departamento en el inicio: destacados primero, después lo más nuevo. */
export const getVitrinaDepartamento = cache(async (departamentoId: string, max = 12): Promise<PublicProduct[]> => {
  const departamento = (await getDepartamentos()).find((d) => d.id === departamentoId);
  if (!departamento) return [];
  const rows = await prisma.product.findMany({
    where: await visibleProducts({ categoryId: { in: departamento.ids } }),
    include: publicProductInclude,
    orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
    take: clampLimit(max),
  });
  return conOfertas(rows.map(toPublicProduct));
});

/**
 * Destacados: lo que tiene la estrella, de toda la tienda (C-210, Andrés 13/11: también la ferretería; antes solo
 * tecnología, C-200), lo último publicado primero. Sin `max`, usa maxFeaturedProducts del admin.
 */
export const getFeatured = cache(async (max?: number): Promise<PublicProduct[]> => {
  const limit = clampLimit(max ?? (await getHomeSettings()).maxFeaturedProducts);
  const rows = await prisma.product.findMany({
    where: await visibleProducts({ isFeatured: true }),
    include: publicProductInclude,
    orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    take: limit,
  });
  return conOfertas(rows.map(toPublicProduct));
});

/** Ofertas: precio anterior mayor al precio o una oferta de la tienda vigente (C-102), ordenadas por % de ahorro. */
export const getDeals = cache(async (max = 12): Promise<PublicProduct[]> => {
  const rows = await prisma.product.findMany({
    where: await visiblesDelInicio(await filtroEnOferta()),
    include: publicProductInclude,
    orderBy: { updatedAt: 'desc' },
    take: 200,
  });
  const savingsPercent = (p: PublicProduct) =>
    p.compareAtPriceUSD ? (p.compareAtPriceUSD - p.priceUSD) / p.compareAtPriceUSD : 0;

  return (await conOfertas(rows.map(toPublicProduct)))
    .sort((a, b) => savingsPercent(b) - savingsPercent(a))
    .slice(0, clampLimit(max));
});

/** Lo más vendido: unidades en órdenes no canceladas ni reembolsadas de los últimos `days` días. */
export const getBestSellers = cache(async (days = 90, max = 12): Promise<PublicProduct[]> => {
  const limit = clampLimit(max);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const sales = await prisma.orderItem.groupBy({
    by: ['productId'],
    where: { order: { createdAt: { gte: since }, status: { notIn: ['CANCELLED', 'REFUNDED'] } } },
    _sum: { quantity: true },
    orderBy: { _sum: { quantity: 'desc' } },
    // Margen por si algunos ya no están visibles (borrador, agotado con autoHide)
    take: limit * 3,
  });
  if (sales.length === 0) return [];

  const rows = await prisma.product.findMany({
    where: await visiblesDelInicio({ id: { in: sales.map((s) => s.productId) } }),
    include: publicProductInclude,
  });
  const byId = new Map(rows.map((row) => [row.id, row]));

  return conOfertas(sales
    .map((s) => byId.get(s.productId))
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .slice(0, limit)
    .map(toPublicProduct));
});

/**
 * G-75: "Recién llegados" es lo último publicado de toda la tienda, ferretería incluida.
 * Trae hasta 120 registros ordenados por fecha de publicación para garantizar las 12 tarjetas del estante.
 */
const MAX_RECIEN_LLEGADOS = 120;
export const getRecienLlegados = cache(async (max = 120): Promise<PublicProduct[]> => {
  const take = Math.min(MAX_RECIEN_LLEGADOS, Math.max(1, Math.floor(max) || 1));
  const rows = await prisma.product.findMany({
    where: await visibleProducts(),
    include: publicProductInclude,
    orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    take,
  });
  return conOfertas(rows.map(toPublicProduct));
});

/**
 * C-207: las gift cards y recargas de las plataformas (los productos digitales), para su única sección del inicio: cada
 * plataforma con su monto. Antes salían en su franja (como enlaces a búsquedas, algunas sin nada), en "Recién llegados"
 * y en su estante.
 */
export const getCodigosDigitales = cache(async (max = 12): Promise<PublicProduct[]> => {
  const rows = await prisma.product.findMany({
    where: await visibleProducts({ productType: 'DIGITAL' }),
    include: publicProductInclude,
    orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
    take: clampLimit(max),
  });
  return conOfertas(rows.map(toPublicProduct));
});

/**
 * Categorías raíz de Tecnología (sumando los productos de sus subcategorías directas), ordenadas por `sortOrder`
 * y cantidad de productos visibles. Excluye los departamentos aparte (`visiblesDelInicio`).
 */
async function categoriesByProductCount(max: number): Promise<HomeCategory[]> {
  const [counts, arbol] = await Promise.all([
    prisma.product.groupBy({
      by: ['categoryId'],
      where: await visiblesDelInicio(),
      _count: { categoryId: true },
    }),
    getCategoriasArbol(),
  ]);
  if (counts.length === 0) return [];

  const byId = new Map(arbol.map((c) => [c.id, c]));
  const porRaiz = new Map<string, number>();
  for (const c of counts) {
    const cat = byId.get(c.categoryId);
    if (!cat) continue;
    const raizId = cat.parentId ?? cat.id;
    const raiz = byId.get(raizId);
    if (!raiz || raiz.isDepartment) continue;
    porRaiz.set(raizId, (porRaiz.get(raizId) ?? 0) + c._count.categoryId);
  }

  const lista: HomeCategory[] = [];
  for (const [id, productCount] of porRaiz.entries()) {
    const cat = byId.get(id);
    if (!cat || productCount <= 0) continue;
    lista.push({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      icon: cat.icon,
      color: null,
      image: null,
      sortOrder: cat.sortOrder,
      productCount,
    });
  }
  return ordenarCategoriasLista(lista).slice(0, clampLimit(max));
}

/**
 * Rail de categorías con íconos (el home decide si mostrarlo con showCategories). C-200: cada departamento aparte entra
 * primero como una sola entrada, con todos sus productos ("Ferretería" y no sus 9 categorías).
 */
export const getCategoriesRail = cache(async (max?: number): Promise<HomeCategory[]> => {
  const limite = max ?? (await getHomeSettings()).maxCategoriesDisplay;
  const departamentos = (await getDepartamentos()).map(({ id, name, slug, icon, productCount, sortOrder }) => ({
    id, name, slug, icon, color: null, image: null, productCount, sortOrder, esDepartamento: true,
  }));
  return [...departamentos, ...(await categoriesByProductCount(limite))].slice(0, clampLimit(limite));
});

/** C-200: las categorías que no son de un departamento aparte (la franja las muestra aparte de los departamentos). */
export const getCategoriasSueltas = cache(async (max: number): Promise<HomeCategory[]> => categoriesByProductCount(max));

/** C-207: una casilla de "Compra por categoría", con la foto de uno de sus productos (destacado o, si no, el más nuevo). */
export interface CasillaCategoria extends HomeCategory {
  foto: string | null;
}

/** C-207: la casilla "Más categorías": las que tienen pocos productos y las que no caben, con la foto de hasta 4 de ellas. */
export interface MasCategorias {
  nombres: string[];
  fotos: string[];
}

/**
 * C-207 / G-79: resuelve en una sola consulta la foto destacada/reciente de cada categoría o grupo (departamento + hijos).
 */
async function fotosParaGrupos(grupos: string[][]): Promise<(string | null)[]> {
  const todosIds = [...new Set(grupos.flat())];
  if (todosIds.length === 0) return grupos.map(() => null);
  const filas = await prisma.product.findMany({
    where: await visibleProducts({ categoryId: { in: todosIds }, mainImage: { not: null } }),
    orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
    select: { categoryId: true, mainImage: true },
    distinct: ['categoryId'],
  });
  const porCat = new Map<string, string>();
  for (const f of filas) {
    if (f.mainImage && !porCat.has(f.categoryId)) porCat.set(f.categoryId, f.mainImage);
  }
  return grupos.map((ids) => {
    for (const id of ids) {
      const foto = porCat.get(id);
      if (foto) return foto;
    }
    return null;
  });
}

/**
 * C-207: "Compra por categoría" (computadora). Cada casilla lleva la foto de un producto real y no un ícono suelto; las
 * categorías con pocos productos van juntas en "Más categorías", para que ninguna diga "1 producto" (lib/inicio/reparto.ts).
 * Los departamentos aparte (Ferretería) van primero, como en la franja (C-200).
 */
export const getCompraPorCategoria = cache(async (max?: number): Promise<{ casillas: CasillaCategoria[]; mas: MasCategorias | null }> => {
  const limite = clampLimit(max ?? (await getHomeSettings()).maxCategoriesDisplay);
  const [departamentos, arbol] = await Promise.all([getDepartamentos(), getCategoriasArbol()]);
  const lista: HomeCategory[] = [
    ...departamentos.map(({ id, name, slug, icon, productCount, sortOrder }) => ({
      id, name, slug, icon, color: null, image: null, productCount, sortOrder, esDepartamento: true,
    })),
    ...(await categoriesByProductCount(MAX_LIMIT)),
  ];
  const { solas, resto } = repartirCategorias(lista, limite);
  const hijosPorPadre = new Map<string, string[]>();
  for (const c of arbol) {
    if (c.parentId) hijosPorPadre.set(c.parentId, [...(hijosPorPadre.get(c.parentId) ?? []), c.id]);
  }
  const idsDe = (categoria: HomeCategory) =>
    departamentos.find((d) => d.id === categoria.id)?.ids ?? [categoria.id, ...(hijosPorPadre.get(categoria.id) ?? [])];

  const gruposSolas = solas.map(idsDe);
  const gruposResto = resto.slice(0, 4).map(idsDe);
  const fotosTodas = await fotosParaGrupos([...gruposSolas, ...gruposResto]);
  const fotos = fotosTodas.slice(0, solas.length);
  const fotosResto = fotosTodas.slice(solas.length);

  return {
    casillas: solas.map((categoria, i) => ({ ...categoria, foto: fotos[i] ?? null })),
    mas: resto.length > 0 ? { nombres: resto.map((categoria) => categoria.name), fotos: fotosResto.filter((foto): foto is string => Boolean(foto)) } : null,
  };
});

/** Las `n` categorías con más productos, cada una con sus productos (incluyendo subcategorías, destacados primero). */
export const getTopCategoriesWithProducts = cache(
  async (n = 3, perCategory = 10): Promise<Array<{ category: HomeCategory; products: PublicProduct[] }>> => {
    const categories = await categoriesByProductCount(n);

    return Promise.all(
      categories.map(async (category) => {
        const ids = await expandirCategoryIds([category.id]);
        const rows = await prisma.product.findMany({
          where: await visibleProducts({ categoryId: { in: ids } }),
          include: publicProductInclude,
          orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
          take: clampLimit(perCategory),
        });
        return { category, products: await conOfertas(rows.map(toPublicProduct)) };
      })
    );
  }
);

/** Tipos de método de pago que se muestran en el home ("OTHER" no dice nada al cliente). */
export type PaymentMethodKind = Exclude<PaymentMethodType, 'OTHER'>;

/**
 * Tipos de los métodos de pago activos, sin repetir y en el orden del admin.
 * Solo se lee `type`: los datos bancarios no salen de aquí.
 */
export const getActivePaymentMethodKinds = cache(async (): Promise<PaymentMethodKind[]> => {
  const rows = await prisma.companyPaymentMethod.findMany({
    where: { isActive: true, type: { not: 'OTHER' } },
    select: { type: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
  return [...new Set(rows.map((row) => row.type as PaymentMethodKind))];
});

export interface EdicionLanzamiento {
  plataforma: string;
  producto: PublicProduct;
}

export interface TemaLanzamientoHome {
  paleta: PaletaLanzamiento;
  eyebrow: string;
  titulo: string;
  subtitulo: string;
  logo: string | null;
  trailerYoutubeId: string | null;
  tituloFila: string;
  principal: PublicProduct | null;
  ediciones: EdicionLanzamiento[];
  productosFila: PublicProduct[];
}

/** G-72: bloque de lanzamiento del inicio cuando está encendido y vigente en hora de Venezuela. */
export const getTemaLanzamiento = cache(async (): Promise<TemaLanzamientoHome | null> => {
  const row = await prisma.companySettings.findUnique({
    where: { id: 'default' },
    select: {
      launchThemeEnabled: true,
      launchThemeFrom: true,
      launchThemeUntil: true,
      launchThemePalette: true,
      launchThemeEyebrow: true,
      launchThemeTitle: true,
      launchThemeSubtitle: true,
      launchThemeLogo: true,
      launchThemeTrailerUrl: true,
      launchThemeShelfTitle: true,
      launchThemeProductId: true,
      launchThemeProductIds: true,
    },
  });
  if (!row || !lanzamientoActivo(row)) return null;

  const ids = [...new Set([row.launchThemeProductId, ...(row.launchThemeProductIds ?? [])].filter((id): id is string => Boolean(id)))];
  let porId = new Map<string, PublicProduct>();
  if (ids.length > 0) {
    const rows = await prisma.product.findMany({
      where: await visibleProducts({ id: { in: ids } }),
      include: publicProductInclude,
    });
    const list = await conOfertas(rows.map(toPublicProduct));
    porId = new Map(list.map((p) => [p.id, p]));
  }

  const fila = (row.launchThemeProductIds ?? []).map((id) => porId.get(id)).filter((p): p is PublicProduct => Boolean(p));
  const principal = (row.launchThemeProductId ? porId.get(row.launchThemeProductId) : null) ?? fila[0] ?? null;
  const productosFila = fila.length > 0 ? fila.slice(0, 4) : principal ? [principal] : [];

  const ediciones: EdicionLanzamiento[] = [];
  if (principal) {
    const basePrincipal = nombreBaseJuego(principal.name);
    const platPrincipal = etiquetaPlataforma(principal.name) ?? (principal.productType === 'DIGITAL' ? 'Digital' : 'Estándar');
    ediciones.push({ plataforma: platPrincipal, producto: principal });
    for (const candidato of productosFila) {
      if (candidato.id === principal.id) continue;
      const plat = etiquetaPlataforma(candidato.name);
      if (!plat || ediciones.some((e) => e.plataforma === plat)) continue;
      if (basePrincipal && nombreBaseJuego(candidato.name) === basePrincipal) {
        ediciones.push({ plataforma: plat, producto: candidato });
      }
    }
  }

  const titulo = row.launchThemeTitle?.trim() || principal?.name || '';
  const trailerYoutubeId = extraerYoutubeId(row.launchThemeTrailerUrl);
  if (!principal && !titulo && !row.launchThemeLogo && !trailerYoutubeId) return null;

  return {
    paleta: paletaLanzamiento(row.launchThemePalette),
    eyebrow: row.launchThemeEyebrow?.trim() || 'NUEVO LANZAMIENTO',
    titulo,
    subtitulo: row.launchThemeSubtitle?.trim() || '',
    logo: row.launchThemeLogo?.trim() || null,
    trailerYoutubeId,
    tituloFila: row.launchThemeShelfTitle?.trim() || 'Relacionados con este lanzamiento',
    principal,
    ediciones,
    productosFila,
  };
});
