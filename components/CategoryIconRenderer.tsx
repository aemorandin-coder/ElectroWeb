import { createElement } from 'react';
import { getAutoIcon, getCategoryIcon } from '@/lib/category-icons';

interface Props {
  iconName: string | null | undefined;
  /** G-79: cuando la categoría no eligió ícono manual, lo deduce del nombre antes de caer en "Otros" */
  categoryName?: string | null;
  className?: string;
}

/**
 * El ícono de una categoría por el nombre que guarda: del pack ("IconoConsola") o de antes ("GiGameConsole").
 * C-189: solo íconos del pack propio, sin cargar ninguna librería. Ya no necesita el navegador: en un Server Component
 * se dibuja en el servidor. Si no tiene ícono manual pero recibe `categoryName`, usa `getAutoIcon(categoryName)`.
 */
export default function CategoryIconRenderer({ iconName, categoryName, className }: Props) {
  // createElement: el ícono se elige en cada render (C-111, regla static-components)
  const resolved = iconName || (categoryName ? getAutoIcon(categoryName) : null);
  return createElement(getCategoryIcon(resolved), { className });
}
