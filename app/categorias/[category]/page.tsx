import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import ProductosPage, { generateMetadata as productosMetadata } from '@/app/productos/page';
import { prisma } from '@/lib/prisma';

type PageProps = {
  params: Promise<{ category: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const SLUG_VALIDO = /^[a-z0-9-]{1,80}$/;

/** Los filtros de la URL, con la categoría de la ruta fija. */
async function withCategory({ params, searchParams }: PageProps) {
  const [{ category }, raw] = await Promise.all([params, searchParams]);
  return { ...raw, category };
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { category } = await props.params;
  if (!SLUG_VALIDO.test(category)) {
    return { title: 'Categoría no encontrada', robots: { index: false, follow: false } };
  }
  const exists = await prisma.category.findUnique({ where: { slug: category }, select: { id: true } });
  if (!exists) {
    return { title: 'Categoría no encontrada', robots: { index: false, follow: false } };
  }
  return productosMetadata({ searchParams: withCategory(props) });
}

/**
 * Categoría (C-32 / G-79): el mismo catálogo de /productos filtrado por la categoría.
 * Si el slug fue absorbido al fusionar categorías, responde con redirección 308 permanente hacia el destino.
 */
export default async function CategoryDetailPage(props: PageProps) {
  const { category } = await props.params;
  if (!SLUG_VALIDO.test(category)) notFound();

  const exists = await prisma.category.findUnique({ where: { slug: category }, select: { id: true } });
  if (!exists) {
    const fusionada = await prisma.category.findFirst({
      where: { previousSlugs: { has: category } },
      select: { slug: true },
      orderBy: { updatedAt: 'desc' },
    });
    if (fusionada) permanentRedirect(`/categorias/${fusionada.slug}`);
    notFound();
  }

  return ProductosPage({ searchParams: withCategory(props) });
}
