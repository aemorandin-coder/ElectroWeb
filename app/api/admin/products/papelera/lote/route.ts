import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isAuthorized } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { registrarAccionAdmin } from '@/lib/audit-log';
import { nombreDeSesion } from '@/lib/edicion/servidor';
import { editoresDe } from '@/lib/realtime/presencia';
import { publicarRecursoCambiado } from '@/lib/realtime/bus';
import { revalidateStorefront } from '@/lib/revalidate-storefront';
import { fechaDePublicacion } from '@/lib/productos/publicacion';

const MAX_LOTE = 500;

/**
 * POST /api/admin/products/papelera/lote (G-78)
 * Reemplaza los bucles N+1 del navegador al mover varios productos a la papelera o restaurarlos.
 */
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!isAuthorized(session, 'MANAGE_PRODUCTS')) {
    return NextResponse.json({ error: 'No autorizado' }, { status: session ? 403 : 401 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 });

  const accion = body.accion === 'mover' || body.accion === 'restaurar' ? body.accion : null;
  if (!accion) return NextResponse.json({ error: 'Acción inválida: usa "mover" o "restaurar"' }, { status: 400 });

  const ids = Array.isArray(body.ids)
    ? [...new Set(body.ids.filter((x): x is string => typeof x === 'string' && x.trim().length > 0))]
    : [];
  if (ids.length === 0 || ids.length > MAX_LOTE) {
    return NextResponse.json({ error: `Envía entre 1 y ${MAX_LOTE} productos` }, { status: 400 });
  }

  const quien = { id: session!.user.id, nombre: nombreDeSesion(session) };

  if (accion === 'mover') {
    const forzar = body.forzar === true;
    if (!forzar) {
      const enEdicion: Array<{ id: string; editores: string[] }> = [];
      for (const id of ids) {
        const editores = editoresDe(`product:${id}`, quien.id);
        if (editores.length > 0) enEdicion.push({ id, editores: editores.map((e) => e.nombre) });
      }
      if (enEdicion.length > 0) {
        return NextResponse.json({
          error: 'Hay productos que otro administrador está editando ahora mismo',
          conflicto: 'en_edicion',
          enEdicion,
        }, { status: 409 });
      }
    }

    const productos = await prisma.product.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: { id: true, name: true, sku: true, status: true },
    });
    if (productos.length === 0) {
      return NextResponse.json({ movidos: 0, ids: [] });
    }

    const ahora = new Date();
    const movidosIds: string[] = [];
    await prisma.$transaction(async (tx) => {
      for (const p of productos) {
        const res = await tx.product.updateMany({
          where: { id: p.id, deletedAt: null },
          data: { status: 'ARCHIVED', deletedAt: ahora, deletedById: quien.id, statusAntesDePapelera: p.status },
        });
        if (res.count > 0) movidosIds.push(p.id);
      }
    }, { timeout: 20_000 });

    if (movidosIds.length > 0) {
      revalidateStorefront();
      await registrarAccionAdmin(session, 'PRODUCT_TRASHED', { type: 'PRODUCT', id: movidosIds.length === 1 ? movidosIds[0] : undefined }, {
        origen: 'Acción en lote',
        cantidad: movidosIds.length,
        skus: productos.filter((p) => movidosIds.includes(p.id)).slice(0, 30).map((p) => p.sku),
      }, request);
      for (const pid of movidosIds.slice(0, 100)) {
        publicarRecursoCambiado(`product:${pid}`, 'papelera', quien);
      }
    }

    return NextResponse.json({ movidos: movidosIds.length, ids: movidosIds });
  }

  // Restaurar desde la papelera (no recupera eliminados con ventas; eso va uno por uno con permiso de dueño)
  const enPapelera = await prisma.product.findMany({
    where: { id: { in: ids }, deletedAt: { not: null }, eliminadoAt: null },
    select: { id: true, name: true, sku: true, statusAntesDePapelera: true, publishedAt: true },
  });
  if (enPapelera.length === 0) {
    return NextResponse.json({ restaurados: 0, ids: [] });
  }

  const restauradosIds: string[] = [];
  await prisma.$transaction(async (tx) => {
    for (const p of enPapelera) {
      const estado = p.statusAntesDePapelera ?? 'DRAFT';
      const res = await tx.product.updateMany({
        where: { id: p.id, deletedAt: { not: null }, eliminadoAt: null },
        data: {
          status: estado,
          deletedAt: null,
          deletedById: null,
          statusAntesDePapelera: null,
          ...fechaDePublicacion(estado, p.publishedAt),
        },
      });
      if (res.count > 0) restauradosIds.push(p.id);
    }
  }, { timeout: 20_000 });

  if (restauradosIds.length > 0) {
    revalidateStorefront();
    await registrarAccionAdmin(session, 'PRODUCT_RESTORED', { type: 'PRODUCT', id: restauradosIds.length === 1 ? restauradosIds[0] : undefined }, {
      origen: 'Acción en lote',
      cantidad: restauradosIds.length,
      skus: enPapelera.filter((p) => restauradosIds.includes(p.id)).slice(0, 30).map((p) => p.sku),
    }, request);
    for (const pid of restauradosIds.slice(0, 100)) {
      publicarRecursoCambiado(`product:${pid}`, 'restaurado', quien);
    }
  }

  return NextResponse.json({ restaurados: restauradosIds.length, ids: restauradosIds });
}
