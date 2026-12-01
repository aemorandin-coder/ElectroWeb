import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { Prisma, ProductStatus } from '@prisma/client';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { leerNombreMarca, resolverMarca } from '@/lib/marcas';
import { isAuthorized } from '@/lib/auth-helpers';
import { digitalVariantsInputSchema, minActivePrice, syncDigitalVariants, type DigitalVariantInput } from '@/lib/digital-variants';
import { generateShortCode } from '@/lib/short-code';
import { parseDigitalMargin, specsForUpdate } from '@/lib/product-specs';
import { revalidateStorefront } from '@/lib/revalidate-storefront';
import { conditionInputSchema, pickConditionInput } from '@/lib/product-condition';
import { montoDecimal, precioValido } from '@/lib/pricing';
import { ELIMINADOS, EN_PAPELERA } from '@/lib/papelera';
import { leerProveedorDeProducto } from '@/lib/proveedores/servidor';
import { fechaDePublicacion } from '@/lib/productos/publicacion';
import { registrarAccionAdmin } from '@/lib/audit-log';
import { nombreDeSesion } from '@/lib/edicion/servidor';
import { publicarRecursoCambiado, publicarStock } from '@/lib/realtime/bus';
import { MAX_STOCK, registrarStockInicial } from '@/lib/inventario/stock';
import { parseDimensionesCaja, validarParaPublicar } from '@/lib/productos/reglas-publicacion';

function createSpecs(specifications: unknown, digitalMarginPercent: number | undefined): string | null {
  const specs = specsForUpdate(null, { specifications, digitalMarginPercent });
  return Object.keys(specs).length > 0 ? JSON.stringify(specs) : null;
}

const safeNum = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function leerDecimalOpcional(valor: unknown, max: number): number | null | 'invalido' {
  if (valor === null || valor === undefined || valor === '') return null;
  if (typeof valor === 'number') return Number.isFinite(valor) && valor >= 0 && valor <= max ? valor : 'invalido';
  if (typeof valor === 'string') {
    const limpio = valor.trim().replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(limpio)) return 'invalido';
    const n = Number(limpio);
    return Number.isFinite(n) && n >= 0 && n <= max ? n : 'invalido';
  }
  return 'invalido';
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

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const canManageProducts = isAuthorized(session, 'MANAGE_PRODUCTS');
    if (!canManageProducts && !isAuthorized(session, 'MANAGE_CONTENT')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
    }

    const { searchParams } = new URL(request.url);
    const search = (searchParams.get('search') || '').trim().slice(0, 120);
    const category = searchParams.get('category');
    const status = searchParams.get('status');

    const page = Math.max(1, Number.parseInt(searchParams.get('page') || searchParams.get('pagina') || '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(searchParams.get('limit') || searchParams.get('porPagina') || '50', 10) || 50));
    const all = searchParams.get('all') === 'true';
    const paginadoPapelera = searchParams.has('pagina') || searchParams.has('porPagina');
    const skip = (page - 1) * limit;

    const papelera = searchParams.get('papelera');
    if (papelera && !canManageProducts) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
    }
    if (papelera === 'conteo') {
      const [conteo, eliminados] = await Promise.all([
        prisma.product.count({ where: EN_PAPELERA }),
        prisma.product.count({ where: ELIMINADOS }),
      ]);
      return NextResponse.json({ conteo, eliminados });
    }

    const where: Prisma.ProductWhereInput = {
      ...(papelera === 'true' ? EN_PAPELERA : papelera === 'eliminados' ? ELIMINADOS : { deletedAt: null }),
      ...(search ? { OR: [{ name: { contains: search, mode: 'insensitive' } }, { sku: { contains: search, mode: 'insensitive' } }] } : {}),
    };

    if (category && category !== 'all') where.categoryId = category;
    if (status === 'published') where.status = 'PUBLISHED';
    else if (status === 'draft') where.status = 'DRAFT';
    else if (status === 'out-of-stock') where.stock = 0;

    const total = await prisma.product.count({ where });
    const orderBy: Prisma.ProductOrderByWithRelationInput[] = papelera === 'true'
      ? [{ deletedAt: 'desc' }, { id: 'asc' }]
      : papelera === 'eliminados'
        ? [{ eliminadoAt: 'desc' }, { id: 'asc' }]
        : [{ createdAt: 'desc' }, { id: 'asc' }];

    const products = await prisma.product.findMany({
      where,
      select: {
        id: true,
        name: true,
        sku: true,
        slug: true,
        shortCode: true,
        priceUSD: true,
        compareAtPriceUSD: true,
        costPerItem: canManageProducts,
        stock: true,
        status: true,
        productType: true,
        isFeatured: true,
        images: true,
        mainImage: true,
        weightKg: true,
        barcode: true,
        categoryId: true,
        category: { select: { id: true, name: true, slug: true } },
        brand: { select: { name: true } },
        deletedAt: true,
        deletedById: true,
        statusAntesDePapelera: true,
        eliminadoAt: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            digitalVariants: { where: { isActive: true } },
            ...(papelera === 'true' || papelera === 'eliminados' ? { orderItems: true } : {}),
          },
        },
      },
      orderBy,
      ...(all && !paginadoPapelera ? {} : { take: limit, skip }),
    });

    const idsQuienBorro = [...new Set(products.map((p) => p.deletedById).filter((x): x is string => Boolean(x)))];
    const nombres = new Map(
      (idsQuienBorro.length > 0
        ? await prisma.user.findMany({ where: { id: { in: idsQuienBorro } }, select: { id: true, name: true, email: true } })
        : []
      ).map((u) => [u.id, u.name?.trim() || u.email?.split('@')[0] || 'Alguien del equipo']),
    );

    const formattedProducts = products.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      slug: p.slug,
      shortCode: p.shortCode,
      priceUSD: safeNum(p.priceUSD) ?? 0,
      compareAtPriceUSD: safeNum(p.compareAtPriceUSD),
      costPerItem: canManageProducts ? safeNum((p as { costPerItem?: unknown }).costPerItem) : null,
      stock: p.stock,
      status: p.status,
      productType: p.productType,
      isFeatured: p.isFeatured,
      images: p.images,
      mainImage: p.mainImage,
      weightKg: safeNum(p.weightKg),
      barcode: canManageProducts ? p.barcode : null,
      categoryId: p.categoryId,
      category: p.category,
      brand: p.brand,
      deletedAt: p.deletedAt ? p.deletedAt.toISOString() : null,
      deletedByName: p.deletedById ? nombres.get(p.deletedById) ?? null : null,
      statusAntesDePapelera: p.statusAntesDePapelera,
      eliminadoAt: p.eliminadoAt ? p.eliminadoAt.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
      _count: p._count,
    }));

    if (all && !paginadoPapelera) {
      return NextResponse.json(formattedProducts);
    }

    if (papelera && paginadoPapelera) {
      return NextResponse.json({
        productos: formattedProducts,
        total,
        pagina: page,
        paginas: Math.max(1, Math.ceil(total / limit)),
      });
    }

    return NextResponse.json({
      products: formattedProducts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        hasMore: page * limit < total,
      },
    });
  } catch (error) {
    console.error('Error fetching products:', error);
    return NextResponse.json({ error: 'Error al obtener productos' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!isAuthorized(session, 'MANAGE_PRODUCTS')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 });
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const sku = typeof body.sku === 'string' ? body.sku.trim() : '';
    const categoryId = typeof body.categoryId === 'string' ? body.categoryId : '';
    const productType = body.productType === 'DIGITAL' ? 'DIGITAL' : 'PHYSICAL';

    if (!name || !sku || !categoryId || (productType !== 'DIGITAL' && body.priceUSD === undefined)) {
      return NextResponse.json({ error: 'Campos requeridos: name, sku, categoryId, priceUSD' }, { status: 400 });
    }
    if (name.length > 150) return NextResponse.json({ error: 'El nombre pasa de 150 caracteres' }, { status: 400 });

    const rawSlug = typeof body.slug === 'string' && body.slug.trim()
      ? body.slug.trim()
      : name
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '') || 'producto';

    const existingSku = await prisma.product.findUnique({ where: { sku }, select: { deletedAt: true, eliminadoAt: true } });
    if (existingSku) {
      return NextResponse.json({
        error: existingSku.eliminadoAt
          ? 'Ese SKU lo tiene un producto eliminado que se conserva por sus ventas. Usa otro SKU, o recupéralo desde Productos → Papelera → Eliminados (solo el dueño).'
          : existingSku.deletedAt
            ? 'Ese SKU lo tiene un producto en la papelera. Restáuralo, o bórralo para siempre, desde Productos → Papelera.'
            : 'El SKU ya existe',
      }, { status: 400 });
    }

    let finalSlug = rawSlug;
    const existingSlug = await prisma.product.findFirst({
      where: { OR: [{ slug: finalSlug }, { previousSlugs: { has: finalSlug } }] },
      select: { id: true },
    });
    if (existingSlug) {
      finalSlug = `${rawSlug}-${Math.random().toString(36).substring(2, 7)}`;
    }

    const shortCode = await generateShortCode(prisma);
    const category = await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } });
    if (!category) {
      return NextResponse.json({ error: 'Categoría no encontrada' }, { status: 400 });
    }

    let variants: DigitalVariantInput[] = [];
    if (productType === 'DIGITAL') {
      const parsed = digitalVariantsInputSchema.safeParse(body.digitalVariants ?? []);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Montos digitales inválidos' }, { status: 400 });
      }
      variants = parsed.data;
    }

    const conditionParsed = conditionInputSchema.safeParse(productType === 'DIGITAL' ? {} : pickConditionInput(body) ?? {});
    if (!conditionParsed.success) {
      return NextResponse.json({ error: conditionParsed.error.issues[0]?.message || 'Condición inválida' }, { status: 400 });
    }

    const stock = productType === 'DIGITAL'
      ? 999
      : body.stock === undefined || body.stock === ''
        ? 0
        : leerEnteroEstricto(body.stock, 0, MAX_STOCK);
    if (stock === null) {
      return NextResponse.json({ error: `Stock inválido: un número entero de 0 a ${MAX_STOCK.toLocaleString('es-VE')}` }, { status: 400 });
    }

    const precioFisico = productType === 'DIGITAL' ? null : precioValido(body.priceUSD);
    if (productType !== 'DIGITAL' && !(precioFisico !== null && precioFisico > 0)) {
      return NextResponse.json({ error: 'Precio inválido' }, { status: 400 });
    }
    const priceUSD = productType === 'DIGITAL' ? minActivePrice(variants) : (precioFisico as number);

    const tachado = leerDecimalOpcional(body.compareAtPriceUSD, 1_000_000);
    if (tachado === 'invalido') return NextResponse.json({ error: 'Precio anterior inválido' }, { status: 400 });
    if (tachado !== null && tachado <= priceUSD) {
      return NextResponse.json({ error: 'El precio anterior debe ser mayor que el precio de venta' }, { status: 400 });
    }

    const costo = leerDecimalOpcional(body.costPerItem, 1_000_000);
    if (costo === 'invalido') return NextResponse.json({ error: 'Costo inválido' }, { status: 400 });

    const weightKg = productType === 'PHYSICAL' ? leerDecimalOpcional(body.weightKg, 1000) : null;
    if (weightKg === 'invalido') return NextResponse.json({ error: 'Peso inválido' }, { status: 400 });

    const shippingCost = productType === 'PHYSICAL' ? leerDecimalOpcional(body.shippingCost, 100_000) : null;
    if (shippingCost === 'invalido') return NextResponse.json({ error: 'Costo de envío inválido' }, { status: 400 });

    let dimensionsJson: string | null = null;
    if (productType === 'PHYSICAL' && body.dimensions) {
      const dims = parseDimensionesCaja(body.dimensions as string);
      if (dims) dimensionsJson = JSON.stringify(dims);
    }

    const targetStatus: ProductStatus = body.status !== undefined
      ? (['PUBLISHED', 'DRAFT', 'ARCHIVED'].includes(String(body.status)) ? (body.status as ProductStatus) : 'DRAFT')
      : body.isActive ? 'PUBLISHED' : 'DRAFT';
    if (body.status !== undefined && !['PUBLISHED', 'DRAFT', 'ARCHIVED'].includes(String(body.status))) {
      return NextResponse.json({ error: 'Estado inválido' }, { status: 400 });
    }

    let imageArray: string[] = [];
    if (body.images) {
      if (typeof body.images === 'string') {
        try {
          imageArray = JSON.parse(body.images);
        } catch {
          imageArray = [];
        }
      } else if (Array.isArray(body.images)) {
        imageArray = body.images.filter((u): u is string => typeof u === 'string' && u.trim().length > 0);
      }
    }
    if (imageArray.length > 8) {
      return NextResponse.json({ error: 'Máximo 8 imágenes permitidas por producto' }, { status: 400 });
    }

    if (targetStatus === 'PUBLISHED') {
      const check = validarParaPublicar({
        name,
        sku,
        categoryId,
        productType,
        priceUSD,
        images: imageArray,
        weightKg: typeof weightKg === 'number' ? weightKg : null,
        dimensions: dimensionsJson,
        condition: conditionParsed.data.condition,
        conditionGrade: conditionParsed.data.conditionGrade,
        packaging: conditionParsed.data.packaging,
        includedItems: conditionParsed.data.includedItems,
        digitalPlatform: typeof body.digitalPlatform === 'string' ? body.digitalPlatform : null,
        deliveryMethod: typeof body.deliveryMethod === 'string' ? body.deliveryMethod : 'INSTANT',
        accountFieldLabel: typeof body.accountFieldLabel === 'string' ? body.accountFieldLabel : null,
        activeVariantsWithPriceCount: variants.filter((v) => v.isActive && v.priceUSD > 0).length,
      });
      if (!check.ok) {
        return NextResponse.json({
          error: 'Faltan datos obligatorios para publicar este producto',
          codigo: 'faltantes_publicacion',
          faltantes: check.faltantes,
        }, { status: 422 });
      }
    }

    const marca = leerNombreMarca(body.brandName);
    if ('error' in marca) return NextResponse.json({ error: marca.error }, { status: 400 });
    const brandIdFallback = body.brandName !== undefined ? null : (typeof body.brandId === 'string' && body.brandId ? body.brandId : null);

    const proveedor: Awaited<ReturnType<typeof leerProveedorDeProducto>> = productType === 'DIGITAL' ? {} : await leerProveedorDeProducto(body, null);
    if ('error' in proveedor) return NextResponse.json({ error: proveedor.error }, { status: 400 });

    const quien = { id: session!.user.id, nombre: nombreDeSesion(session) };

    const product = await prisma.$transaction(async (tx) => {
      const marcaId = marca.nombre ? await resolverMarca(tx, marca.nombre) : brandIdFallback;
      const created = await tx.product.create({
        data: {
          name,
          sku,
          slug: finalSlug,
          shortCode,
          description: typeof body.description === 'string' ? body.description : '',
          priceUSD: montoDecimal(priceUSD),
          compareAtPriceUSD: tachado !== null ? montoDecimal(tachado) : null,
          costPerItem: costo !== null ? montoDecimal(costo) : null,
          supplierId: proveedor.supplierId ?? null,
          supplierSku: proveedor.supplierSku ?? null,
          stock,
          minStock: leerEnteroEstricto(body.minStock, 0, MAX_STOCK) ?? 0,
          barcode: body.barcode ? String(body.barcode).trim() : null,
          tags: Array.isArray(body.tags) ? JSON.stringify(body.tags) : null,
          categoryId,
          brandId: marcaId,
          images: JSON.stringify(imageArray),
          mainImage: imageArray[0] ?? null,
          specs: createSpecs(body.specifications, productType === 'DIGITAL' ? parseDigitalMargin(body.digitalMarginPercent) : undefined),
          features: body.features ? JSON.stringify(body.features) : null,
          status: targetStatus,
          ...fechaDePublicacion(targetStatus, null),
          isFeatured: body.isFeatured === true && targetStatus !== 'ARCHIVED',
          seoTitle: body.seoTitle ? String(body.seoTitle).trim().slice(0, 70) : null,
          seoDescription: body.seoDescription ? String(body.seoDescription).trim().slice(0, 170) : null,
          seoImage: typeof body.seoImage === 'string' ? body.seoImage : null,
          productType,
          digitalPlatform: productType === 'DIGITAL' && typeof body.digitalPlatform === 'string' ? body.digitalPlatform : null,
          digitalRegion: productType === 'DIGITAL' && typeof body.digitalRegion === 'string' ? body.digitalRegion : null,
          deliveryMethod: productType === 'DIGITAL' ? (typeof body.deliveryMethod === 'string' ? body.deliveryMethod : 'MANUAL') : null,
          redemptionInstructions: productType === 'DIGITAL' && typeof body.redemptionInstructions === 'string' ? body.redemptionInstructions : null,
          accountFieldLabel: productType === 'DIGITAL' && body.accountFieldLabel ? String(body.accountFieldLabel).slice(0, 80) : null,
          accountFieldHint: productType === 'DIGITAL' && body.accountFieldHint ? String(body.accountFieldHint).slice(0, 160) : null,
          weightKg: productType === 'PHYSICAL' ? (weightKg ?? 0) : null,
          dimensions: productType === 'PHYSICAL' ? dimensionsJson : null,
          isConsolidable: productType === 'PHYSICAL' ? body.isConsolidable !== false : false,
          shippingCost: productType === 'PHYSICAL' && body.isConsolidable === false ? montoDecimal(shippingCost ?? 0) : '0.00',
          freeShipping: productType === 'PHYSICAL' && body.freeShipping === true,
          ...conditionParsed.data,
        },
        select: {
          id: true,
          name: true,
          sku: true,
          slug: true,
          shortCode: true,
          status: true,
          productType: true,
          priceUSD: true,
          stock: true,
          mainImage: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      if (variants.length > 0) await syncDigitalVariants(tx, created.id, variants);
      if (productType === 'PHYSICAL' && stock > 0) {
        await registrarStockInicial(tx, { productId: created.id, stock, actorId: quien.id, actorName: quien.nombre });
      }
      return created;
    });

    revalidateStorefront();
    if (product.stock > 0 && product.productType === 'PHYSICAL') void publicarStock([product.id]);
    await registrarAccionAdmin(session, 'PRODUCT_CREATED', { type: 'PRODUCT', id: product.id }, {
      producto: product.name, sku: product.sku, estado: product.status, tipo: product.productType,
    }, request);
    publicarRecursoCambiado(`product:${product.id}`, 'creado', quien);

    return NextResponse.json({
      id: product.id,
      name: product.name,
      sku: product.sku,
      slug: product.slug,
      shortCode: product.shortCode,
      status: product.status,
      productType: product.productType,
      priceUSD: Number(product.priceUSD),
      stock: product.stock,
      mainImage: product.mainImage,
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
    }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(',') : String(err.meta?.target ?? '');
      const mensaje = target.includes('slug')
        ? 'Ya existe un producto con esta dirección (slug)'
        : target.includes('supplierSku')
          ? 'Otro producto de este mismo proveedor ya tiene ese código'
          : 'Ya existe un producto con este SKU';
      return NextResponse.json({ error: mensaje }, { status: 400 });
    }
    console.error('Error creating product:', err);
    return NextResponse.json({ error: 'Error al crear producto' }, { status: 500 });
  }
}
