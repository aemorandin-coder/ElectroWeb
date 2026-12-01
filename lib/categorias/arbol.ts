// Capa única de dominio y consultas de árbol de Categorías (G-79). Solo servidor.
// Centraliza: jerarquía estricta de 2 niveles, expansión de IDs padre→hijos, y conteos reales del panel.

import { cache } from 'react';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { ELIMINADOS, EN_PAPELERA } from '@/lib/papelera';
import type { AdminCategoryDTO } from '@/lib/dto/category';
import { ordenarCategoriasLista } from '@/lib/validations/category';

type Tx = Prisma.TransactionClient;

export interface NodoCategoriaArbol {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  parentId: string | null;
  isDepartment: boolean;
  sortOrder: number;
  updatedAt: Date;
}

/** Mapa completo de categorías en una sola consulta ligera, cacheado por petición. */
export const getCategoriasArbol = cache(async (): Promise<NodoCategoriaArbol[]> => {
  return prisma.category.findMany({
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
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
});

/**
 * Expande una lista de IDs de categoría agregando los IDs de todas sus subcategorías directas.
 * Sirve para promociones, filtros del catálogo, Open Graph y filtros de productos en el panel.
 */
export async function expandirCategoryIds(ids: readonly string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const arbol = await getCategoriasArbol();
  const hijosPorPadre = new Map<string, string[]>();
  for (const c of arbol) {
    if (c.parentId) {
      const lista = hijosPorPadre.get(c.parentId) ?? [];
      lista.push(c.id);
      hijosPorPadre.set(c.parentId, lista);
    }
  }
  const resultado = new Set<string>();
  for (const id of ids) {
    resultado.add(id);
    const hijos = hijosPorPadre.get(id);
    if (hijos) {
      for (const h of hijos) resultado.add(h);
    }
  }
  return [...resultado];
}

/**
 * Valida dentro de una transacción la invariante estricta de máximo 2 niveles:
 * - Solo una categoría raíz (`parentId === null`) puede elegirse como padre.
 * - Si la categoría que se edita (`id`) ya tiene subcategorías, no puede pasar a ser subcategoría de otra.
 * Devuelve un mensaje de error legible para HTTP 400 o `null` si es válida.
 */
export async function validarJerarquiaDosNiveles(
  tx: Tx,
  id: string | null,
  parentId: string | null,
): Promise<string | null> {
  if (!parentId) return null;
  if (id && parentId === id) {
    return 'Una categoría no puede ir dentro de sí misma';
  }
  const padre = await tx.category.findUnique({
    where: { id: parentId },
    select: { id: true, name: true, parentId: true },
  });
  if (!padre) {
    return 'La categoría principal elegida no existe';
  }
  if (padre.parentId !== null) {
    return `"${padre.name}" ya es una subcategoría. Solo se permiten 2 niveles (categoría principal → subcategoría).`;
  }
  if (id) {
    const hijosActuales = await tx.category.count({ where: { parentId: id } });
    if (hijosActuales > 0) {
      return 'Esta categoría tiene subcategorías: muévelas antes de convertirla en subcategoría';
    }
  }
  return null;
}

/** Carga todas las categorías para el panel administrativo con conteos desglosados y promociones asociadas. */
export async function cargarCategoriasAdmin(db: Tx | typeof prisma = prisma): Promise<AdminCategoryDTO[]> {
  const [categorias, publicadosRaw, borradoresRaw, archivadosRaw, papeleraRaw, eliminadosRaw, promos] = await Promise.all([
    db.category.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        icon: true,
        parentId: true,
        isDepartment: true,
        sortOrder: true,
        previousSlugs: true,
        updatedAt: true,
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    }),
    db.product.groupBy({ by: ['categoryId'], where: { deletedAt: null, status: 'PUBLISHED' }, _count: { categoryId: true } }),
    db.product.groupBy({ by: ['categoryId'], where: { deletedAt: null, status: 'DRAFT' }, _count: { categoryId: true } }),
    db.product.groupBy({ by: ['categoryId'], where: { deletedAt: null, status: 'ARCHIVED' }, _count: { categoryId: true } }),
    db.product.groupBy({ by: ['categoryId'], where: { ...EN_PAPELERA }, _count: { categoryId: true } }),
    db.product.groupBy({ by: ['categoryId'], where: { ...ELIMINADOS }, _count: { categoryId: true } }),
    db.promotion.findMany({ where: { scope: 'CATEGORY' }, select: { categoryIds: true } }),
  ]);

  const toMap = (rows: Array<{ categoryId: string; _count: { categoryId: number } }>) =>
    new Map(rows.map((r) => [r.categoryId, r._count.categoryId]));

  const pubMap = toMap(publicadosRaw);
  const borMap = toMap(borradoresRaw);
  const arcMap = toMap(archivadosRaw);
  const papMap = toMap(papeleraRaw);
  const eliMap = toMap(eliminadosRaw);

  const hijosPorPadre = new Map<string, string[]>();
  for (const c of categorias) {
    if (c.parentId) {
      const lista = hijosPorPadre.get(c.parentId) ?? [];
      lista.push(c.id);
      hijosPorPadre.set(c.parentId, lista);
    }
  }

  const promosPorCat = new Map<string, number>();
  for (const p of promos) {
    for (const cid of p.categoryIds) {
      promosPorCat.set(cid, (promosPorCat.get(cid) ?? 0) + 1);
    }
  }

  const listado: AdminCategoryDTO[] = categorias.map((c) => {
    const publicados = pubMap.get(c.id) ?? 0;
    const borradores = borMap.get(c.id) ?? 0;
    const archivados = arcMap.get(c.id) ?? 0;
    const papelera = papMap.get(c.id) ?? 0;
    const eliminados = eliMap.get(c.id) ?? 0;
    const directo = publicados + borradores + archivados;
    const hijos = hijosPorPadre.get(c.id) ?? [];

    let publicadosHijas = 0;
    let totalHijas = 0;
    for (const hid of hijos) {
      publicadosHijas += pubMap.get(hid) ?? 0;
      totalHijas += (pubMap.get(hid) ?? 0) + (borMap.get(hid) ?? 0) + (arcMap.get(hid) ?? 0);
    }

    return {
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description ?? null,
      icon: c.icon ?? null,
      parentId: c.parentId ?? null,
      isDepartment: Boolean(c.isDepartment),
      sortOrder: c.sortOrder ?? 0,
      updatedAt: c.updatedAt.toISOString(),
      previousSlugs: c.previousSlugs ?? [],
      promocionesCount: promosPorCat.get(c.id) ?? 0,
      // Mantiene compatibilidad de _count.products con selectores (ProductWizard, Productos, Promociones, etc.)
      _count: { products: directo },
      conteo: {
        publicados,
        borradores,
        archivados,
        papelera,
        eliminados,
        directo,
        publicadosConHijas: publicados + publicadosHijas,
        totalConHijas: directo + totalHijas,
        subcategorias: hijos.length,
      },
    };
  });

  return ordenarCategoriasLista(listado);
}
