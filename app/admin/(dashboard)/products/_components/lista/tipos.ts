// Tipos y utilidades puras para Admin → Productos (G-78 / C-51)

export type EstadoProducto = 'PUBLISHED' | 'DRAFT' | 'ARCHIVED';

export interface ProductoLista {
  id: string;
  name: string;
  sku: string;
  slug: string;
  priceUSD: number;
  compareAtPriceUSD: number | null;
  stock: number;
  reservedStock: number;
  status: EstadoProducto;
  productType: 'PHYSICAL' | 'DIGITAL';
  isFeatured: boolean;
  images: string[];
  mainImage: string | null;
  description: string;
  category: { id: string; name: string } | null;
  hasVariants: boolean;
  brandId: string | null;
  brandName: string | null;
  weightKg: number | null;
  dimensions: string | null;
  barcode: string | null;
  condition?: string;
  conditionGrade?: string | null;
  packaging?: string | null;
  includedItems?: string | null;
  updatedAt: string;
  costPerItem: number | null;
  supplier: { id: string; name: string } | null;
  supplierSku: string | null;
  supplierSyncedAt: string | null;
}

export interface Categoria {
  id: string;
  name: string;
}

export type FiltroRevisar = 'sin-foto' | 'sin-marca' | 'sin-medidas';
export type FiltroEstado =
  | 'todos'
  | 'publicados'
  | 'borradores'
  | 'sin-stock'
  | 'stock-bajo'
  | 'sin-ganancia'
  | 'destacados'
  | 'archivados'
  | FiltroRevisar;

export type CampoMasivo = 'status' | 'pricePercent' | 'price' | 'stock' | 'category';

export type PresetLote = 'precios' | 'medidas' | 'marca';

export interface BorradorFilaLote {
  priceUSD?: string;
  costPerItem?: string;
  stockExacto?: string;
  weightKg?: string;
  length?: string;
  width?: string;
  height?: string;
  brandName?: string;
  categoryId?: string;
}

export interface ConflictoFilaLote {
  motivo: string;
  stockActual?: number;
  apartado?: number;
  updatedAt?: string;
}

export type OrdenLista = 'recientes' | 'nombre' | 'precio-asc' | 'precio-desc' | 'stock' | 'actualizados';
export const ORDENES: Array<{ value: OrdenLista; label: string }> = [
  { value: 'recientes', label: 'Más nuevos primero' },
  { value: 'actualizados', label: 'Cambiados hace poco' },
  { value: 'nombre', label: 'Nombre (A a Z)' },
  { value: 'precio-asc', label: 'Precio: menor a mayor' },
  { value: 'precio-desc', label: 'Precio: mayor a menor' },
  { value: 'stock', label: 'Menos existencia primero' },
];

export const ETIQUETA_ESTADO: Record<EstadoProducto, string> = {
  PUBLISHED: 'Activo',
  DRAFT: 'Borrador',
  ARCHIVED: 'Archivado',
};

export const REVISAR: Record<FiltroRevisar, { label: string; ayuda: string }> = {
  'sin-foto': { label: 'Sin foto', ayuda: 'Publicados sin ninguna foto' },
  'sin-marca': { label: 'Sin marca', ayuda: 'Físicos publicados sin marca: Google y el catálogo de Meta la piden' },
  'sin-medidas': { label: 'Sin peso o medidas', ayuda: 'Físicos publicados sin peso o sin medidas: el empaque y el envío se estiman' },
};

export const FILTROS_REVISAR = Object.keys(REVISAR) as FiltroRevisar[];

export function esFiltroRevisar(valor: string): valor is FiltroRevisar {
  return (FILTROS_REVISAR as string[]).includes(valor);
}
