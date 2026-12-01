'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import toast from 'react-hot-toast';
import { combinar, iguales, type ConflictoDeCampo } from '@/lib/edicion/combinar';
import { ETIQUETA_CAMPO_FORMULARIO } from '@/lib/edicion/producto';
import { useBorradorLocal } from '@/lib/edicion/useBorrador';
import { useEdicionEnVivo, type CambioAjeno } from '@/lib/edicion/useEdicionEnVivo';
import { valorEnTexto, type Eleccion } from '@/components/admin/edicion/DialogoConflicto';
import { formatUSD } from '@/lib/currency';
import { CONDITION_LABEL, GRADE_LABEL, PACKAGING_LABEL, isSecondHand, needsGrade, type Condition, type Grade, type Packaging } from '@/lib/product-condition';
import {
  parseDimensionesCaja,
  validarParaPublicar,
  type FaltantePublicacion,
  type SeccionProducto,
} from '@/lib/productos/reglas-publicacion';
import {
  DEFAULT_WIZARD_DATA,
  MEDIDA_MAXIMA_CM,
  PESO_MAXIMO_KG,
  PRODUCTO_BORRADOR_VERSION,
  SKU_VALIDO,
  leerNumero,
  validateDigitalStep2,
  validatePhysicalStep3,
  type Category,
  type WizardData,
} from '../wizard/types';
import { estadoDeProducto, productoAFormulario, type EstadoProducto, type ProductoApi } from '../wizard/producto-a-formulario';
import { vistaRecordada } from '../lista/vista';

interface BaseEdicion {
  form: WizardData;
  version: string | null;
  estado: EstadoProducto;
}

type Mezcla = WizardData & { __estado: EstadoProducto };

const ETIQUETAS: Record<string, string> = {
  ...ETIQUETA_CAMPO_FORMULARIO,
  __estado: 'Estado (publicado, borrador o archivado)',
};

const NOMBRE_ESTADO: Record<EstadoProducto, string> = {
  PUBLISHED: 'Publicado',
  DRAFT: 'Borrador',
  ARCHIVED: 'Archivado',
};

export type TabFicha =
  | 'general'
  | 'fotos'
  | 'envio'
  | 'condicion'
  | 'especificaciones'
  | 'seo'
  | 'historial'
  | 'montos'
  | 'entrega';

export interface CambioResumenItem {
  campo: string;
  etiqueta: string;
  antes: string;
  despues: string;
}

interface ConflictoPendiente {
  quien: string;
  conflictos: Array<ConflictoDeCampo<Mezcla>>;
  combinado: Mezcla;
  terminar: (mezcla: Mezcla) => Promise<void>;
}

/** Cuerpo completo del producto desde el formulario del editor/asistente (sin shippingCost ni isActive muertos). */
export function construirPayloadProducto(
  data: WizardData,
  publishStatus: EstadoProducto,
  opts?: { incluirStockDigital?: boolean },
): Record<string, unknown> {
  const tipo = data.productType ?? 'PHYSICAL';
  const payload: Record<string, unknown> = {
    name: data.name.trim(),
    sku: data.sku.trim(),
    description: data.description.trim(),
    categoryId: data.categoryId,
    images: data.images,
    status: publishStatus,
    isFeatured: data.isFeatured,
    barcode: data.barcode.trim() || null,
    tags: data.tags,
    seoTitle: data.seoTitle.trim() || null,
    seoDescription: data.seoDescription.trim() || null,
    productType: tipo,
  };

  if (tipo === 'PHYSICAL') {
    const precio = leerNumero(data.priceUSD);
    payload.priceUSD = Number.isFinite(precio) ? precio : null;
    payload.compareAtPriceUSD = data.compareAtPriceUSD.trim() ? leerNumero(data.compareAtPriceUSD) : null;
    payload.costPerItem = data.costPerItem.trim() ? leerNumero(data.costPerItem) : null;
    payload.supplierId = data.supplierId || null;
    payload.supplierSku = data.supplierId ? data.supplierSku.trim() || null : null;
    const stock = leerNumero(data.stock);
    payload.stock = Number.isInteger(stock) ? stock : 0;
    const peso = leerNumero(data.weightKg);
    payload.weightKg = data.weightKg.trim() && Number.isFinite(peso) ? peso : 0;
    payload.isConsolidable = data.isConsolidable;
    payload.freeShipping = data.freeShipping;
    payload.brandName = data.brand.trim();
    payload.specifications = Object.keys(data.specifications).length > 0 ? data.specifications : null;
    Object.assign(payload, {
      condition: data.condition,
      conditionGrade: data.conditionGrade || null,
      packaging: data.packaging || null,
      includedItems: data.includedItems,
      missingItems: data.missingItems,
      usageHours: data.usageHours,
      batteryHealth: data.batteryHealth,
      cosmeticNotes: data.cosmeticNotes,
      testNotes: data.testNotes,
      warrantyDays: data.warrantyDays,
      serialNumber: data.serialNumber,
    });
    const hasAnyDim = Boolean(data.dimensionLength.trim() || data.dimensionWidth.trim() || data.dimensionHeight.trim());
    if (hasAnyDim) {
      payload.dimensions = JSON.stringify({
        length: leerNumero(data.dimensionLength) || 0,
        width: leerNumero(data.dimensionWidth) || 0,
        height: leerNumero(data.dimensionHeight) || 0,
      });
    } else {
      payload.dimensions = null;
    }
  } else {
    if (opts?.incluirStockDigital !== false) {
      payload.stock = 999;
    }
    payload.digitalPlatform = data.digitalPlatform;
    payload.digitalRegion = data.digitalRegion;
    payload.deliveryMethod = data.deliveryMethod;
    payload.redemptionInstructions = data.redemptionInstructions || null;
    payload.accountFieldLabel = data.deliveryMethod === 'MANUAL' ? data.accountFieldLabel.trim() || null : null;
    payload.accountFieldHint = data.deliveryMethod === 'MANUAL' ? data.accountFieldHint.trim() || null : null;
    payload.digitalMarginPercent = data.marginPercent;
    payload.digitalVariants = data.digitalVariants.map((v) => ({
      id: v.id,
      faceValue: Number.parseFloat(v.faceValue.replace(',', '.')),
      unit: v.unit,
      label: v.label.trim(),
      costUSD: Number.parseFloat(v.costUSD.replace(',', '.')) || 0,
      priceUSD: Number.parseFloat(v.priceUSD.replace(',', '.')) || 0,
      provider: v.provider || null,
      isActive: v.isActive,
    }));
  }
  return payload;
}

/**
 * Envía en PATCH únicamente las claves que cambiaron respecto a la versión base + `baseUpdatedAt`.
 * Evita reenviar `stock` cuando solo cambia precio/texto y permite editar legacy publicados sin trabas.
 */
export function construirPatchDiferencial(
  base: WizardData,
  actual: WizardData,
  estadoBase: EstadoProducto,
  estadoDestino: EstadoProducto,
  version: string | null,
): Record<string, unknown> {
  const payloadBase = construirPayloadProducto(base, estadoBase, { incluirStockDigital: false });
  const payloadActual = construirPayloadProducto(actual, estadoDestino, { incluirStockDigital: false });
  const diff: Record<string, unknown> = {};

  for (const clave of Object.keys(payloadActual)) {
    if (clave === 'productType') continue;
    if (!iguales(payloadBase[clave], payloadActual[clave])) {
      diff[clave] = payloadActual[clave];
    }
  }
  if (estadoDestino !== estadoBase) {
    diff.status = estadoDestino;
  }
  if (version) {
    diff.baseUpdatedAt = version;
  }
  return diff;
}

export function formatearValorCampoProducto(campo: string, valor: unknown, categories: Category[]): string {
  if (campo === 'categoryId') return categories.find((c) => c.id === valor)?.name ?? valorEnTexto(valor);
  if (campo === '__estado') return NOMBRE_ESTADO[String(valor) as EstadoProducto] ?? valorEnTexto(valor);
  if (campo === 'condition' && typeof valor === 'string' && valor in CONDITION_LABEL) {
    return CONDITION_LABEL[valor as Condition];
  }
  if (campo === 'conditionGrade' && typeof valor === 'string' && valor in GRADE_LABEL) {
    return GRADE_LABEL[valor as Grade];
  }
  if (campo === 'packaging' && typeof valor === 'string' && valor in PACKAGING_LABEL) {
    return PACKAGING_LABEL[valor as Packaging];
  }
  if ((campo === 'priceUSD' || campo === 'compareAtPriceUSD' || campo === 'costPerItem') && typeof valor === 'string') {
    const n = leerNumero(valor);
    return Number.isFinite(n) ? formatUSD(n) : valorEnTexto(valor);
  }
  if (campo === 'weightKg' && typeof valor === 'string' && valor.trim()) {
    return `${valor} kg`;
  }
  if ((campo === 'dimensionLength' || campo === 'dimensionWidth' || campo === 'dimensionHeight') && typeof valor === 'string' && valor.trim()) {
    return `${valor} cm`;
  }
  if (campo === 'images' && Array.isArray(valor)) {
    return `${valor.length} ${valor.length === 1 ? 'foto' : 'fotos'}`;
  }
  if (campo === 'tags' && Array.isArray(valor)) {
    return valor.length === 0 ? '(sin etiquetas)' : valor.join(', ');
  }
  if (campo === 'digitalVariants' && Array.isArray(valor)) {
    const activas = (valor as Array<{ label?: string; priceUSD?: string; isActive?: boolean }>).filter((v) => v.isActive !== false);
    const muestra = activas.slice(0, 3).map((v) => v.label || 'Monto').join(', ');
    return `${valor.length} ${valor.length === 1 ? 'monto' : 'montos'}${muestra ? ` (${muestra}${activas.length > 3 ? '…' : ''})` : ''}`;
  }
  if (campo === 'specifications' && valor && typeof valor === 'object') {
    const n = Object.keys(valor as object).length;
    return `${n} ${n === 1 ? 'especificación' : 'especificaciones'}`;
  }
  return valorEnTexto(valor);
}

const CAMPOS_IGNORADOS_RESUMEN = new Set<string>(['medidasEstimadas', 'supplierName', 'productType']);

export function construirResumenCambios(
  base: WizardData,
  actual: WizardData,
  estadoBase: EstadoProducto,
  estadoDestino: EstadoProducto,
  categories: Category[],
): CambioResumenItem[] {
  const b: Mezcla = { ...base, __estado: estadoBase };
  const a: Mezcla = { ...actual, __estado: estadoDestino };
  const items: CambioResumenItem[] = [];

  for (const campo of Object.keys(a) as Array<keyof Mezcla & string>) {
    if (CAMPOS_IGNORADOS_RESUMEN.has(campo)) continue;
    if (iguales(b[campo], a[campo])) continue;
    items.push({
      campo,
      etiqueta: ETIQUETAS[campo] ?? campo,
      antes: formatearValorCampoProducto(campo, b[campo], categories),
      despues: formatearValorCampoProducto(campo, a[campo], categories),
    });
  }
  return items;
}

export function tabPorSeccion(seccion: SeccionProducto, tipo: 'PHYSICAL' | 'DIGITAL'): TabFicha {
  if (seccion === 'fotos') return 'fotos';
  if (seccion === 'envio') return tipo === 'PHYSICAL' ? 'envio' : 'general';
  if (seccion === 'condicion') return tipo === 'PHYSICAL' ? 'condicion' : 'general';
  if (seccion === 'montos') return tipo === 'DIGITAL' ? 'montos' : 'general';
  if (seccion === 'entrega') return tipo === 'DIGITAL' ? 'entrega' : 'general';
  return 'general';
}

export function tabPorError(errors: Record<string, string>, tipo: 'PHYSICAL' | 'DIGITAL'): TabFicha {
  const keys = Object.keys(errors).filter((k) => Boolean(errors[k]) && k !== 'general');
  if (keys.includes('images')) return 'fotos';
  if (keys.some((k) => ['weightKg', 'dimensions', 'dimensionLength', 'dimensionWidth', 'dimensionHeight'].includes(k))) {
    return tipo === 'PHYSICAL' ? 'envio' : 'general';
  }
  if (keys.some((k) => ['condition', 'conditionGrade', 'packaging', 'includedItems', 'usageHours', 'batteryHealth', 'warrantyDays'].includes(k))) {
    return tipo === 'PHYSICAL' ? 'condicion' : 'general';
  }
  if (keys.includes('specifications')) return tipo === 'PHYSICAL' ? 'especificaciones' : 'general';
  if (keys.includes('digitalVariants')) return 'montos';
  if (keys.includes('accountFieldLabel')) return 'entrega';
  return 'general';
}

function validarCamposCambiadosEnEdicion(
  base: WizardData,
  actual: WizardData,
  tipo: 'PHYSICAL' | 'DIGITAL',
): Record<string, string> {
  const e: Record<string, string> = {};
  const cambio = <K extends keyof WizardData>(k: K) => !iguales(base[k], actual[k]);

  if (cambio('name')) {
    if (!actual.name.trim()) e.name = 'El nombre es obligatorio';
    else if (actual.name.trim().length > 150) e.name = 'Máximo 150 caracteres';
  }
  if (cambio('sku')) {
    if (!actual.sku.trim()) e.sku = 'El SKU es obligatorio';
    else if (!SKU_VALIDO.test(actual.sku.trim())) e.sku = 'Solo letras, números, punto y guion (2 a 60)';
  }
  if (cambio('categoryId') && !actual.categoryId) e.categoryId = 'Selecciona una categoría';
  if (cambio('barcode') && actual.barcode.trim() && !/^[0-9A-Za-z-]{4,30}$/.test(actual.barcode.trim())) {
    e.barcode = 'Solo números y letras, de 4 a 30';
  }
  if (cambio('brand') && actual.brand.trim().length > 60) e.brand = 'Máximo 60 caracteres';

  if (tipo === 'PHYSICAL') {
    if (cambio('priceUSD') || cambio('compareAtPriceUSD')) {
      const precio = leerNumero(actual.priceUSD);
      if (!(precio > 0) || precio > 1_000_000) e.priceUSD = 'Escribe el precio de venta, por ejemplo 49,90';
      if (actual.compareAtPriceUSD.trim()) {
        const antes = leerNumero(actual.compareAtPriceUSD);
        if (!(antes > 0)) e.compareAtPriceUSD = 'Escribe un precio válido o déjalo vacío';
        else if (precio > 0 && antes <= precio) e.compareAtPriceUSD = 'Tiene que ser mayor que el precio de venta';
      }
    }
    if (cambio('costPerItem') && actual.costPerItem.trim() && !(leerNumero(actual.costPerItem) >= 0)) {
      e.costPerItem = 'Escribe un costo válido o déjalo vacío';
    }
    if (cambio('supplierSku') && actual.supplierSku.trim().length > 64) {
      e.supplierSku = 'Hasta 64 caracteres';
    }
    if (cambio('stock')) {
      const stock = leerNumero(actual.stock);
      if (!Number.isInteger(stock) || stock > 1_000_000) e.stock = 'Un número entero, 0 si no hay';
    }
    if (cambio('weightKg') && actual.weightKg.trim()) {
      const peso = leerNumero(actual.weightKg);
      if (!(peso > 0)) e.weightKg = 'El peso debe ser mayor a 0 kg';
      else if (peso > PESO_MAXIMO_KG) e.weightKg = `Máximo ${PESO_MAXIMO_KG} kg: revisa el número`;
    }
    if (cambio('dimensionLength') || cambio('dimensionWidth') || cambio('dimensionHeight')) {
      const any = Boolean(actual.dimensionLength.trim() || actual.dimensionWidth.trim() || actual.dimensionHeight.trim());
      if (any) {
        const medidas = [actual.dimensionLength, actual.dimensionWidth, actual.dimensionHeight].map(leerNumero);
        if (medidas.some((m) => !(m > 0))) e.dimensions = 'Escribe largo, ancho y alto en cm';
        else if (medidas.some((m) => m > MEDIDA_MAXIMA_CM)) e.dimensions = `Máximo ${MEDIDA_MAXIMA_CM} cm por lado`;
      }
    }
    if (cambio('specifications')) {
      Object.assign(e, validatePhysicalStep3(actual));
    }
    if (cambio('condition') || cambio('conditionGrade') || cambio('packaging') || cambio('includedItems')) {
      if (isSecondHand(actual.condition)) {
        if (needsGrade(actual.condition) && !actual.conditionGrade) e.conditionGrade = 'Elige el estado estético';
        if (!actual.packaging) e.packaging = 'Elige el empaque';
        if (!actual.includedItems.trim()) e.includedItems = 'Escribe qué incluye';
      }
    }
    if (cambio('batteryHealth') && actual.batteryHealth.trim()) {
      const b = Number(actual.batteryHealth.trim());
      if (!(b >= 1 && b <= 100)) e.batteryHealth = 'De 1 a 100';
    }
    if (cambio('usageHours') && actual.usageHours.trim()) {
      const h = Number(actual.usageHours.trim());
      if (!Number.isInteger(h) || h < 0) e.usageHours = 'Un número entero';
    }
    if (cambio('warrantyDays') && actual.warrantyDays.trim()) {
      const d = Number(actual.warrantyDays.trim());
      if (!Number.isInteger(d) || d < 0 || d > 1095) e.warrantyDays = 'De 0 a 1095 días';
    }
  } else {
    if (cambio('digitalPlatform') && !actual.digitalPlatform) e.digitalPlatform = 'Selecciona una plataforma';
    if (cambio('digitalVariants')) Object.assign(e, validateDigitalStep2(actual));
    if ((cambio('deliveryMethod') || cambio('accountFieldLabel')) && actual.deliveryMethod === 'MANUAL' && !actual.accountFieldLabel.trim()) {
      e.accountFieldLabel = 'Escribe qué dato de la cuenta le pedimos al cliente';
    }
  }
  return e;
}

export function useEditorProducto(productId: string) {
  const router = useRouter();
  const { data: sesion } = useSession();
  const yo = sesion?.user?.id;

  const [data, setData] = useState<WizardData>(DEFAULT_WIZARD_DATA);
  const [categories, setCategories] = useState<Category[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [faltantesPublicacion, setFaltantesPublicacion] = useState<FaltantePublicacion[]>([]);
  const [fetchedId, setFetchedId] = useState<string | null>(null);
  const isFetching = fetchedId !== productId;
  const [isLoading, setIsLoading] = useState(false);
  const [estadoGuardado, setEstadoGuardado] = useState<EstadoProducto>('DRAFT');
  const [estadoDestino, setEstadoDestino] = useState<EstadoProducto>('DRAFT');
  const [slugActual, setSlugActual] = useState<string | null>(null);
  const [reservedStock, setReservedStock] = useState(0);

  const baseRef = useRef<BaseEdicion | null>(null);
  const [base, setBase] = useState<BaseEdicion | null>(null);
  const fijarBase = useCallback((nueva: BaseEdicion) => {
    baseRef.current = nueva;
    setBase(nueva);
  }, []);

  const [bloqueo, setBloqueo] = useState<CambioAjeno | null>(null);
  const [conflicto, setConflicto] = useState<ConflictoPendiente | null>(null);
  const [restaurando, setRestaurando] = useState(false);

  const { otros, cambio, olvidarCambio } = useEdicionEnVivo(`product:${productId}`, yo, base?.form.name || undefined);
  const restauradoDespues = cambio?.accion === 'restaurado' && bloqueo !== null && cambio.en > bloqueo.en;
  const aviso: CambioAjeno | null =
    cambio && (cambio.accion === 'papelera' || cambio.accion === 'eliminado')
      ? cambio
      : bloqueo && !restauradoDespues
        ? bloqueo
        : cambio;
  const bloqueado = aviso !== null && (aviso.accion === 'papelera' || aviso.accion === 'eliminado');

  const hayCambios = useMemo(() => {
    if (!base) return false;
    return !iguales(base.form, data) || base.estado !== estadoDestino;
  }, [base, data, estadoDestino]);

  const clave = yo && !isFetching ? `product:${productId}:${yo}` : null;
  const { borrador, limpiar: limpiarBorrador } = useBorradorLocal<WizardData>({
    clave,
    datos: data,
    base: base?.form ?? null,
    baseVersion: base?.version ?? null,
    sucio: Boolean(base && !iguales(base.form, data)),
    schemaVersion: PRODUCTO_BORRADOR_VERSION,
    defaults: DEFAULT_WIZARD_DATA,
  });

  const aplicarProductoCargado = useCallback(
    (product: ProductoApi) => {
      const cargado = productoAFormulario(product);
      const estado = estadoDeProducto(product);
      setData(cargado);
      setEstadoGuardado(estado);
      setEstadoDestino(estado);
      setSlugActual(product.slug ?? null);
      setReservedStock(product.reservedStock ?? 0);
      fijarBase({ form: cargado, version: product.updatedAt, estado });
      if (product.eliminadoAt) {
        setBloqueo({ accion: 'eliminado', por: { id: '', nombre: 'Alguien del equipo' }, en: product.eliminadoAt });
      } else if (product.deletedAt) {
        setBloqueo({
          accion: 'papelera',
          por: { id: '', nombre: product.deletedByName ?? 'Alguien del equipo' },
          en: product.deletedAt,
        });
      } else {
        setBloqueo(null);
      }
    },
    [fijarBase],
  );

  useEffect(() => {
    fetch('/api/categories')
      .then((r) => (r.ok ? r.json() : []))
      .then(setCategories)
      .catch(() => {});
  }, []);

  useEffect(() => {
    let activo = true;
    fetch(`/api/products/${productId}`)
      .then((r) => {
        if (!r.ok) throw new Error('Product not found');
        return r.json() as Promise<ProductoApi>;
      })
      .then((product) => {
        if (activo) aplicarProductoCargado(product);
      })
      .catch(() => {
        if (!activo) return;
        setErrors({ general: 'No se pudo cargar el producto.' });
        setTimeout(() => router.push('/admin/products'), 2000);
      })
      .finally(() => {
        if (activo) setFetchedId(productId);
      });
    return () => {
      activo = false;
    };
  }, [productId, router, aplicarProductoCargado]);

  // Si llega un cambio en vivo y no hay ediciones locales sin guardar, sincroniza al instante
  useEffect(() => {
    if (!cambio || cambio.accion !== 'actualizado' || hayCambios || isFetching || isLoading) return;
    let cancelado = false;
    fetch(`/api/products/${productId}`)
      .then((r) => (r.ok ? (r.json() as Promise<ProductoApi>) : null))
      .then((actual) => {
        if (!actual || cancelado) return;
        aplicarProductoCargado(actual);
        olvidarCambio();
      })
      .catch(() => {});
    return () => {
      cancelado = true;
    };
  }, [cambio, hayCambios, isFetching, isLoading, productId, aplicarProductoCargado, olvidarCambio]);

  const merge = useCallback((updates: Partial<WizardData>) => {
    setData((prev) => ({ ...prev, ...updates }));
    setFaltantesPublicacion([]);
    setErrors((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const k of Object.keys(updates)) {
        if (next[k]) {
          delete next[k];
          changed = true;
        }
      }
      if (next.general) {
        delete next.general;
        changed = true;
      }
      return changed ? next : prev;
    });
  }, []);

  const cambiosResumen = useMemo(() => {
    if (!base) return [];
    return construirResumenCambios(base.form, data, base.estado, estadoDestino, categories);
  }, [base, data, estadoDestino, categories]);

  const aplicarActual = useCallback(
    async (
      actual: ProductoApi,
      quien: string,
      propios: WizardData,
      estadoPropio: EstadoProducto,
      alTerminar: (datos: WizardData, estado: EstadoProducto) => Promise<void> | void,
    ): Promise<void> => {
      const suyoForm = productoAFormulario(actual);
      const suyoEstado = estadoDeProducto(actual);
      const abierto = baseRef.current;
      const resultado = combinar<Mezcla>(
        { ...(abierto?.form ?? suyoForm), __estado: abierto?.estado ?? suyoEstado },
        { ...propios, __estado: estadoPropio },
        { ...suyoForm, __estado: suyoEstado },
      );
      const terminar = async (mezcla: Mezcla) => {
        const { __estado: estado, ...formulario } = mezcla;
        fijarBase({ form: suyoForm, version: actual.updatedAt, estado: suyoEstado });
        setEstadoGuardado(suyoEstado);
        setEstadoDestino(estado);
        setSlugActual(actual.slug ?? null);
        setReservedStock(actual.reservedStock ?? 0);
        setData(formulario);
        await alTerminar(formulario, estado);
      };
      if (resultado.conflictos.length === 0) {
        await terminar(resultado.combinado);
        return;
      }
      setConflicto({ quien, conflictos: resultado.conflictos, combinado: resultado.combinado, terminar });
    },
    [fijarBase],
  );

  const resolverConflicto = useCallback(
    async (elecciones: Record<string, Eleccion>) => {
      if (!conflicto) return;
      const elegido: Mezcla = { ...conflicto.combinado };
      for (const c of conflicto.conflictos) {
        if (elecciones[c.campo] === 'suyo') {
          (elegido as unknown as Record<string, unknown>)[c.campo] = c.suyo;
        }
      }
      const pendiente = conflicto;
      setConflicto(null);
      await pendiente.terminar(elegido);
    },
    [conflicto],
  );

  const enviar = useCallback(
    async (
      datos: WizardData,
      publishStatus: EstadoProducto,
      intento: number,
      volverAlTerminar: boolean,
    ): Promise<{ ok: boolean; tabError?: TabFicha; publicadoFaltantes?: FaltantePublicacion[] }> => {
      async function ejecutarEnvio(
        dActual: WizardData,
        estadoEnvio: EstadoProducto,
        numIntento: number,
        volver: boolean,
      ): Promise<{ ok: boolean; tabError?: TabFicha; publicadoFaltantes?: FaltantePublicacion[] }> {
        const abierto = baseRef.current;
        if (!abierto) return { ok: false };
        setIsLoading(true);
        setErrors({});
        setFaltantesPublicacion([]);

        try {
          const diff = construirPatchDiferencial(abierto.form, dActual, abierto.estado, estadoEnvio, abierto.version);
          if (Object.keys(diff).filter((k) => k !== 'baseUpdatedAt').length === 0) {
            setIsLoading(false);
            return { ok: true };
          }

          const res = await fetch(`/api/products/${productId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(diff),
          });

          if (res.ok) {
            const guardado = (await res.json()) as ProductoApi;
            aplicarProductoCargado(guardado);
            limpiarBorrador();
            olvidarCambio();

            toast.success(
              estadoEnvio === 'PUBLISHED'
                ? 'Cambios guardados y publicados en la tienda'
                : 'Cambios guardados',
            );
            if (volver) {
              router.push(vistaRecordada());
            }
            return { ok: true };
          }

          const cuerpo = (await res.json().catch(() => ({}))) as {
            error?: string;
            details?: string;
            codigo?: string;
            faltantes?: FaltantePublicacion[];
            conflicto?: string;
            actual?: ProductoApi;
            por?: { nombre?: string; en?: string };
          };

          if (res.status === 422 && cuerpo.codigo === 'faltantes_publicacion' && Array.isArray(cuerpo.faltantes)) {
            setFaltantesPublicacion(cuerpo.faltantes);
            setErrors({ general: cuerpo.error || 'Faltan datos obligatorios para publicar este producto' });
            return { ok: false, publicadoFaltantes: cuerpo.faltantes };
          }

          if (res.status === 409 && cuerpo.conflicto === 'cambiado' && cuerpo.actual && numIntento < 3) {
            await aplicarActual(cuerpo.actual, cuerpo.por?.nombre ?? 'Otra persona', dActual, estadoEnvio, async (d, e) => {
              await ejecutarEnvio(d, e, numIntento + 1, volver);
            });
            return { ok: false };
          }

          if (res.status === 410 || cuerpo.conflicto === 'no_existe') {
            setBloqueo({
              accion: res.status === 410 && cuerpo.conflicto !== 'eliminado' ? 'papelera' : 'eliminado',
              por: { id: '', nombre: cuerpo.por?.nombre ?? 'Alguien del equipo' },
              en: cuerpo.por?.en ?? new Date().toISOString(),
            });
            return { ok: false };
          }

          setErrors({ general: cuerpo.details ? `${cuerpo.error}: ${cuerpo.details}` : cuerpo.error || 'No se pudo guardar el producto.' });
          return { ok: false };
        } catch {
          setErrors({ general: 'Error de conexión. Verifica tu internet.' });
          return { ok: false };
        } finally {
          setIsLoading(false);
        }
      }

      return ejecutarEnvio(datos, publishStatus, intento, volverAlTerminar);
    },
    [productId, aplicarProductoCargado, limpiarBorrador, olvidarCambio, router, aplicarActual],
  );

  const validarAntesDeGuardar = useCallback((): { ok: boolean; tabError?: TabFicha; faltantes?: FaltantePublicacion[] } => {
    const abierto = baseRef.current;
    if (!abierto) return { ok: false };
    const tipo = (data.productType ?? 'PHYSICAL') as 'PHYSICAL' | 'DIGITAL';
    const errs = validarCamposCambiadosEnEdicion(abierto.form, data, tipo);

    if (estadoDestino === 'PUBLISHED' && abierto.estado !== 'PUBLISHED') {
      const precioVal = tipo === 'PHYSICAL' ? leerNumero(data.priceUSD) || 0 : 0;
      const pesoVal = leerNumero(data.weightKg);
      const dims = [data.dimensionLength, data.dimensionWidth, data.dimensionHeight].every((v) => leerNumero(v) > 0)
        ? {
            length: leerNumero(data.dimensionLength),
            width: leerNumero(data.dimensionWidth),
            height: leerNumero(data.dimensionHeight),
          }
        : null;
      const activas = data.digitalVariants.filter((v) => v.isActive && Number.parseFloat((v.priceUSD || '').replace(',', '.')) > 0);

      const pub = validarParaPublicar({
        name: data.name,
        sku: data.sku,
        categoryId: data.categoryId,
        productType: tipo,
        priceUSD: precioVal,
        images: data.images,
        weightKg: Number.isFinite(pesoVal) ? pesoVal : null,
        dimensions: parseDimensionesCaja(dims),
        condition: data.condition,
        conditionGrade: data.conditionGrade || null,
        packaging: data.packaging || null,
        includedItems: data.includedItems || null,
        digitalPlatform: data.digitalPlatform || null,
        deliveryMethod: data.deliveryMethod,
        accountFieldLabel: data.accountFieldLabel || null,
        activeVariantsWithPriceCount: activas.length,
      });
      if (!pub.ok) {
        setFaltantesPublicacion(pub.faltantes);
        setErrors({ ...errs, general: 'Completa los requisitos antes de publicar este producto.' });
        return { ok: false, tabError: tabPorSeccion(pub.faltantes[0].seccion, tipo), faltantes: pub.faltantes };
      }
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      const tabError = tabPorError(errs, tipo);
      const primero = Object.values(errs).find(Boolean);
      toast.error(primero || 'Revisa los campos marcados en rojo');
      return { ok: false, tabError };
    }
    return { ok: true };
  }, [data, estadoDestino]);

  const restaurarYSeguir = useCallback(async () => {
    setRestaurando(true);
    try {
      const res = await fetch(`/api/products/${productId}/restaurar?desde=papelera`, { method: 'POST' });
      if (!res.ok) {
        toast.error((await res.json().catch(() => ({}))).error || 'No se pudo restaurar el producto');
        return;
      }
      const actualRes = await fetch(`/api/products/${productId}`);
      if (!actualRes.ok) {
        toast.error('Se restauró, pero no se pudo recargar. Recarga la página.');
        return;
      }
      const actual = (await actualRes.json()) as ProductoApi;
      setBloqueo(null);
      olvidarCambio();
      await aplicarActual(actual, 'Otra persona', data, estadoDestino, () => undefined);
      toast.success('Producto restaurado. Puedes seguir editando.');
    } finally {
      setRestaurando(false);
    }
  }, [productId, data, estadoDestino, olvidarCambio, aplicarActual]);

  const guardarComoNuevo = useCallback(async () => {
    setRestaurando(true);
    try {
      const candidatos = [1, 2, 3].map((n) => `${data.sku.trim()}-COPIA${n === 1 ? '' : `-${n}`}`.slice(0, 60));
      for (const sku of candidatos) {
        const payload: Record<string, unknown> = { ...construirPayloadProducto(data, 'DRAFT'), sku };
        if (Array.isArray(payload.digitalVariants)) {
          payload.digitalVariants = (payload.digitalVariants as Array<Record<string, unknown>>).map((v) => {
            const copia = { ...v };
            delete copia.id;
            return copia;
          });
        }
        const res = await fetch('/api/products', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const nuevo = (await res.json()) as { id: string };
          limpiarBorrador();
          toast.success('Guardado como producto nuevo, en borrador');
          router.push(`/admin/products/${nuevo.id}`);
          return;
        }
        const cuerpo = (await res.json().catch(() => ({}))) as { error?: string };
        if (!/SKU/i.test(cuerpo.error ?? '')) {
          toast.error(cuerpo.error || 'No se pudo guardar como producto nuevo');
          return;
        }
      }
      toast.error('No se encontró un SKU libre para la copia');
    } finally {
      setRestaurando(false);
    }
  }, [data, limpiarBorrador, router]);

  const recuperarBorrador = useCallback(() => {
    if (!borrador) return;
    setData(borrador.datos);
    fijarBase({
      form: borrador.base,
      version: borrador.baseVersion,
      estado: baseRef.current?.estado ?? estadoGuardado,
    });
  }, [borrador, fijarBase, estadoGuardado]);

  const descartarCambios = useCallback(() => {
    if (hayCambios && !window.confirm('¿Descartar los cambios sin guardar?')) return false;
    if (baseRef.current) {
      setData(baseRef.current.form);
      setEstadoDestino(baseRef.current.estado);
    }
    setErrors({});
    setFaltantesPublicacion([]);
    limpiarBorrador();
    return true;
  }, [hayCambios, limpiarBorrador]);

  /** Sincroniza el stock tras un ajuste directo (+/-/conteo) sin pisar otros cambios pendientes. */
  const aplicarStockDirectoActualizado = useCallback(
    (nuevoStock: number, nuevoUpdatedAt: string, nuevoApartado?: number) => {
      const s = String(nuevoStock);
      setData((prev) => ({ ...prev, stock: s }));
      if (baseRef.current) {
        const nuevaBase: BaseEdicion = {
          ...baseRef.current,
          version: nuevoUpdatedAt,
          form: { ...baseRef.current.form, stock: s },
        };
        fijarBase(nuevaBase);
      }
      if (nuevoApartado !== undefined) setReservedStock(nuevoApartado);
      olvidarCambio();
    },
    [fijarBase, olvidarCambio],
  );

  return {
    data,
    base,
    categories,
    errors,
    faltantesPublicacion,
    isFetching,
    isLoading,
    estadoGuardado,
    estadoDestino,
    setEstadoDestino,
    slugActual,
    reservedStock,
    hayCambios,
    cambiosResumen,
    otros,
    aviso,
    bloqueado,
    borrador,
    conflicto,
    setConflicto,
    restaurando,
    merge,
    validarAntesDeGuardar,
    enviar,
    restaurarYSeguir,
    guardarComoNuevo,
    recuperarBorrador,
    limpiarBorrador,
    descartarCambios,
    resolverConflicto,
    olvidarCambio,
    aplicarStockDirectoActualizado,
    formatearConflicto: (campo: string, valor: unknown) => formatearValorCampoProducto(campo, valor, categories),
    etiquetasConflicto: ETIQUETAS,
  };
}
