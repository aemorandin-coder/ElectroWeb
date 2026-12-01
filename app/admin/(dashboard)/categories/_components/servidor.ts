// G-79: datos de servidor para las páginas de nueva y editar categoría. Solo servidor.
import { cargarCategoriasAdmin } from '@/lib/categorias/arbol';
import type { AdminCategoryDTO } from '@/lib/dto/category';

export interface CategoriaRaizOpcion {
  id: string;
  name: string;
  slug: string;
  isDepartment: boolean;
  sortOrder: number;
}

function aRaizOpcion(c: AdminCategoryDTO): CategoriaRaizOpcion {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    isDepartment: c.isDepartment,
    sortOrder: c.sortOrder,
  };
}

export async function cargarDatosNuevaCategoria(padreId?: string): Promise<{
  raices: CategoriaRaizOpcion[];
  padreInicial: string | null;
}> {
  const todas = await cargarCategoriasAdmin();
  const raices = todas.filter((c) => c.parentId === null).map(aRaizOpcion);
  const padreInicial = padreId && raices.some((r) => r.id === padreId) ? padreId : null;
  return { raices, padreInicial };
}

export async function cargarDatosEditarCategoria(id: string): Promise<{
  categoria: AdminCategoryDTO;
  raices: CategoriaRaizOpcion[];
  todas: AdminCategoryDTO[];
} | null> {
  const todas = await cargarCategoriasAdmin();
  const categoria = todas.find((c) => c.id === id);
  if (!categoria) return null;
  const raices = todas.filter((c) => c.parentId === null && c.id !== id).map(aRaizOpcion);
  return { categoria, raices, todas };
}
