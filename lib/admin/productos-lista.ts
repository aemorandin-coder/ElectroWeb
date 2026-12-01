// G-78 / C-196: la lista de Admin → Productos por páginas.
// - Consolida los contadores en 1 sola consulta SQL `COUNT(*) FILTER (WHERE ...)`.
// - Pagina en SQL directamente (sin inyectar miles de IDs en `WHERE id IN (...)`).
// - Expone `updatedAt`, `brandName` y `reservedStock` (consulta única `groupBy` por página).
// - Corrige `sin-stock` para coincidir con el Dashboard (`PUBLISHED` + `PHYSICAL` + `stock <= 0`).

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { normalizar } from '@/lib/cotizaciones/busqueda';
import { parseProductImages } from '@/lib/product-utils';
import { reservasVigentesPorProductos } from '@/lib/inventario/stock';

export const FILTROS_LISTA = [
  'todos',
  'publicados',
  'borradores',
  'sin-stock',
  'stock-bajo',
  'sin-ganancia',
  'destacados',
  'archivados',
  'sin-foto',
  'sin-marca',
  'sin-medidas',
] as const;
export type FiltroLista = (typeof FILTROS_LISTA)[number];

export const ORDENES_LISTA = ['recientes', 'nombre', 'precio-asc', 'precio-desc', 'stock', 'actualizados'] as const;
export type OrdenLista = (typeof ORDENES_LISTA)[number];

export const POR_PAGINA = 50;
export const POR_PAGINA_MAX = 100;
export const IDS_MAX = 5_000;
export const EXPORTAR_MAX = 20_000;

export const ACENTOS = 'áàâäãåéèêëíìîïóòôöõúùûüñçÁÀÂÄÃÅÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÑÇ';
export const SIN_ACENTOS = 'aaaaaaeeeeiiiiooooouuuuncAAAAAAEEEEIIIIOOOOOUUUUNC';

export function patronesDeBusqueda(q: string): string[] {
  return normalizar(q)
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((t) => `%${t.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
}

export interface ParamsLista {
  q: string;
  filtro: FiltroLista;
  categoria: string;
  proveedor: string;
  orden: OrdenLista;
  pagina: number;
  porPagina: number;
}

const texto = (v: string | null, max = 120) => (v ?? '').trim().slice(0, max);

export function leerParamsLista(sp: URLSearchParams): ParamsLista {
  const filtro = (FILTROS_LISTA as readonly string[]).includes(sp.get('filtro') ?? '') ? (sp.get('filtro') as FiltroLista) : 'todos';
  const orden = (ORDENES_LISTA as readonly string[]).includes(sp.get('orden') ?? '') ? (sp.get('orden') as OrdenLista) : 'recientes';
  const pagina = Math.max(1, Math.min(10_000, Number.parseInt(sp.get('pagina') ?? '1', 10) || 1));
  const porPagina = Math.max(1, Math.min(POR_PAGINA_MAX, Number.parseInt(sp.get('porPagina') ?? String(POR_PAGINA), 10) || POR_PAGINA));
  return { q: texto(sp.get('q')), filtro, categoria: texto(sp.get('categoria'), 40), proveedor: texto(sp.get('proveedor'), 40), orden, pagina, porPagina };
}

function sqlFaceta(p: ParamsLista): Prisma.Sql {
  const partes: Prisma.Sql[] = [Prisma.sql`p."deletedAt" IS NULL`];
  if (p.categoria) {
    partes.push(
      Prisma.sql`(p."categoryId" = ${p.categoria} OR p."categoryId" IN (SELECT id FROM "categories" WHERE "parentId" = ${p.categoria}))`,
    );
  }
  if (p.proveedor === 'ninguno') partes.push(Prisma.sql`p."supplierId" IS NULL`);
  else if (p.proveedor) partes.push(Prisma.sql`p."supplierId" = ${p.proveedor}`);
  const patrones = p.q ? patronesDeBusqueda(p.q) : [];
  if (patrones.length > 0) {
    partes.push(
      Prisma.sql`lower(translate(concat_ws(' ', p.name, p.sku, p.barcode, p."supplierSku", b.name), ${ACENTOS}, ${SIN_ACENTOS})) LIKE ALL (${patrones}::text[])`,
    );
  }
  return Prisma.join(partes, ' AND ');
}

function sqlCondicionFiltro(filtro: FiltroLista, stockBajo: number, ivaPercent: number): Prisma.Sql {
  switch (filtro) {
    case 'todos':
      return Prisma.sql`p.status <> 'ARCHIVED'`;
    case 'publicados':
      return Prisma.sql`p.status = 'PUBLISHED'`;
    case 'borradores':
      return Prisma.sql`p.status = 'DRAFT'`;
    case 'archivados':
      return Prisma.sql`p.status = 'ARCHIVED'`;
    case 'sin-stock':
      return Prisma.sql`p.status = 'PUBLISHED' AND p."productType" = 'PHYSICAL' AND p.stock <= 0`;
    case 'stock-bajo':
      return Prisma.sql`p.status = 'PUBLISHED' AND p."productType" = 'PHYSICAL' AND p.stock > 0 AND p.stock <= ${stockBajo}`;
    case 'sin-ganancia': {
      const div = ivaPercent > 0 ? 1 + ivaPercent / 100 : 1;
      return Prisma.sql`p.status = 'PUBLISHED' AND p."productType" = 'PHYSICAL' AND p."costPerItem" IS NOT NULL AND p."costPerItem" > 0 AND (p."priceUSD" / ${div}) <= p."costPerItem"`;
    }
    case 'destacados':
      return Prisma.sql`p.status = 'PUBLISHED' AND p."isFeatured" = true`;
    case 'sin-foto':
      return Prisma.sql`p.status = 'PUBLISHED' AND p."mainImage" IS NULL AND p.images IN ('', '[]')`;
    case 'sin-marca':
      return Prisma.sql`p.status = 'PUBLISHED' AND p."productType" = 'PHYSICAL' AND p."brandId" IS NULL`;
    case 'sin-medidas':
      return Prisma.sql`p.status = 'PUBLISHED' AND p."productType" = 'PHYSICAL' AND (p."weightKg" IS NULL OR p."weightKg" <= 0 OR p.dimensions IS NULL OR p.dimensions = '')`;
  }
}

function sqlOrden(orden: OrdenLista): Prisma.Sql {
  switch (orden) {
    case 'nombre':
      return Prisma.sql`p.name ASC, p.id ASC`;
    case 'precio-asc':
      return Prisma.sql`p."priceUSD" ASC, p.id ASC`;
    case 'precio-desc':
      return Prisma.sql`p."priceUSD" DESC, p.id ASC`;
    case 'stock':
      return Prisma.sql`p.stock ASC, p.name ASC, p.id ASC`;
    case 'actualizados':
      return Prisma.sql`p."updatedAt" DESC, p.id ASC`;
    case 'recientes':
    default:
      return Prisma.sql`p."createdAt" DESC, p.id ASC`;
  }
}

const SELECT_FILA = {
  id: true, name: true, sku: true, slug: true, priceUSD: true, compareAtPriceUSD: true, costPerItem: true, stock: true,
  status: true, productType: true, isFeatured: true, images: true, mainImage: true, description: true, specs: true,
  condition: true, conditionGrade: true, packaging: true, includedItems: true,
  brandId: true, weightKg: true, dimensions: true, barcode: true, updatedAt: true,
  supplierId: true, supplierSku: true, supplierSyncedAt: true,
  category: { select: { id: true, name: true } },
  brand: { select: { name: true } },
  supplier: { select: { id: true, name: true } },
  _count: { select: { digitalVariants: { where: { isActive: true } } } },
} satisfies Prisma.ProductSelect;

type FilaDb = Prisma.ProductGetPayload<{ select: typeof SELECT_FILA }>;

function tieneMontos(p: FilaDb): boolean {
  if (p.productType !== 'DIGITAL') return false;
  if (p._count.digitalVariants > 0) return true;
  try {
    const specs = p.specs ? JSON.parse(p.specs) : null;
    return Array.isArray(specs?.digitalPricing) && specs.digitalPricing.length > 0;
  } catch {
    return false;
  }
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function filaParaPanel(p: FilaDb, verCosto: boolean, reservedStock = 0) {
  return {
    id: p.id, name: p.name, sku: p.sku, slug: p.slug,
    priceUSD: Number(p.priceUSD), compareAtPriceUSD: num(p.compareAtPriceUSD),
    costPerItem: verCosto ? num(p.costPerItem) : null,
    stock: p.stock,
    reservedStock: p.productType === 'DIGITAL' ? 0 : reservedStock,
    status: p.status, productType: p.productType, isFeatured: p.isFeatured,
    images: parseProductImages(p.images).slice(0, 8), mainImage: p.mainImage,
    description: (p.description ?? '').slice(0, 600),
    category: p.category ? { id: p.category.id, name: p.category.name } : null,
    hasVariants: tieneMontos(p),
    brandId: p.brandId,
    brandName: p.brand?.name ?? null,
    weightKg: num(p.weightKg), dimensions: p.dimensions || null, barcode: p.barcode || null,
    condition: p.condition,
    conditionGrade: p.conditionGrade,
    packaging: p.packaging,
    includedItems: p.includedItems,
    updatedAt: p.updatedAt.toISOString(),
    supplier: verCosto && p.supplier ? { id: p.supplier.id, name: p.supplier.name } : null,
    supplierSku: verCosto ? p.supplierSku : null,
    supplierSyncedAt: verCosto ? p.supplierSyncedAt?.toISOString() ?? null : null,
  };
}
export type FilaPanel = ReturnType<typeof filaParaPanel>;

async function leerAjustesLista(): Promise<{ stockBajo: number; ivaPercent: number }> {
  const s = await prisma.companySettings.findUnique({
    where: { id: 'default' },
    select: { lowStockThreshold: true, taxEnabled: true, taxPercent: true },
  });
  return {
    stockBajo: Number.isFinite(Number(s?.lowStockThreshold)) ? Number(s?.lowStockThreshold) : 5,
    ivaPercent: s?.taxEnabled ? Number(s.taxPercent ?? 0) : 0,
  };
}

export async function listarProductosAdmin(p: ParamsLista, verCosto: boolean) {
  const { stockBajo, ivaPercent } = await leerAjustesLista();
  const facetaSql = sqlFaceta(p);
  const divIva = ivaPercent > 0 ? 1 + ivaPercent / 100 : 1;

  interface FilaConteo {
    todos: bigint;
    publicados: bigint;
    borradores: bigint;
    sin_stock: bigint;
    stock_bajo: bigint;
    sin_ganancia: bigint;
    destacados: bigint;
    archivados: bigint;
    sin_foto: bigint;
    sin_marca: bigint;
    sin_medidas: bigint;
    res_catalogo: bigint;
    res_activos: bigint;
    res_destacados: bigint;
    papelera: bigint;
    eliminados: bigint;
  }

  // 1 única pasada SQL para los 11 filtros, el resumen global y la papelera
  const [conteosRow] = await prisma.$queryRaw<FilaConteo[]>`
    SELECT
      COUNT(*) FILTER (WHERE (${facetaSql}) AND p.status <> 'ARCHIVED') AS todos,
      COUNT(*) FILTER (WHERE (${facetaSql}) AND p.status = 'PUBLISHED') AS publicados,
      COUNT(*) FILTER (WHERE (${facetaSql}) AND p.status = 'DRAFT') AS borradores,
      COUNT(*) FILTER (WHERE (${facetaSql}) AND p.status = 'PUBLISHED' AND p."productType" = 'PHYSICAL' AND p.stock <= 0) AS sin_stock,
      COUNT(*) FILTER (WHERE (${facetaSql}) AND p.status = 'PUBLISHED' AND p."productType" = 'PHYSICAL' AND p.stock > 0 AND p.stock <= ${stockBajo}) AS stock_bajo,
      COUNT(*) FILTER (WHERE (${facetaSql}) AND p.status = 'PUBLISHED' AND p."productType" = 'PHYSICAL' AND p."costPerItem" IS NOT NULL AND p."costPerItem" > 0 AND (p."priceUSD" / ${divIva}) <= p."costPerItem") AS sin_ganancia,
      COUNT(*) FILTER (WHERE (${facetaSql}) AND p.status = 'PUBLISHED' AND p."isFeatured" = true) AS destacados,
      COUNT(*) FILTER (WHERE (${facetaSql}) AND p.status = 'ARCHIVED') AS archivados,
      COUNT(*) FILTER (WHERE (${facetaSql}) AND p.status = 'PUBLISHED' AND p."mainImage" IS NULL AND p.images IN ('', '[]')) AS sin_foto,
      COUNT(*) FILTER (WHERE (${facetaSql}) AND p.status = 'PUBLISHED' AND p."productType" = 'PHYSICAL' AND p."brandId" IS NULL) AS sin_marca,
      COUNT(*) FILTER (WHERE (${facetaSql}) AND p.status = 'PUBLISHED' AND p."productType" = 'PHYSICAL' AND (p."weightKg" IS NULL OR p."weightKg" <= 0 OR p.dimensions IS NULL OR p.dimensions = '')) AS sin_medidas,
      COUNT(*) FILTER (WHERE p."deletedAt" IS NULL AND p.status <> 'ARCHIVED') AS res_catalogo,
      COUNT(*) FILTER (WHERE p."deletedAt" IS NULL AND p.status = 'PUBLISHED') AS res_activos,
      COUNT(*) FILTER (WHERE p."deletedAt" IS NULL AND p.status = 'PUBLISHED' AND p."isFeatured" = true) AS res_destacados,
      COUNT(*) FILTER (WHERE p."deletedAt" IS NOT NULL AND p."eliminadoAt" IS NULL) AS papelera,
      COUNT(*) FILTER (WHERE p."eliminadoAt" IS NOT NULL) AS eliminados
    FROM products p
    LEFT JOIN brands b ON b.id = p."brandId"
  `;

  const n = (v: bigint | undefined) => Number(v ?? 0);
  const conteos: Record<FiltroLista, number> = {
    todos: n(conteosRow?.todos),
    publicados: n(conteosRow?.publicados),
    borradores: n(conteosRow?.borradores),
    'sin-stock': n(conteosRow?.sin_stock),
    'stock-bajo': n(conteosRow?.stock_bajo),
    'sin-ganancia': verCosto ? n(conteosRow?.sin_ganancia) : 0,
    destacados: n(conteosRow?.destacados),
    archivados: n(conteosRow?.archivados),
    'sin-foto': n(conteosRow?.sin_foto),
    'sin-marca': n(conteosRow?.sin_marca),
    'sin-medidas': n(conteosRow?.sin_medidas),
  };

  const total = conteos[p.filtro];
  const paginas = Math.max(1, Math.ceil(total / p.porPagina));
  const pagina = Math.min(p.pagina, paginas);
  const offset = (pagina - 1) * p.porPagina;

  const pageIds = total > 0
    ? (await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT p.id
        FROM products p
        LEFT JOIN brands b ON b.id = p."brandId"
        WHERE (${facetaSql}) AND (${sqlCondicionFiltro(p.filtro, stockBajo, ivaPercent)})
        ORDER BY ${sqlOrden(p.orden)}
        LIMIT ${p.porPagina}
        OFFSET ${offset}
      `).map((r) => r.id)
    : [];

  const [filasRaw, reservas] = pageIds.length > 0
    ? await Promise.all([
        prisma.product.findMany({ where: { id: { in: pageIds } }, select: SELECT_FILA }),
        reservasVigentesPorProductos(pageIds),
      ])
    : [[], new Map<string, number>()];

  const porId = new Map(filasRaw.map((f) => [f.id, f]));
  const filas = pageIds.map((id) => porId.get(id)).filter((f): f is FilaDb => Boolean(f));

  return {
    productos: filas.map((f) => filaParaPanel(f, verCosto, reservas.get(f.id) ?? 0)),
    total,
    pagina,
    paginas,
    porPagina: p.porPagina,
    conteos,
    resumen: {
      catalogo: n(conteosRow?.res_catalogo),
      activos: n(conteosRow?.res_activos),
      destacados: n(conteosRow?.res_destacados),
      papelera: n(conteosRow?.papelera),
      eliminados: n(conteosRow?.eliminados),
    },
  };
}

export async function idsDeLista(p: ParamsLista): Promise<{ ids: string[]; digitales: string[]; recortado: boolean }> {
  const { stockBajo, ivaPercent } = await leerAjustesLista();
  const facetaSql = sqlFaceta(p);
  const filas = await prisma.$queryRaw<Array<{ id: string; productType: string }>>`
    SELECT p.id, p."productType"
    FROM products p
    LEFT JOIN brands b ON b.id = p."brandId"
    WHERE (${facetaSql}) AND (${sqlCondicionFiltro(p.filtro, stockBajo, ivaPercent)})
    ORDER BY ${sqlOrden(p.orden)}
    LIMIT ${IDS_MAX + 1}
  `;
  const recortado = filas.length > IDS_MAX;
  const lista = filas.slice(0, IDS_MAX);
  return {
    ids: lista.map((f) => f.id),
    digitales: lista.filter((f) => f.productType === 'DIGITAL').map((f) => f.id),
    recortado,
  };
}

const csv = (v: string | number | boolean | null | undefined) => {
  const textoVal = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v ?? '');
  return `"${textoVal.replace(/"/g, '""')}"`;
};

export async function csvDeLista(p: ParamsLista, verCosto: boolean): Promise<string> {
  const { stockBajo, ivaPercent } = await leerAjustesLista();
  const facetaSql = sqlFaceta(p);

  interface FilaCsv {
    name: string;
    sku: string;
    description: string;
    productType: string;
    priceUSD: Prisma.Decimal;
    costPerItem: Prisma.Decimal | null;
    stock: number;
    status: string;
    isFeatured: boolean;
    barcode: string | null;
    supplierSku: string | null;
    categoryName: string | null;
    brandName: string | null;
    supplierName: string | null;
  }

  const filas = await prisma.$queryRaw<FilaCsv[]>`
    SELECT
      p.name, p.sku, p.description, p."productType", p."priceUSD", p."costPerItem", p.stock, p.status,
      p."isFeatured", p.barcode, p."supplierSku",
      c.name AS "categoryName", b.name AS "brandName", s.name AS "supplierName"
    FROM products p
    LEFT JOIN categories c ON c.id = p."categoryId"
    LEFT JOIN brands b ON b.id = p."brandId"
    LEFT JOIN suppliers s ON s.id = p."supplierId"
    WHERE (${facetaSql}) AND (${sqlCondicionFiltro(p.filtro, stockBajo, ivaPercent)})
    ORDER BY ${sqlOrden(p.orden)}
    LIMIT ${EXPORTAR_MAX}
  `;

  const encabezado = [
    'nombre', 'sku', 'descripcion', 'categoria', 'marca', 'tipo', 'precioUSD',
    ...(verCosto ? ['costoUSD', 'proveedor', 'codigoProveedor'] : []),
    'stock', 'estado', 'destacado', 'codigoBarras',
  ];
  const lineas = filas.map((f) =>
    [
      f.name,
      f.sku,
      f.description,
      f.categoryName,
      f.brandName,
      f.productType === 'DIGITAL' ? 'digital' : 'fisico',
      Number(f.priceUSD).toFixed(2),
      ...(verCosto ? [f.costPerItem === null ? '' : Number(f.costPerItem).toFixed(2), f.supplierName, f.supplierSku] : []),
      f.stock,
      f.status,
      f.isFeatured ? 'si' : 'no',
      f.barcode,
    ]
      .map(csv)
      .join(','),
  );
  return '\uFEFF' + [encabezado.join(','), ...lineas].join('\n');
}
