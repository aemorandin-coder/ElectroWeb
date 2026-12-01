import ProductWizard from '../_components/ProductWizard';

export default async function NewProductPage({
  searchParams,
}: {
  searchParams: Promise<{ categoria?: string }>;
}) {
  const { categoria } = await searchParams;
  const initialCategoryId =
    typeof categoria === 'string' && categoria.trim() ? categoria.trim() : undefined;
  return <ProductWizard initialCategoryId={initialCategoryId} />;
}
