import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { Prisma, ProductStatus } from '@prisma/client';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasPermission, isAuthorized } from '@/lib/auth-helpers';
import { digitalVariantsInputSchema, minActivePrice, syncDigitalVariants, type DigitalVariantInput } from '@/lib/digital-variants';
import { parseDigitalMargin, specsForUpdate } from '@/lib/product-specs';
import { leerProveedorDeProducto } from '@/lib/proveedores/servidor';
import { revalidateStorefront } from '@/lib/revalidate-storefront';
import { publicarRecursoCambiado, publicarStock } from '@/lib/realtime/bus';
import { editoresDe } from '@/lib/realtime/presencia';
import { clavesCambiadas, leerVersionBase, nombreDeSesion, nombrePorId, ultimoCambio } from '@/lib/edicion/servidor';
import { nombresDeColumnas } from '@/lib/edicion/producto';
import { borrarParaSiempre } from '@/lib/papelera';
import { montoDecimal, precioValido } from '@/lib/pricing';
import { registrarAccionAdmin } from '@/lib/audit-log';
import { fechaDePublicacion } from '@/lib/productos/publicacion';
import { conditionInputSchema, pickConditionInput } from '@/lib/product-condition';
import { leerNombreMarca, resolverMarca } from '@/lib/marcas';
import { parseProductImages } from '@/lib/product-utils';
import { fijarStockExacto, MAX_STOCK, reservasVigentesPorProductos } from '@/lib/inventario/stock';
import { parseDimensionesCaja, validarParaPublicar } from '@/lib/productos/reglas-publicacion';

const adminVariantsInclude = { orderBy: [{ sortOrder: 'asc' as const }] };
function formatVariants(variants: { id?: string; faceValue: unknown; unit: string; label: string; costUSD: unknown; priceUSD: unknown; provider: string | null; isActive: boolean }[]) {
  return variants.map((v) => ({ ...v, faceValue: Number(v.faceValue), costUSD: Number(v.costUSD), priceUSD: Number(v.priceUSD) }));
}

const incluirParaAdmin = {
  category: true,
  brand: { select: { name: true } },
  supplier: { select: { id: true, name: true } },
  digitalVariants: adminVariantsInclude,
} as const;

const safeNumber = (val: unknown): number | null => {
  if (val === null || val === undefined) return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
};

type ProductoConRelaciones = NonNullable<Awaited<ReturnType<typeof leerProducto>>>;
function leerProducto(id: string) {
  return prisma.product.findUnique({ where: { id }, include: incluirParaAdmin });
}

function formatearProducto(product: ProductoConRelaciones, reservedStock = 0) {
  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    slug: product.slug,
    shortCode: product.shortCode,
    description: product.description,
    priceUSD: safeNumber(product.priceUSD) ?? 0,
    priceVES: safeNumber(product.priceVES),
    compareAtPriceUSD: safeNumber(product.compareAtPriceUSD),
    costPerItem: safeNumber(product.costPerItem),
    stock: product.stock,
    reservedStock,
    minStock: product.minStock,
    images: product.images,
    mainImage: product.mainImage,
    specs: product.specs,
    productType: product.productType,
    digitalPlatform: product.digitalPlatform,
    digitalRegion: product.digitalRegion,
    deliveryMethod: product.deliveryMethod,
    redemptionInstructions: product.redemptionInstructions,
    accountFieldLabel: product.accountFieldLabel,
    accountFieldHint: product.accountFieldHint,
    weightKg: safeNumber(product.weightKg),
    dimensions: product.dimensions,
    isConsolidable: product.isConsolidable,
    shippingCost: safeNumber(product.shippingCost),
    freeShipping: product.freeShipping,
    supplierId: product.supplierId,
    supplierSku: product.supplierSku,
    supplierName: product.supplierName,
    supplierSyncedAt: product.supplierSyncedAt ? product.supplierSyncedAt.toISOString() : null,
    supplier: product.supplier,
    barcode: product.barcode,
    tags: product.tags,
    seoTitle: product.seoTitle,
    seoDescription: product.seoDescription,
    seoImage: product.seoImage,
    categoryId: product.categoryId,
    category: product.category,
    brandId: product.brandId,
    brand: product.brand,
    status: product.status,
    publishedAt: product.publishedAt ? product.publishedAt.toISOString() : null,
    isFeatured: product.isFeatured,
    condition: product.condition,
    conditionGrade: product.conditionGrade,
    packaging: product.packaging,
    includedItems: product.includedItems,
    missingItems: product.missingItems,
    usageHours: product.usageHours,
    batteryHealth: product.batteryHealth,
    cosmeticNotes: product.cosmeticNotes,
    testNotes: product.testNotes,
    warrantyDays: product.warrantyDays,
    serialNumber: product.serialNumber,
    deletedAt: product.deletedAt ? product.deletedAt.toISOString() : null,
    deletedById: product.deletedById,
    statusAntesDePapelera: product.statusAntesDePapelera,
    eliminadoAt: product.eliminadoAt ? product.eliminadoAt.toISOString() : null,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
    digitalVariants: formatVariants(product.digitalVariants),
  };
}

function leerNumeroEstricto(valor: unknown, min: number, max: number): number | null {
  if (typeof valor === 'number') return Number.isFinite(valor) && valor >= min && valor <= max ? valor : null;
  if (typeof valor === 'string') {
    const limpio = valor.trim().replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
    const n = Number(limpio);
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  }
  return null;
}

function leerEnteroEstricto(valor: unknown, min: number, max: number): number | null {
  if (typeof valor === 'number') return Number.isInteger(valor) && valor >= min && valor <= max ? valor : null;
  if (typeof valor === 'string') {
    const limpio = valor.trim();
    if (!/^\d+$/.test(limpio)) return null;
    const n = Number(limpio);
    return Number.isInteger(n) && n >= min && n <= max ? n : null;
  }
  return null;
}

function leerDecimalOpcional(valor: unknown, max: number): number | null | 'invalido' {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = leerNumeroEstricto(valor, 0, max);
  return n === null ? 'invalido' : n;
}

// GET /api/products/[id] - Get a single product
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getServerSession(authOptions);
    if (!isAuthorized(session, 'MANAGE_PRODUCTS')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
    }

    const { id } = await params;
    if (!id || typeof id !== 'string') {
      return NextResponse.json({ error: 'ID de producto inválido' }, { status: 400 });
    }

    const product = await leerProducto(id);
    if (!product) {
      return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
    }

    const [deletedByName, reservas] = await Promise.all([
      product.deletedAt ? nombrePorId(product.deletedById) : Promise.resolve(null),
      reservasVigentesPorProductos([id]),
    ]);
    return NextResponse.json({ ...formatearProducto(product, reservas.get(id) ?? 0), deletedByName });
  } catch (err: unknown) {
    const error = err as { code?: string };
    console.error('Error fetching product:', error);
    if (error.code === 'P2023') {
      return NextResponse.json({ error: 'ID de producto inválido' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Error al obtener el producto' }, { status: 500 });
  }
}

class ConflictoEdicion extends Error {}
class BajoApartadoError extends Error {
  constructor(
    public apartado: number,
    public stockActual: number,
    public nuevoStock: number,
  ) {
    super('bajo_apartado');
  }
}

const CLAVES_SOLO_ESTADO = ['status', 'isActive', 'isFeatured', 'baseUpdatedAt', 'confirmarBajoApartado'];

async function huboEdicionEditorialPosterior(productId: string, base: Date): Promise<boolean> {
  const [audit, mov] = await Promise.all([
    prisma.auditLog.findFirst({
      where: {
        targetType: 'PRODUCT',
        targetId: productId,
        action: { in: ['PRODUCT_UPDATED', 'PRODUCT_PRICE_CHANGED', 'PRODUCT_RESTORED', 'PRODUCT_CREATED', 'PRODUCT_STOCK_CHANGED'] },
        createdAt: { gt: base },
      },
      select: { id: true },
    }),
    prisma.stockMovement.findFirst({
      where: {
        productId,
        createdAt: { gt: base },
        reason: { notIn: ['ORDER_PAID', 'ORDER_CANCELLED', 'QUOTE_APPROVED', 'QUOTE_CLOSED'] },
      },
      select: { id: true },
    }),
  ]);
  return Boolean(audit || mov);
}

async function respuestaDeConflicto(id: string, base?: Date | null) {
  const actual = await leerProducto(id);
  if (!actual) return NextResponse.json({ error: 'Este producto ya no existe', conflicto: 'no_existe' }, { status: 404 });
  if (actual.eliminadoAt) {
    const por = (await ultimoCambio('PRODUCT', id, ['PRODUCT_PURGED'])) ?? { nombre: 'Alguien del equipo', en: actual.eliminadoAt.toISOString() };
    return NextResponse.json({ error: `${por.nombre} eliminó este producto`, conflicto: 'eliminado', por }, { status: 410 });
  }
  if (actual.deletedAt) {
    const nombre = (await nombrePorId(actual.deletedById)) ?? 'Alguien del equipo';
    return NextResponse.json({
      error: `${nombre} movió este producto a la papelera`,
      conflicto: 'en_papelera',
      por: { nombre, en: actual.deletedAt.toISOString() },
    }, { status: 410 });
  }

  const [porAdmin, movVenta, reservas] = await Promise.all([
    ultimoCambio('PRODUCT', id, ['PRODUCT_UPDATED', 'PRODUCT_PRICE_CHANGED', 'PRODUCT_STOCK_CHANGED', 'PRODUCT_RESTORED']),
    prisma.stockMovement.findFirst({
      where: {
        productId: id,
        ...(base ? { createdAt: { gt: base } } : {}),
        reason: { in: ['ORDER_PAID', 'ORDER_CANCELLED', 'QUOTE_APPROVED', 'QUOTE_CLOSED'] },
      },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    }),
    reservasVigentesPorProductos([id]),
  ]);

  const adminTs = porAdmin ? new Date(porAdmin.en).getTime() : 0;
  const ventaTs = movVenta ? movVenta.createdAt.getTime() : 0;
  const fueVenta = ventaTs > adminTs;
  const por = fueVenta
    ? { nombre: 'Una venta o cotización en la tienda', en: movVenta!.createdAt.toISOString() }
    : porAdmin;

  return NextResponse.json({
    error: fueVenta
      ? 'El stock cambió por una venta o cotización mientras editabas'
      : `${por?.nombre ?? 'Otra persona'} cambió este producto mientras lo editabas`,
    conflicto: 'cambiado',
    por,
    actual: formatearProducto(actual, reservas.get(id) ?? 0),
  }, { status: 409 });
}

// PATCH /api/products/[id]
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  let id = '';
  try {
    const session = await getServerSession(authOptions);
    if (!isAuthorized(session, 'MANAGE_PRODUCTS')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
    }

    id = (await params).id;
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 });
    }

    const oldProduct = await leerProducto(id);
    if (!oldProduct) {
      return NextResponse.json({ error: 'Producto no encontrado', conflicto: 'no_existe' }, { status: 404 });
    }

    if (oldProduct.eliminadoAt || oldProduct.deletedAt) return respuestaDeConflicto(id, null);

    // G-78: prohibido cambiar tipo de producto luego de crearlo
    if (body.productType !== undefined && body.productType !== oldProduct.productType) {
      return NextResponse.json({ error: 'No se puede cambiar el tipo de producto después de crearlo' }, { status: 400 });
    }

    const base = leerVersionBase(body.baseUpdatedAt);
    if (base === 'invalida') return NextResponse.json({ error: 'Versión inválida' }, { status: 400 });

    const clavesBody = Object.keys(body);
    const soloEstado = clavesBody.length > 0 && clavesBody.every((clave) => CLAVES_SOLO_ESTADO.includes(clave));
    if (base === null && !soloEstado) {
      return NextResponse.json({
        error: 'Falta la versión con la que abriste el producto. Recarga la página para editarlo.',
        conflicto: 'sin_version',
      }, { status: 428 });
    }

    // Stock validation BEFORE decoupled OCC check so we know if caller wants to mutate stock
    let stockObjetivo: number | undefined;
    if (body.stock !== undefined) {
      if (oldProduct.productType === 'DIGITAL') {
        return NextResponse.json({ error: 'El stock de un producto digital se administra desde sus códigos o variantes' }, { status: 400 });
      }
      const parsedStock = leerEnteroEstricto(body.stock, 0, MAX_STOCK);
      if (parsedStock === null) {
        return NextResponse.json({ error: `Stock inválido: debe ser un entero entre 0 y ${MAX_STOCK.toLocaleString('es-VE')}` }, { status: 400 });
      }
      stockObjetivo = parsedStock;
    }

    let expectedTxUpdatedAt: Date | null = base;
    if (base && oldProduct.updatedAt.getTime() !== base.getTime()) {
      const tocaStock = stockObjetivo !== undefined;
      if (tocaStock) {
        return respuestaDeConflicto(id, base);
      }
      const huboEditorial = await huboEdicionEditorialPosterior(id, base);
      if (huboEditorial) {
        return respuestaDeConflicto(id, base);
      }
      // Solo ventas/cotizaciones en vivo tocaron `updatedAt`: dejamos guardar cambios no-stock
      expectedTxUpdatedAt = oldProduct.updatedAt;
    }

    if (body.images !== undefined) {
      if (!Array.isArray(body.images)) {
        return NextResponse.json({ error: 'El formato de imágenes es inválido' }, { status: 400 });
      }
      if (body.images.length > 8) {
        return NextResponse.json({ error: 'Máximo 8 imágenes permitidas por producto' }, { status: 400 });
      }
    }

    const updateData: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const nombre = typeof body.name === 'string' ? body.name.trim() : '';
      if (!nombre) return NextResponse.json({ error: 'El nombre no puede estar vacío' }, { status: 400 });
      if (nombre.length > 150) return NextResponse.json({ error: 'El nombre pasa de 150 caracteres' }, { status: 400 });
      updateData.name = nombre;
    }
    if (body.description !== undefined) {
      updateData.description = typeof body.description === 'string' ? body.description : '';
    }
    if (body.sku !== undefined) {
      const sku = typeof body.sku === 'string' ? body.sku.trim() : '';
      if (!sku) return NextResponse.json({ error: 'El SKU no puede estar vacío' }, { status: 400 });
      updateData.sku = sku;
    }
    if (body.categoryId !== undefined) {
      const catId = typeof body.categoryId === 'string' ? body.categoryId : '';
      const existsCat = catId ? await prisma.category.findUnique({ where: { id: catId }, select: { id: true } }) : null;
      if (!existsCat) return NextResponse.json({ error: 'Categoría no encontrada' }, { status: 400 });
      updateData.categoryId = catId;
    }

    if (body.priceUSD !== undefined && oldProduct.productType !== 'DIGITAL') {
      const estricto = leerNumeroEstricto(body.priceUSD, 0.01, 1_000_000);
      const precio = estricto ?? precioValido(body.priceUSD);
      if (estricto === null || precio === null || precio <= 0) {
        return NextResponse.json({ error: 'Precio inválido: debe ser mayor a $0' }, { status: 400 });
      }
      updateData.priceUSD = montoDecimal(precio);
    }

    if (body.images !== undefined && Array.isArray(body.images)) {
      const limpias = body.images.filter((u): u is string => typeof u === 'string' && u.trim().length > 0).slice(0, 8);
      updateData.images = JSON.stringify(limpias);
      updateData.mainImage = limpias[0] ?? null;
    }

    const digitalMarginPercent = parseDigitalMargin(body.digitalMarginPercent);
    if (body.specifications !== undefined || body.digitalPricing !== undefined || digitalMarginPercent !== undefined) {
      updateData.specs = JSON.stringify(specsForUpdate(oldProduct.specs, {
        specifications: body.specifications,
        digitalPricing: body.digitalPricing,
        digitalMarginPercent,
      }));
    } else if (body.specs !== undefined) {
      updateData.specs = JSON.stringify(specsForUpdate(oldProduct.specs, { specifications: body.specs }));
    }

    if (body.isActive !== undefined) {
      updateData.status = body.isActive ? 'PUBLISHED' : 'DRAFT';
    } else if (body.status !== undefined) {
      if (!['PUBLISHED', 'DRAFT', 'ARCHIVED'].includes(String(body.status))) {
        return NextResponse.json({ error: 'Estado inválido' }, { status: 400 });
      }
      updateData.status = body.status as ProductStatus;
    }
    Object.assign(updateData, fechaDePublicacion(updateData.status, oldProduct.publishedAt));

    if (body.isFeatured !== undefined) {
      if (typeof body.isFeatured !== 'boolean') return NextResponse.json({ error: 'Destacado inválido' }, { status: 400 });
      updateData.isFeatured = body.isFeatured;
    }
    const targetStatus = (updateData.status as ProductStatus | undefined) ?? oldProduct.status;
    if (targetStatus === 'ARCHIVED') {
      if (body.isFeatured === true && soloEstado) {
        return NextResponse.json({ error: 'Un producto archivado no se puede destacar: actívalo primero' }, { status: 400 });
      }
      updateData.isFeatured = false;
    }

    // Variantes digitales primero para conocer el precio efectivo si es digital
    let variants: DigitalVariantInput[] | null = null;
    if (body.digitalVariants !== undefined) {
      const parsed = digitalVariantsInputSchema.safeParse(body.digitalVariants);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Montos digitales inválidos' }, { status: 400 });
      }
      variants = parsed.data;
      updateData.priceUSD = montoDecimal(minActivePrice(variants));
    }

    const precioEfectivo = updateData.priceUSD !== undefined ? Number(updateData.priceUSD) : Number(oldProduct.priceUSD);

    if (body.compareAtPriceUSD !== undefined) {
      const tachado = leerDecimalOpcional(body.compareAtPriceUSD, 1_000_000);
      if (tachado === 'invalido') return NextResponse.json({ error: 'Precio anterior inválido' }, { status: 400 });
      if (tachado !== null && tachado <= precioEfectivo) {
        return NextResponse.json({ error: 'El precio anterior debe ser mayor que el precio de venta' }, { status: 400 });
      }
      updateData.compareAtPriceUSD = tachado !== null ? montoDecimal(tachado) : null;
    } else if (
      updateData.priceUSD !== undefined &&
      oldProduct.compareAtPriceUSD !== null &&
      precioEfectivo >= Number(oldProduct.compareAtPriceUSD)
    ) {
      // Si el precio subió por encima de la oferta anterior, limpiamos el precio tachado obsoleto
      updateData.compareAtPriceUSD = null;
    }

    if (body.costPerItem !== undefined) {
      const costo = leerDecimalOpcional(body.costPerItem, 1_000_000);
      if (costo === 'invalido') return NextResponse.json({ error: 'Costo inválido' }, { status: 400 });
      updateData.costPerItem = costo !== null ? montoDecimal(costo) : null;
    }

    if (body.supplierId !== undefined || body.supplierSku !== undefined) {
      const proveedor = await leerProveedorDeProducto(body, id);
      if ('error' in proveedor) return NextResponse.json({ error: proveedor.error }, { status: 400 });
      Object.assign(updateData, proveedor);
      if (
        (proveedor.supplierId !== undefined && proveedor.supplierId !== oldProduct.supplierId) ||
        (proveedor.supplierSku !== undefined && proveedor.supplierSku !== oldProduct.supplierSku)
      ) {
        updateData.supplierName = null;
      }
    }

    if (body.barcode !== undefined) updateData.barcode = body.barcode ? String(body.barcode).trim() : null;
    if (body.tags !== undefined) updateData.tags = Array.isArray(body.tags) ? JSON.stringify(body.tags) : null;

    if (body.seoTitle !== undefined) updateData.seoTitle = body.seoTitle ? String(body.seoTitle).trim().slice(0, 70) : null;
    if (body.seoDescription !== undefined) updateData.seoDescription = body.seoDescription ? String(body.seoDescription).trim().slice(0, 170) : null;
    if (body.seoImage !== undefined) updateData.seoImage = body.seoImage || null;

    let slugNuevo: string | null = null;
    if (typeof body.slug === 'string' && body.slug.trim()) {
      slugNuevo = body.slug.trim();
    } else if (typeof updateData.name === 'string' && updateData.name !== oldProduct.name) {
      const newSlug = updateData.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'producto';
      const existing = await prisma.product.findFirst({ where: { OR: [{ slug: newSlug }, { previousSlugs: { has: newSlug } }], NOT: { id } } });
      slugNuevo = existing ? `${newSlug}-${Math.random().toString(36).substring(2, 7)}` : newSlug;
    }
    if (slugNuevo !== null && slugNuevo !== oldProduct.slug) {
      updateData.slug = slugNuevo;
      updateData.previousSlugs = [...new Set([oldProduct.slug, ...oldProduct.previousSlugs])].filter((s) => s && s !== slugNuevo).slice(0, 20);
    }

    if (body.brandId !== undefined) updateData.brandId = body.brandId;
    const marca = leerNombreMarca(body.brandName);
    if ('error' in marca) return NextResponse.json({ error: marca.error }, { status: 400 });

    if (body.digitalPlatform !== undefined) updateData.digitalPlatform = body.digitalPlatform;
    if (body.digitalRegion !== undefined) updateData.digitalRegion = body.digitalRegion;
    if (body.deliveryMethod !== undefined) updateData.deliveryMethod = body.deliveryMethod;
    if (body.redemptionInstructions !== undefined) updateData.redemptionInstructions = body.redemptionInstructions;
    if (body.accountFieldLabel !== undefined) updateData.accountFieldLabel = body.accountFieldLabel ? String(body.accountFieldLabel).slice(0, 80) : null;
    if (body.accountFieldHint !== undefined) updateData.accountFieldHint = body.accountFieldHint ? String(body.accountFieldHint).slice(0, 160) : null;

    if (body.weightKg !== undefined) {
      const peso = leerDecimalOpcional(body.weightKg, 1000);
      if (peso === 'invalido') return NextResponse.json({ error: 'Peso inválido' }, { status: 400 });
      updateData.weightKg = peso;
    }
    if (body.dimensions !== undefined) {
      if (body.dimensions === null || body.dimensions === '') {
        updateData.dimensions = null;
      } else {
        const dims = parseDimensionesCaja(body.dimensions as string);
        if (!dims) {
          return NextResponse.json({ error: 'Medidas inválidas: largo, ancho y alto deben ser mayores a 0' }, { status: 400 });
        }
        updateData.dimensions = JSON.stringify(dims);
      }
    }
    if (body.isConsolidable !== undefined) updateData.isConsolidable = Boolean(body.isConsolidable);
    if (typeof body.freeShipping === 'boolean') updateData.freeShipping = body.freeShipping;
    if (body.shippingCost !== undefined) {
      const costoEnvio = leerDecimalOpcional(body.shippingCost, 100_000);
      if (costoEnvio === 'invalido') return NextResponse.json({ error: 'Costo de envío inválido' }, { status: 400 });
      updateData.shippingCost = costoEnvio !== null ? montoDecimal(costoEnvio) : null;
    }

    const conditionBody = pickConditionInput(body);
    if (conditionBody || (oldProduct.productType === 'DIGITAL' && oldProduct.condition !== 'NEW')) {
      const parsed = conditionInputSchema.safeParse(oldProduct.productType === 'DIGITAL' ? {} : conditionBody);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Condición inválida' }, { status: 400 });
      }
      Object.assign(updateData, parsed.data);
    }

    // Regla única de publicación: aplica SOLO al pasar de DRAFT/ARCHIVED -> PUBLISHED (legacy ya publicado no se bloquea)
    if (targetStatus === 'PUBLISHED' && oldProduct.status !== 'PUBLISHED') {
      const imagesFinal = updateData.images !== undefined
        ? parseProductImages(updateData.images)
        : parseProductImages(oldProduct.images);
      const variantsFinal = variants ?? oldProduct.digitalVariants.map((v) => ({
        isActive: v.isActive,
        priceUSD: Number(v.priceUSD),
      }));
      const activeWithPrice = variantsFinal.filter((v) => v.isActive && Number(v.priceUSD) > 0).length;

      const snapshot = {
        name: String(updateData.name ?? oldProduct.name),
        sku: String(updateData.sku ?? oldProduct.sku),
        categoryId: String(updateData.categoryId ?? oldProduct.categoryId),
        productType: oldProduct.productType,
        priceUSD: precioEfectivo,
        images: imagesFinal,
        weightKg: updateData.weightKg !== undefined
          ? (updateData.weightKg === null ? null : Number(updateData.weightKg))
          : (oldProduct.weightKg !== null ? Number(oldProduct.weightKg) : null),
        dimensions: (updateData.dimensions !== undefined ? updateData.dimensions : oldProduct.dimensions) as string | null,
        condition: String(updateData.condition ?? oldProduct.condition),
        conditionGrade: (updateData.conditionGrade !== undefined ? updateData.conditionGrade : oldProduct.conditionGrade) as string | null,
        packaging: (updateData.packaging !== undefined ? updateData.packaging : oldProduct.packaging) as string | null,
        includedItems: (updateData.includedItems !== undefined ? updateData.includedItems : oldProduct.includedItems) as string | null,
        digitalPlatform: (updateData.digitalPlatform !== undefined ? updateData.digitalPlatform : oldProduct.digitalPlatform) as string | null,
        deliveryMethod: (updateData.deliveryMethod !== undefined ? updateData.deliveryMethod : oldProduct.deliveryMethod) as string | null,
        accountFieldLabel: (updateData.accountFieldLabel !== undefined ? updateData.accountFieldLabel : oldProduct.accountFieldLabel) as string | null,
        activeVariantsWithPriceCount: activeWithPrice,
      };

      const check = validarParaPublicar(snapshot);
      if (!check.ok) {
        return NextResponse.json({
          error: 'Faltan datos obligatorios para publicar este producto',
          codigo: 'faltantes_publicacion',
          faltantes: check.faltantes,
          producto: snapshot,
        }, { status: 422 });
      }
    }

    const quien = { id: session!.user.id, nombre: nombreDeSesion(session) };

    const product = await prisma.$transaction(async (tx) => {
      const tomado = await tx.product.updateMany({
        where: { id, deletedAt: null, ...(expectedTxUpdatedAt ? { updatedAt: expectedTxUpdatedAt } : {}) },
        data: { updatedAt: new Date() },
      });
      if (tomado.count === 0) throw new ConflictoEdicion();

      if (body.brandName !== undefined) updateData.brandId = await resolverMarca(tx, marca.nombre);
      if (Object.keys(updateData).length > 0) {
        await tx.product.update({ where: { id }, data: updateData });
      }
      if (stockObjetivo !== undefined && stockObjetivo !== oldProduct.stock) {
        const resStock = await fijarStockExacto(tx, {
          productId: id,
          nuevoStock: stockObjetivo,
          reason: 'ADMIN_EDIT',
          actorId: quien.id,
          actorName: quien.nombre,
          confirmarBajoApartado: body.confirmarBajoApartado === true,
        });
        if (!resStock.ok) {
          if (resStock.motivo === 'bajo_apartado') {
            throw new BajoApartadoError(resStock.apartado ?? 0, resStock.stockActual ?? oldProduct.stock, stockObjetivo);
          }
          throw new ConflictoEdicion();
        }
      }
      if (variants) await syncDigitalVariants(tx, id, variants);
      return tx.product.findUniqueOrThrow({ where: { id }, include: incluirParaAdmin });
    });

    revalidateStorefront();
    if (product.stock !== oldProduct.stock) {
      void publicarStock([id]);
      await registrarAccionAdmin(session, 'PRODUCT_STOCK_CHANGED', { type: 'PRODUCT', id }, {
        origen: 'Edición del producto',
        producto: product.name,
        antes: oldProduct.stock,
        despues: product.stock,
        delta: product.stock - oldProduct.stock,
      }, request);
    }

    const precioAntes = Number(oldProduct.priceUSD);
    const precioDespues = Number(product.priceUSD);
    const tachadoAntes = oldProduct.compareAtPriceUSD != null ? Number(oldProduct.compareAtPriceUSD) : null;
    const tachadoDespues = product.compareAtPriceUSD != null ? Number(product.compareAtPriceUSD) : null;
    if (precioAntes !== precioDespues || tachadoAntes !== tachadoDespues) {
      await registrarAccionAdmin(session, 'PRODUCT_PRICE_CHANGED', { type: 'PRODUCT', id }, {
        origen: 'Edición del producto',
        producto: product.name,
        antes: precioAntes,
        despues: precioDespues,
        ...(tachadoAntes !== tachadoDespues ? { tachadoAntes, tachadoDespues } : {}),
      }, request);
    }

    const columnas = clavesCambiadas(oldProduct as unknown as Record<string, unknown>, {
      ...updateData,
      ...(stockObjetivo !== undefined && stockObjetivo !== oldProduct.stock ? { stock: stockObjetivo } : {}),
    });
    if (variants && JSON.stringify(formatVariants(oldProduct.digitalVariants)) !== JSON.stringify(formatVariants(product.digitalVariants))) {
      columnas.push('digitalVariants');
    }

    if (columnas.length > 0) {
      const campos = nombresDeColumnas(columnas);
      await registrarAccionAdmin(session, 'PRODUCT_UPDATED', { type: 'PRODUCT', id }, { producto: product.name, campos }, request);
      publicarRecursoCambiado(`product:${id}`, 'actualizado', quien, campos);
    }

    const reservas = await reservasVigentesPorProductos([id]);
    return NextResponse.json(formatearProducto(product, reservas.get(id) ?? 0));
  } catch (err: unknown) {
    if (err instanceof BajoApartadoError) {
      return NextResponse.json({
        error: `Hay ${err.apartado} ${err.apartado === 1 ? 'unidad apartada' : 'unidades apartadas'} por pagos en verificación. Dejar el stock en ${err.nuevoStock} afectaría lo apartado.`,
        codigo: 'bajo_apartado',
        apartado: err.apartado,
        stockActual: err.stockActual,
        nuevoStock: err.nuevoStock,
      }, { status: 409 });
    }
    if (err instanceof ConflictoEdicion) return respuestaDeConflicto(id);

    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(',') : String(err.meta?.target ?? '');
      const mensaje = target.includes('slug')
        ? 'Ya existe un producto con esa dirección (slug)'
        : target.includes('shortCode')
          ? 'El código corto chocó con otro producto: intenta guardar de nuevo'
          : target.includes('supplierSku')
            ? 'Otro producto de este mismo proveedor ya tiene ese código'
            : 'Ya existe un producto con este SKU';
      return NextResponse.json({ error: mensaje }, { status: 400 });
    }

    console.error('Error updating product:', err);
    return NextResponse.json({ error: 'Error al actualizar producto' }, { status: 500 });
  }
}

// DELETE /api/products/[id]
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getServerSession(authOptions);
    if (!isAuthorized(session, 'MANAGE_PRODUCTS')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
    }

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const quien = { id: session!.user.id, nombre: nombreDeSesion(session) };

    const product = await prisma.product.findUnique({
      where: { id },
      select: { id: true, name: true, sku: true, status: true, priceUSD: true, deletedAt: true, eliminadoAt: true },
    });
    if (!product) {
      return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
    }

    if (searchParams.get('definitivo') === '1') {
      if (!hasPermission(session, 'MANAGE_SETTINGS')) {
        return NextResponse.json({ error: 'Solo el dueño puede borrar para siempre' }, { status: 403 });
      }
      if (product.eliminadoAt) {
        return NextResponse.json({ message: 'Ya estaba eliminado', conservado: true, yaEstaba: true });
      }
      if (!product.deletedAt) {
        return NextResponse.json({ error: 'Primero muévelo a la papelera' }, { status: 409 });
      }
      const resultado = await borrarParaSiempre(id);
      if (resultado === 'no_existe') return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
      await registrarAccionAdmin(session, 'PRODUCT_PURGED', { type: 'PRODUCT', id }, { producto: product.name, sku: product.sku, resultado }, request);
      publicarRecursoCambiado(`product:${id}`, 'eliminado', quien);
      revalidateStorefront();
      if (resultado === 'conservado') {
        return NextResponse.json({ message: 'Eliminado. Como tiene órdenes, se conserva oculto para que esas órdenes, sus garantías y sus reseñas sigan completas.', conservado: true });
      }
      return NextResponse.json({ message: 'Producto borrado para siempre' });
    }

    if (product.deletedAt) {
      return NextResponse.json({ papelera: true, yaEstaba: true, eliminado: product.eliminadoAt !== null, id });
    }

    const editores = editoresDe(`product:${id}`, quien.id);
    if (editores.length > 0 && searchParams.get('forzar') !== '1') {
      return NextResponse.json({
        error: `${editores.map((e) => e.nombre).join(' y ')} ${editores.length === 1 ? 'lo está' : 'lo están'} editando ahora mismo`,
        conflicto: 'en_edicion',
        editores,
      }, { status: 409 });
    }

    const movido = await prisma.product.updateMany({
      where: { id, deletedAt: null },
      data: { status: 'ARCHIVED', deletedAt: new Date(), deletedById: quien.id, statusAntesDePapelera: product.status },
    });
    if (movido.count > 0) {
      revalidateStorefront();
      await registrarAccionAdmin(session, 'PRODUCT_TRASHED', { type: 'PRODUCT', id }, {
        producto: product.name, sku: product.sku, precio: Number(product.priceUSD), eraEstado: product.status,
      }, request);
      publicarRecursoCambiado(`product:${id}`, 'papelera', quien);
    }
    return NextResponse.json({ papelera: true, id, message: 'Producto movido a la papelera' });
  } catch (err: unknown) {
    const error = err as { code?: string };
    console.error('Error moving product to trash:', error);
    if (error.code === 'P2003') {
      return NextResponse.json({
        error: 'No se puede eliminar el producto porque tiene datos relacionados. Intenta archivarlo.',
        details: 'El producto tiene registros asociados que no pueden ser eliminados.',
      }, { status: 400 });
    }
    return NextResponse.json({ error: 'Error al eliminar el producto' }, { status: 500 });
  }
}
