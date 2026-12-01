import type { Metadata } from 'next';
import Link from 'next/link';
import { IconoCuadricula } from '@/components/iconos';
import Footer from '@/components/Footer';
import PublicHeader from '@/components/public/PublicHeader';
import Container from '@/components/ui/Container';
import PageHeader, { PageHeaderChip } from '@/components/ui/PageHeader';
import { prisma } from '@/lib/prisma';
import { getRubros, rubrosEnPalabras, visibleProducts } from '@/lib/queries/home';
import { compartirPagina } from '@/lib/og/datos';
import { ordenarCategoriasLista } from '@/lib/validations/category';
import CategoriasClient, { type PublicCategoryCard } from './CategoriasClient';

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const rubros = rubrosEnPalabras(await getRubros());
  return {
    title: 'Categorías',
    description: `Explora nuestras categorías de ${rubros}, con precios en dólares y bolívares y envíos a toda Venezuela.`,
    ...(await compartirPagina('categorias', '/categorias')),
  };
}

export default async function CategoriasPage() {
  const [rawCategories, counts] = await Promise.all([
    prisma.category.findMany({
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
  const hijosPorPadre = new Map<string, typeof rawCategories>();
  for (const cat of rawCategories) {
    if (cat.parentId) {
      hijosPorPadre.set(cat.parentId, [...(hijosPorPadre.get(cat.parentId) ?? []), cat]);
    }
  }

  // G-79 (A1 + A5): solo se muestran categorías con >= 1 producto visible (sumando subcategorías directas)
  const construirTarjetas = (soloDepartamentos: boolean): PublicCategoryCard[] =>
    ordenarCategoriasLista(
      rawCategories
        .filter((c) => c.parentId === null && c.isDepartment === soloDepartamentos)
        .map((c) => {
          const hijos = ordenarCategoriasLista(
            (hijosPorPadre.get(c.id) ?? [])
              .map((h) => ({
                id: h.id,
                name: h.name,
                slug: h.slug,
                icon: h.icon,
                sortOrder: h.sortOrder,
                count: countMap.get(h.id) ?? 0,
                productCount: countMap.get(h.id) ?? 0,
              }))
              .filter((h) => h.count > 0),
          ).map(({ id, name, slug, icon, count }) => ({ id, name, slug, icon, count }));
          const count = (countMap.get(c.id) ?? 0) + hijos.reduce((s, h) => s + h.count, 0);
          return {
            id: c.id,
            name: c.name,
            slug: c.slug,
            description: c.description,
            icon: c.icon,
            isDepartment: c.isDepartment,
            sortOrder: c.sortOrder,
            count,
            productCount: count,
            hijos,
          };
        })
        .filter((c) => c.count > 0),
    ).map(({ id, name, slug, description, icon, isDepartment, count, hijos }) => ({
      id,
      name,
      slug,
      description,
      icon,
      isDepartment,
      count,
      hijos,
    }));

  const departamentos = construirTarjetas(true);
  const categorias = construirTarjetas(false);
  const totalSecciones = departamentos.length + categorias.length;
  const totalProducts = counts.reduce((sum, c) => sum + c._count.categoryId, 0);

  return (
    <div className="min-h-dvh bg-surface">
      <PublicHeader />

      <main>
        <PageHeader
          breadcrumbs={[{ label: 'Categorías' }]}
          icon={<IconoCuadricula />}
          eyebrow="Catálogo"
          title="Categorías"
          description="Elige una sección para ver sus productos con filtros, precios y disponibilidad."
          meta={
            <>
              <PageHeaderChip>{totalSecciones} {totalSecciones === 1 ? 'categoría' : 'categorías'}</PageHeaderChip>
              <PageHeaderChip>{totalProducts} {totalProducts === 1 ? 'producto' : 'productos'}</PageHeaderChip>
            </>
          }
        />

        <Container className="py-6 lg:py-10">
          <CategoriasClient departamentos={departamentos} categories={categorias} />

          <section
            aria-labelledby="solicitar-title"
            className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl bg-brand-700 p-5 text-white sm:flex-row sm:items-center lg:p-6"
          >
            <div>
              <h2 id="solicitar-title" className="text-lg font-bold lg:text-xl">¿No encuentras lo que buscas?</h2>
              <p className="mt-1 text-sm text-white/90">Dinos qué producto necesitas y te lo conseguimos al mejor precio.</p>
            </div>
            <Link
              href="/solicitar-producto"
              className="inline-flex h-11 shrink-0 items-center rounded-lg bg-white px-5 text-sm font-semibold text-brand-700 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Solicitar un producto
            </Link>
          </section>
        </Container>
      </main>

      <Footer />
    </div>
  );
}
