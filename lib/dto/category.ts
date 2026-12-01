// DTO de categoría: lista blanca para respuestas públicas y vista operativa del panel (G-79).
// Nunca expone campos heredados sin uso en tienda (`color`, `image`) ni timestamps crudos al público.

import type { Category } from '@prisma/client';

/** Respuesta pública segura de GET /api/categories (sin sesión de panel). */
export interface PublicCategoryDTO {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  parentId: string | null;
  isDepartment: boolean;
  sortOrder: number;
  _count: { products: number };
}

export interface CategoryConteoAdmin {
  publicados: number;
  borradores: number;
  archivados: number;
  papelera: number;
  eliminados: number;
  /** Productos directos con deletedAt: null (compatibilidad con _count.products) */
  directo: number;
  /** Productos publicados visibles sumando esta categoría y sus subcategorías */
  publicadosConHijas: number;
  /** Todos los productos activos/borrador/archivados sumando subcategorías */
  totalConHijas: number;
  subcategorias: number;
}

/** Respuesta completa del panel administrativo (requiere MANAGE_PRODUCTS / MANAGE_CONTENT). */
export interface AdminCategoryDTO extends PublicCategoryDTO {
  updatedAt: string;
  previousSlugs: string[];
  promocionesCount: number;
  conteo: CategoryConteoAdmin;
}

export type CategoryPrismaPublic = Pick<
  Category,
  'id' | 'name' | 'slug' | 'description' | 'icon' | 'parentId' | 'isDepartment' | 'sortOrder'
>;

export function toPublicCategoryDTO(cat: CategoryPrismaPublic, productCount: number): PublicCategoryDTO {
  return {
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    description: cat.description ?? null,
    icon: cat.icon ?? null,
    parentId: cat.parentId ?? null,
    isDepartment: Boolean(cat.isDepartment),
    sortOrder: cat.sortOrder ?? 0,
    _count: { products: productCount },
  };
}
