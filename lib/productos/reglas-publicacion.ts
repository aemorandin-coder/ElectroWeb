// G-78: regla única de publicación (* -> PUBLISHED). Módulo puro compartido por el cliente y el servidor.
// Los productos ya publicados antes de esta regla (legacy sin fotos o medidas) pueden seguir guardando
// cambios puntuales de precio, stock o estado sin quedar bloqueados; la regla aplica al publicar por primera vez
// o al reactivar un borrador/archivado.

import { isSecondHand, needsGrade, type Condition } from '@/lib/product-condition';

export type SeccionProducto = 'general' | 'fotos' | 'envio' | 'condicion' | 'montos' | 'entrega';

export interface FaltantePublicacion {
  campo: string;
  etiqueta: string;
  seccion: SeccionProducto;
}

export interface DimensionesCaja {
  length: number;
  width: number;
  height: number;
}

export interface SnapshotPublicacion {
  name: string;
  sku: string;
  categoryId: string;
  productType: 'PHYSICAL' | 'DIGITAL';
  priceUSD: number;
  images: string[];
  weightKg: number | null;
  dimensions: DimensionesCaja | string | null;
  condition?: Condition | string | null;
  conditionGrade?: string | null;
  packaging?: string | null;
  includedItems?: string | null;
  digitalPlatform?: string | null;
  deliveryMethod?: string | null;
  accountFieldLabel?: string | null;
  activeVariantsWithPriceCount?: number;
}

export function parseDimensionesCaja(raw: DimensionesCaja | string | null | undefined): DimensionesCaja | null {
  if (!raw) return null;
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const d = obj as Record<string, unknown>;
  const length = Number(d.length);
  const width = Number(d.width);
  const height = Number(d.height);
  if (!Number.isFinite(length) || !Number.isFinite(width) || !Number.isFinite(height)) return null;
  if (length <= 0 || width <= 0 || height <= 0) return null;
  return { length, width, height };
}

export function validarParaPublicar(s: SnapshotPublicacion): { ok: boolean; faltantes: FaltantePublicacion[] } {
  const faltantes: FaltantePublicacion[] = [];

  if (!s.name.trim()) faltantes.push({ campo: 'name', etiqueta: 'Nombre del producto', seccion: 'general' });
  if (!s.sku.trim()) faltantes.push({ campo: 'sku', etiqueta: 'SKU', seccion: 'general' });
  if (!s.categoryId) faltantes.push({ campo: 'categoryId', etiqueta: 'Categoría', seccion: 'general' });

  if (s.productType === 'PHYSICAL') {
    const cond = (s.condition || 'NEW') as Condition;
    if (!(s.priceUSD > 0)) {
      faltantes.push({ campo: 'priceUSD', etiqueta: 'Precio de venta mayor a $0', seccion: 'general' });
    }
    if (isSecondHand(cond)) {
      if (s.images.length < 3) {
        faltantes.push({ campo: 'images', etiqueta: `Mínimo 3 fotos reales de la unidad (tiene ${s.images.length})`, seccion: 'fotos' });
      }
      if (needsGrade(cond) && !s.conditionGrade) {
        faltantes.push({ campo: 'conditionGrade', etiqueta: 'Estado estético (grado)', seccion: 'condicion' });
      }
      if (!s.packaging) {
        faltantes.push({ campo: 'packaging', etiqueta: 'Tipo de empaque', seccion: 'condicion' });
      }
      if (!s.includedItems?.trim()) {
        faltantes.push({ campo: 'includedItems', etiqueta: 'Qué incluye la unidad', seccion: 'condicion' });
      }
    } else if (s.images.length < 1) {
      faltantes.push({ campo: 'images', etiqueta: 'Al menos una imagen del producto', seccion: 'fotos' });
    }
    if (!(s.weightKg !== null && s.weightKg > 0)) {
      faltantes.push({ campo: 'weightKg', etiqueta: 'Peso con empaque (kg)', seccion: 'envio' });
    }
    if (!parseDimensionesCaja(s.dimensions)) {
      faltantes.push({ campo: 'dimensions', etiqueta: 'Medidas de la caja: largo, ancho y alto (cm)', seccion: 'envio' });
    }
  } else {
    if (!s.digitalPlatform) {
      faltantes.push({ campo: 'digitalPlatform', etiqueta: 'Plataforma digital', seccion: 'general' });
    }
    if (s.images.length < 1) {
      faltantes.push({ campo: 'images', etiqueta: 'Al menos una imagen', seccion: 'fotos' });
    }
    if ((s.activeVariantsWithPriceCount ?? 0) < 1) {
      faltantes.push({ campo: 'digitalVariants', etiqueta: 'Al menos un monto activo con precio', seccion: 'montos' });
    }
    if (s.deliveryMethod === 'MANUAL' && !s.accountFieldLabel?.trim()) {
      faltantes.push({ campo: 'accountFieldLabel', etiqueta: 'Dato de cuenta para la recarga directa', seccion: 'entrega' });
    }
  }

  return { ok: faltantes.length === 0, faltantes };
}
