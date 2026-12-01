// G-79: reglas y esquemas de validación compartidos de Categorías (cliente y servidor, sin Prisma).
import { z } from '@/lib/zod';
import { getCategoryIconOption } from '@/lib/category-icons';

/** Normaliza texto eliminando tildes y pasando a minúsculas para búsquedas sin acentos. */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Convierte un nombre en slug URL limpio (`/categorias/<slug>`). */
export function toSlugCategoria(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * Orden compartido de categorías (G-79): primero las que tienen `sortOrder > 0` ascendente,
 * después automático (`sortOrder === 0`) por cantidad de productos (si está disponible) y nombre.
 */
export function ordenarCategoriasLista<
  T extends { sortOrder?: number | null; productCount?: number; name: string },
>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const oa = a.sortOrder && a.sortOrder > 0 ? a.sortOrder : Number.MAX_SAFE_INTEGER;
    const ob = b.sortOrder && b.sortOrder > 0 ? b.sortOrder : Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    if (a.productCount !== undefined && b.productCount !== undefined && a.productCount !== b.productCount) {
      return b.productCount - a.productCount;
    }
    return a.name.localeCompare(b.name, 'es');
  });
}

const iconField = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v, ctx) => {
    if (v === undefined) return undefined;
    const limpio = typeof v === 'string' ? v.trim() : '';
    if (!limpio) return null;
    const opcion = getCategoryIconOption(limpio);
    if (!opcion) {
      ctx.addIssue({ code: 'custom', message: 'El ícono elegido no forma parte del catálogo de la tienda' });
      return z.NEVER;
    }
    return opcion.name;
  });

const parentIdField = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    const limpio = typeof v === 'string' ? v.trim() : '';
    return limpio || null;
  })
  .refine((v) => v === undefined || v === null || (v.length >= 2 && v.length <= 40), {
    message: 'Categoría principal inválida',
  });

const descriptionField = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v, ctx) => {
    if (v === undefined) return undefined;
    const limpio = typeof v === 'string' ? v.trim() : '';
    if (limpio.length > 300) {
      ctx.addIssue({ code: 'custom', message: 'La descripción no puede pasar de 300 caracteres' });
      return z.NEVER;
    }
    return limpio || null;
  });

const sortOrderField = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((v, ctx) => {
    if (v === undefined) return undefined;
    if (v === null || v === '') return 0;
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isInteger(n) || n < 0 || n > 9999) {
      ctx.addIssue({ code: 'custom', message: 'El orden debe ser un número entero entre 0 y 9999' });
      return z.NEVER;
    }
    return n;
  });

const nameField = z
  .string()
  .transform((v) => v.trim())
  .refine((v) => v.length >= 2 && v.length <= 60, 'El nombre debe tener entre 2 y 60 caracteres')
  .refine((v) => Boolean(toSlugCategoria(v)), 'El nombre debe incluir letras o números para formar la dirección');

export const createCategorySchema = z.object({
  name: nameField,
  description: descriptionField,
  icon: iconField,
  parentId: parentIdField,
  isDepartment: z.boolean().optional().default(false),
  sortOrder: sortOrderField,
});

export const updateCategorySchema = z.object({
  id: z.string().trim().min(1, 'ID es requerido').max(40),
  baseUpdatedAt: z.unknown().optional(),
  name: nameField.optional(),
  description: descriptionField,
  icon: iconField,
  parentId: parentIdField,
  isDepartment: z.boolean().optional(),
  sortOrder: sortOrderField,
});

export const deleteCategorySchema = z.object({
  destinoId: z.string().trim().min(1).max(40).nullable().optional(),
  subcategoriasModo: z.enum(['promover', 'mover']).optional(),
  subcategoriasDestinoId: z.string().trim().min(1).max(40).nullable().optional(),
});

export const reorderCategoriesSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        sortOrder: z.number().int().min(0).max(9999),
      }),
    )
    .min(1, 'Envía al menos una categoría para ordenar')
    .max(500),
});
