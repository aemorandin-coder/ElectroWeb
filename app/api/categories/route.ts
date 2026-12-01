import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { Prisma } from '@prisma/client';
import { authOptions } from '@/lib/auth';
import { isAuthorized } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { cargarCategoriasAdmin, validarJerarquiaDosNiveles } from '@/lib/categorias/arbol';
import { toPublicCategoryDTO } from '@/lib/dto/category';
import { registrarAccionAdmin } from '@/lib/audit-log';
import { invalidarCacheDireccionesCategorias } from '@/lib/direcciones-anteriores';
import { exigirVersion, registrarCambio, respuestaCambiado, respuestaNoExiste } from '@/lib/edicion/registro';
import { clavesCambiadas, nombreDeSesion } from '@/lib/edicion/servidor';
import { ELIMINADOS, EN_PAPELERA } from '@/lib/papelera';
import { visibleProducts } from '@/lib/queries/home';
import { publicarRecursoCambiado } from '@/lib/realtime/bus';
import { editoresDe } from '@/lib/realtime/presencia';
import { revalidateStorefront } from '@/lib/revalidate-storefront';
import {
  createCategorySchema,
  deleteCategorySchema,
  ordenarCategoriasLista,
  toSlugCategoria,
  updateCategorySchema,
} from '@/lib/validations/category';

const CAMPOS_CATEGORIA: Record<string, string> = {
  name: 'nombre',
  description: 'descripción',
  icon: 'ícono',
  parentId: 'categoría principal',
  isDepartment: 'departamento aparte',
  sortOrder: 'orden en tienda',
};

class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get('slug')?.trim() || null;
    const session = await getServerSession(authOptions);
    const delPanel = isAuthorized(session, 'MANAGE_PRODUCTS') || isAuthorized(session, 'MANAGE_CONTENT');

    if (delPanel) {
      const lista = await cargarCategoriasAdmin();
      return NextResponse.json(slug ? lista.filter((c) => c.slug === slug) : lista);
    }

    const [categories, counts] = await Promise.all([
      prisma.category.findMany({
        where: slug ? { slug } : undefined,
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          icon: true,
          parentId: true,
          isDepartment: true,
          sortOrder: true,
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      prisma.product.groupBy({
        by: ['categoryId'],
        where: await visibleProducts(),
        _count: { categoryId: true },
      }),
    ]);

    const countMap = new Map(counts.map((c) => [c.categoryId, c._count.categoryId]));
    const dtos = ordenarCategoriasLista(
      categories.map((cat) => toPublicCategoryDTO(cat, countMap.get(cat.id) ?? 0)),
    );
    return NextResponse.json(dtos);
  } catch {
    return NextResponse.json({ error: 'Error al obtener categorías' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!isAuthorized(session, 'MANAGE_PRODUCTS')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        { error: firstIssue?.message || 'Revisa los datos de la categoría', fields: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const slug = toSlugCategoria(data.name);
    const parentIdFinal = data.parentId ?? null;

    const creada = await prisma.$transaction(async (tx) => {
      const existente = await tx.category.findFirst({
        where: { OR: [{ slug }, { name: { equals: data.name, mode: 'insensitive' } }] },
        select: { id: true },
      });
      if (existente) {
        throw new HttpError(409, 'Ya existe una categoría con ese nombre o dirección');
      }

      const errorJerarquia = await validarJerarquiaDosNiveles(tx, null, parentIdFinal);
      if (errorJerarquia) {
        throw new HttpError(400, errorJerarquia);
      }

      return tx.category.create({
        data: {
          name: data.name,
          slug,
          description: data.description ?? null,
          icon: data.icon ?? null,
          parentId: parentIdFinal,
          isDepartment: Boolean(data.isDepartment && !parentIdFinal),
          sortOrder: data.sortOrder ?? 0,
        },
        select: { id: true, name: true, slug: true, parentId: true, isDepartment: true },
      });
    });

    await registrarAccionAdmin(
      session,
      'CATEGORY_CREATED',
      { type: 'CATEGORY', id: creada.id },
      {
        nombre: creada.name,
        slug: creada.slug,
        parentId: creada.parentId,
        isDepartment: creada.isDepartment,
      },
      request,
    );
    publicarRecursoCambiado(`category:${creada.id}`, 'creado', {
      id: session?.user?.id ?? '',
      nombre: nombreDeSesion(session),
    });
    revalidateStorefront();

    const lista = await cargarCategoriasAdmin();
    const dto = lista.find((c) => c.id === creada.id);
    return NextResponse.json(dto ?? creada, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return NextResponse.json({ error: err.message, ...err.extra }, { status: err.status });
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ error: 'Ya existe una categoría con ese nombre o dirección' }, { status: 409 });
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
      return NextResponse.json({ error: 'La categoría principal elegida no existe' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Error al crear la categoría' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!isAuthorized(session, 'MANAGE_PRODUCTS')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = updateCategorySchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        { error: firstIssue?.message || 'Revisa los datos de la categoría', fields: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const v = exigirVersion(data.baseUpdatedAt);
    if ('respuesta' in v) return v.respuesta;

    const resultado = await prisma.$transaction(async (tx) => {
      const antes = await tx.category.findUnique({
        where: { id: data.id },
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          icon: true,
          parentId: true,
          isDepartment: true,
          sortOrder: true,
          updatedAt: true,
        },
      });
      if (!antes) return { estado: 'no_existe' as const };

      const tomada = await tx.category.updateMany({
        where: { id: data.id, updatedAt: v.base },
        data: { updatedAt: new Date() },
      });
      if (tomada.count === 0) return { estado: 'cambiado' as const };

      if (data.name !== undefined && data.name.toLowerCase() !== antes.name.toLowerCase()) {
        const duplicada = await tx.category.findFirst({
          where: { id: { not: data.id }, name: { equals: data.name, mode: 'insensitive' } },
          select: { id: true },
        });
        if (duplicada) {
          throw new HttpError(409, 'Ya existe otra categoría con ese nombre');
        }
      }

      const parentIdFinal = data.parentId !== undefined ? data.parentId : antes.parentId;
      const errorJerarquia = await validarJerarquiaDosNiveles(tx, data.id, parentIdFinal ?? null);
      if (errorJerarquia) {
        throw new HttpError(400, errorJerarquia);
      }

      const updateData: Record<string, unknown> = {};
      if (data.name !== undefined) updateData.name = data.name;
      if (data.description !== undefined) updateData.description = data.description;
      if (data.icon !== undefined) updateData.icon = data.icon;
      if (data.parentId !== undefined) updateData.parentId = data.parentId;
      if (data.sortOrder !== undefined) updateData.sortOrder = data.sortOrder;

      if (data.isDepartment !== undefined) {
        updateData.isDepartment = Boolean(data.isDepartment && !parentIdFinal);
      } else if (parentIdFinal) {
        updateData.isDepartment = false;
      }

      const actual = await tx.category.update({
        where: { id: data.id },
        data: updateData,
        select: { id: true, name: true },
      });

      return { estado: 'ok' as const, antes, actual, updateData };
    });

    if (resultado.estado === 'no_existe') return respuestaNoExiste('categoría');
    if (resultado.estado === 'cambiado') {
      const lista = await cargarCategoriasAdmin();
      const actual = lista.find((c) => c.id === data.id);
      if (!actual) return respuestaNoExiste('categoría');
      return respuestaCambiado({ tipo: 'CATEGORY', id: data.id, etiqueta: 'categoría', femenino: true, actual });
    }

    revalidateStorefront();
    const cambios = clavesCambiadas(resultado.antes as unknown as Record<string, unknown>, resultado.updateData);
    if (cambios.length > 0) {
      await registrarCambio({
        session,
        request,
        recurso: `category:${data.id}`,
        tipo: 'CATEGORY',
        id: data.id,
        nombre: resultado.actual.name,
        campos: cambios.map((c) => CAMPOS_CATEGORIA[c] ?? c),
      });
    }

    const lista = await cargarCategoriasAdmin();
    const dto = lista.find((c) => c.id === data.id);
    return NextResponse.json(dto ?? resultado.actual);
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return NextResponse.json({ error: err.message, ...err.extra }, { status: err.status });
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ error: 'Ya existe una categoría con ese nombre' }, { status: 409 });
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
      return NextResponse.json({ error: 'La categoría principal elegida no existe' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Error al actualizar la categoría' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!isAuthorized(session, 'MANAGE_PRODUCTS')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'ID es requerido' }, { status: 400 });
    }

    const editores = editoresDe(`category:${id}`, session?.user?.id);
    if (editores.length > 0 && searchParams.get('forzar') !== '1') {
      return NextResponse.json(
        { error: `${editores.map((e) => e.nombre).join(' y ')} la está editando ahora mismo`, conflicto: 'en_edicion', editores },
        { status: 409 },
      );
    }

    const rawBody = await request.text().catch(() => '');
    let opciones = {
      destinoId: searchParams.get('destinoId')?.trim() || null,
      subcategoriasModo: 'promover' as 'promover' | 'mover',
      subcategoriasDestinoId: null as string | null,
    };
    if (rawBody.trim()) {
      let jsonBody: unknown;
      try {
        jsonBody = JSON.parse(rawBody);
      } catch {
        return NextResponse.json({ error: 'Cuerpo de solicitud inválido' }, { status: 400 });
      }
      const parsedBody = deleteCategorySchema.safeParse(jsonBody);
      if (!parsedBody.success) {
        return NextResponse.json({ error: parsedBody.error.issues[0]?.message || 'Opciones inválidas' }, { status: 400 });
      }
      opciones = {
        destinoId: parsedBody.data.destinoId ?? opciones.destinoId,
        subcategoriasModo: parsedBody.data.subcategoriasModo ?? 'promover',
        subcategoriasDestinoId: parsedBody.data.subcategoriasDestinoId ?? null,
      };
    }

    const resultado = await prisma.$transaction(async (tx) => {
      const cat = await tx.category.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          slug: true,
          parentId: true,
          previousSlugs: true,
          children: { select: { id: true, name: true } },
        },
      });
      if (!cat) {
        throw new HttpError(404, 'Categoría no encontrada');
      }

      const [enCatalogo, enPapelera, eliminados, promociones] = await Promise.all([
        tx.product.count({ where: { categoryId: id, deletedAt: null } }),
        tx.product.count({ where: { categoryId: id, ...EN_PAPELERA } }),
        tx.product.count({ where: { categoryId: id, ...ELIMINADOS } }),
        tx.promotion.findMany({ where: { categoryIds: { has: id } }, select: { id: true, categoryIds: true } }),
      ]);
      const subcategorias = cat.children.length;

      if (!opciones.destinoId) {
        if (enCatalogo > 0 || enPapelera > 0 || subcategorias > 0) {
          const partes: string[] = [];
          if (enCatalogo > 0) partes.push(`${enCatalogo} ${enCatalogo === 1 ? 'producto' : 'productos'} en el catálogo`);
          if (enPapelera > 0) partes.push(`${enPapelera} en la papelera`);
          if (subcategorias > 0) partes.push(`${subcategorias} ${subcategorias === 1 ? 'subcategoría' : 'subcategorías'}`);
          throw new HttpError(
            409,
            `Tiene ${partes.join(', ')}: elige a dónde moverlos para eliminarla sin perder datos`,
            { conflicto: 'tiene_dependencias', conteo: { enCatalogo, enPapelera, subcategorias, eliminados } },
          );
        }

        // Sin contenido activo ni subcategorías: si conserva histórico en ELIMINADOS de una subcategoría, pasa al padre;
        // si es categoría principal con eliminados históricos, exige elegir destino explícito.
        if (eliminados > 0) {
          if (!cat.parentId) {
            throw new HttpError(
              409,
              `Tiene ${eliminados} ${eliminados === 1 ? 'producto eliminado histórico' : 'productos eliminados históricos'}: elige una categoría destino antes de borrarla`,
              { conflicto: 'tiene_dependencias', conteo: { enCatalogo, enPapelera, subcategorias, eliminados } },
            );
          }
          await tx.product.updateMany({ where: { categoryId: id, ...ELIMINADOS }, data: { categoryId: cat.parentId } });
        }

        for (const promo of promociones) {
          await tx.promotion.update({
            where: { id: promo.id },
            data: { categoryIds: promo.categoryIds.filter((cid) => cid !== id) },
          });
        }
        await tx.articuloProveedor.updateMany({ where: { iaCategoriaId: id }, data: { iaCategoriaId: null } });
        await tx.category.delete({ where: { id } });

        return {
          fusionada: false,
          cat,
          destino: null,
          productosMovidos: eliminados,
          subcategoriasAfectadas: 0,
          promocionesAfectadas: promociones.length,
        };
      }

      if (opciones.destinoId === id) {
        throw new HttpError(400, 'La categoría destino debe ser distinta de la que vas a eliminar');
      }
      const destino = await tx.category.findUnique({
        where: { id: opciones.destinoId },
        select: { id: true, name: true, slug: true, parentId: true, previousSlugs: true },
      });
      if (!destino) {
        throw new HttpError(404, 'La categoría destino elegida no existe');
      }

      if (subcategorias > 0) {
        if (opciones.subcategoriasModo === 'mover') {
          const padreSubId = opciones.subcategoriasDestinoId || destino.id;
          if (padreSubId === id) {
            throw new HttpError(400, 'No puedes mover las subcategorías dentro de la categoría que estás eliminando');
          }
          const padreSub = await tx.category.findUnique({
            where: { id: padreSubId },
            select: { id: true, name: true, parentId: true },
          });
          if (!padreSub) {
            throw new HttpError(404, 'La categoría destino para las subcategorías no existe');
          }
          if (padreSub.parentId !== null) {
            throw new HttpError(
              400,
              `"${padreSub.name}" ya es una subcategoría. Solo puedes mover subcategorías dentro de una categoría principal.`,
            );
          }
          await tx.category.updateMany({
            where: { parentId: id },
            data: { parentId: padreSub.id, isDepartment: false },
          });
        } else {
          await tx.category.updateMany({
            where: { parentId: id },
            data: { parentId: null },
          });
        }
      }

      const movidos = await tx.product.updateMany({
        where: { categoryId: id },
        data: { categoryId: destino.id },
      });

      for (const promo of promociones) {
        const nuevosIds = [...new Set(promo.categoryIds.map((cid) => (cid === id ? destino.id : cid)))];
        await tx.promotion.update({
          where: { id: promo.id },
          data: { categoryIds: nuevosIds },
        });
      }

      await tx.articuloProveedor.updateMany({
        where: { iaCategoriaId: id },
        data: { iaCategoriaId: destino.id },
      });

      const slugsHeredados = [cat.slug, ...(cat.previousSlugs ?? [])].filter((s) => s && s !== destino.slug);
      const nuevosPreviousSlugs = [...new Set([...(destino.previousSlugs ?? []), ...slugsHeredados])];
      if (nuevosPreviousSlugs.length > (destino.previousSlugs?.length ?? 0)) {
        await tx.category.update({
          where: { id: destino.id },
          data: { previousSlugs: nuevosPreviousSlugs },
        });
      }

      await tx.category.delete({ where: { id } });

      return {
        fusionada: true,
        cat,
        destino,
        productosMovidos: movidos.count,
        subcategoriasAfectadas: subcategorias,
        promocionesAfectadas: promociones.length,
      };
    });

    invalidarCacheDireccionesCategorias();
    revalidateStorefront();
    publicarRecursoCambiado(`category:${id}`, 'eliminado', {
      id: session?.user?.id ?? '',
      nombre: nombreDeSesion(session),
    });

    await registrarAccionAdmin(
      session,
      resultado.fusionada ? 'CATEGORY_MERGED' : 'CATEGORY_DELETED',
      { type: 'CATEGORY', id: resultado.cat.id },
      {
        nombre: resultado.cat.name,
        slug: resultado.cat.slug,
        ...(resultado.destino ? { destinoId: resultado.destino.id, destinoNombre: resultado.destino.name } : {}),
        productosMovidos: resultado.productosMovidos,
        subcategoriasAfectadas: resultado.subcategoriasAfectadas,
        promocionesAfectadas: resultado.promocionesAfectadas,
      },
      request,
    );

    return NextResponse.json({
      message: resultado.fusionada
        ? `Categoría fusionada en "${resultado.destino?.name}" y eliminada`
        : 'Categoría eliminada exitosamente',
      fusionada: resultado.fusionada,
      productosMovidos: resultado.productosMovidos,
    });
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      return NextResponse.json({ error: err.message, ...err.extra }, { status: err.status });
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
      return NextResponse.json({ error: 'Categoría no encontrada' }, { status: 404 });
    }
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
      return NextResponse.json({ error: 'Tiene dependencias activas: elige a dónde moverlas antes de eliminarla' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Error al eliminar la categoría' }, { status: 500 });
  }
}
