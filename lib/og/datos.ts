// Qué dice cada imagen para compartir (C-178) y su versión. Solo en el servidor.
// El precio, la oferta y el "Desde" salen de las mismas piezas que la tarjeta de la tienda (getProductBySlug con
// conOfertas, hasPriceRange y formatUSD): la imagen nunca dice otra cosa que la página.
// La versión va en la dirección (?v=): si cambia lo que se ve, cambia la dirección y WhatsApp y Facebook la vuelven a pedir.

import type { Metadata } from 'next';
import { createHash } from 'node:crypto';
import { cache, type ReactElement } from 'react';
import { hasPriceRange } from '@/components/ui/productCardData';
import { formatUSD } from '@/lib/currency';
import { getPlatform } from '@/lib/digital-catalog';
import type { PublicProduct } from '@/lib/dto/product';
import { prisma } from '@/lib/prisma';
import { categoryText, getCategorySummary, type CategorySummary } from '@/lib/queries/catalog';
import { getCategoriasArbol } from '@/lib/categorias/arbol';
import { visibleProducts } from '@/lib/queries/home';
import { ordenarCategoriasLista } from '@/lib/validations/category';
import { getProductBySlug } from '@/lib/queries/product';
import { fotosDeRegalos } from '@/lib/queries/regalos';
import { absoluteUrl, plainText, siteUrl } from '@/lib/seo';
import { getPublicSettings } from '@/lib/site-settings';
import { leerSubida as leerFoto } from '@/lib/subidas';
import { cargarMarca, prepararFoto } from './imagen';
import { ALTO, ANCHO, TarjetaPagina, TarjetaProducto, TarjetaVitrina, type DatosProducto } from './tarjetas';
import { getSorteoVigente } from '@/lib/sorteo/servidor';
import { getRubros, rubrosEnPalabras } from '@/lib/queries/home';

/** Se sube cuando cambia el diseño: todas las direcciones cambian y las redes piden las imágenes nuevas */
// C-243: '2', los colores del kit de marca (la de noche, en el azul oscuro del logo)
const DISENO = '2';
/** Lado de cada foto del mosaico (TarjetaVitrina, estilo oscuro): (630 − 2 × 36 − 12) / 2 */
const LADO_MOSAICO = 273;
const LADO_PRODUCTO = ALTO;

// C-281 (F-08): 'curso', la portada del curso con su precio (antes /cursos/<slug> compartía la imagen de la portada)
export type TipoTarjeta = 'producto' | 'categoria' | 'pagina' | 'curso';

/** Las páginas que tienen imagen propia. Solo estas: nadie puede pedir una imagen con un texto inventado */
export const PAGINAS = ['inicio', 'productos', 'categorias', 'servicios', 'cursos', 'gift-cards', 'ideas-para-regalar', 'contacto', 'cotizacion', 'solicitar-producto', 'terminos', 'privacidad', 'sorteo', 'canjear-gift-card'] as const;
export type PaginaCompartida = (typeof PAGINAS)[number];
export const esPagina = (valor: string): valor is PaginaCompartida => (PAGINAS as readonly string[]).includes(valor);

const version = (...partes: Array<string | number | null | undefined>) =>
  createHash('sha1').update([DISENO, ...partes].map((p) => String(p ?? '')).join('\u0000')).digest('hex').slice(0, 10);

// ---------- Producto

/** "STEAM CARD (SALDO)" → "STEAM CARD": la tienda no usa "saldo" (decisión del 16/10; el producto no cambia) */
export const nombreParaCompartir = (nombre: string) => nombre.replace(/\s*\(\s*saldo\s*\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();

function datosDeProducto(p: PublicProduct): Omit<DatosProducto, 'foto'> {
  const oferta = p.compareAtPriceUSD !== null && p.compareAtPriceUSD > p.priceUSD;
  const digital = p.productType === 'DIGITAL';
  return {
    nombre: nombreParaCompartir(p.name),
    precio: formatUSD(p.priceUSD),
    desde: hasPriceRange(p),
    antes: oferta ? formatUSD(p.compareAtPriceUSD as number) : null,
    ahorro: oferta ? `Ahorra ${formatUSD((p.compareAtPriceUSD as number) - p.priceUSD)}` : null,
    condicion: digital ? 'Entrega digital' : p.condition?.badge ?? 'Nuevo',
    detalle: digital ? getPlatform(p.digitalPlatform)?.label ?? p.category.name : p.category.name,
  };
}

const fotoPrincipal = (p: Pick<PublicProduct, 'mainImage' | 'images'>) => p.mainImage || p.images[0] || null;

export function versionDeProducto(p: PublicProduct): string {
  const d = datosDeProducto(p);
  return version('producto', p.slug, d.nombre, d.precio, d.desde ? 1 : 0, d.antes, d.condicion, d.detalle, fotoPrincipal(p));
}

// ---------- Categoría

export const versionDeCategoria = (
  c: Pick<CategorySummary, 'slug' | 'name' | 'description' | 'brands'>,
  fotos: string[],
  deliveryEnabled = false,
) => version('categoria', c.slug, c.name, c.description ?? '', ...c.brands, deliveryEnabled ? 1 : 0, ...fotos);

// ---------- Páginas

interface ContenidoPagina {
  titulo: string;
  /** Frase corta y destacada bajo el título (solo la portada) */
  lema?: string | null;
  bajada: string | null;
  /** De dónde salen las fotos del mosaico; sin fotos, la tarjeta lleva el ícono de la marca. 'regalos': el primero de cada
   *  tramo de Ideas para regalar (C-190), los mismos que abren la página */
  fotos: 'destacados' | 'recientes' | 'regalos' | null;
}

const listaEs = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}` : items[0] ?? '');

/** Las categorías principales con más productos a la vista (agrupando hijas y departamentos), para decir qué vende la tienda */
const categoriasPrincipales = cache(async (cuantas: number): Promise<string[]> => {
  const [filas, arbol] = await Promise.all([
    prisma.product.groupBy({ by: ['categoryId'], where: await visibleProducts(), _count: { categoryId: true } }),
    getCategoriasArbol(),
  ]);
  const porId = new Map(arbol.map((c) => [c.id, c]));
  const porRaiz = new Map<string, number>();
  for (const f of filas) {
    const cat = porId.get(f.categoryId);
    if (!cat) continue;
    const raizId = cat.parentId ?? cat.id;
    porRaiz.set(raizId, (porRaiz.get(raizId) ?? 0) + f._count.categoryId);
  }
  const candidatas = [...porRaiz.entries()]
    .map(([id, productCount]) => {
      const cat = porId.get(id);
      return cat ? { name: cat.name, sortOrder: cat.sortOrder, productCount } : null;
    })
    .filter((c): c is { name: string; sortOrder: number; productCount: number } => Boolean(c));
  return ordenarCategoriasLista(candidatas).slice(0, cuantas).map((c) => c.name);
});

const FIJAS: Record<Exclude<PaginaCompartida, 'inicio' | 'productos' | 'categorias' | 'servicios' | 'cursos' | 'sorteo'>, ContenidoPagina> = {
  'gift-cards': { titulo: 'Gift Cards', bajada: 'Elige el diseño y el monto. Llega al correo de quien la recibe.', fotos: null },
  // C-190: el mismo texto todo el año (con el tema navideño la página cambia de adorno, no de título)
  'ideas-para-regalar': { titulo: 'Ideas para regalar', bajada: 'Regalos por presupuesto: hasta $20, de $20 a $50 y más de $50.', fotos: 'regalos' },
  contacto: { titulo: 'Contacto', bajada: 'WhatsApp, teléfono, correo, dirección y horario de la tienda.', fotos: null },
  cotizacion: { titulo: 'Cotizaciones para empresas', bajada: 'Pide un presupuesto formal para tu empresa o institución.', fotos: null },
  'solicitar-producto': { titulo: 'Solicitar un producto', bajada: '¿No encuentras lo que buscas? Cuéntanos qué necesitas.', fotos: null },
  terminos: { titulo: 'Términos y condiciones', bajada: null, fotos: null },
  privacidad: { titulo: 'Política de privacidad', bajada: null, fotos: null },
  // C-281 (F-08): el enlace que se manda con el regalo
  'canjear-gift-card': { titulo: 'Canjea tu gift card', bajada: 'Escribe el código y su valor pasa a tus Puntos ES para comprar en la tienda.', fotos: null },
};

/** Lo que dice la tarjeta de una página: lo de Configuración → SEO si está, o un texto armado con datos de la tienda */
export const contenidoDePagina = cache(async (pagina: PaginaCompartida): Promise<ContenidoPagina> => {
  if (pagina in FIJAS) return FIJAS[pagina as keyof typeof FIJAS];
  // C-212: el sorteo vigente, con su premio y la fecha del resultado (la versión de la imagen cambia con ellos)
  if (pagina === 'sorteo') {
    const sorteo = await getSorteoVigente();
    if (!sorteo) return { titulo: 'Sorteo', bajada: null, fotos: null };
    const dia = (fecha: Date) => new Intl.DateTimeFormat('es-VE', { day: 'numeric', month: 'long', timeZone: 'America/Caracas' }).format(fecha);
    // C-254: ya sorteado, "¡Ya hay ganador!" (la misma tarjeta, sin la cara ni el nombre de la persona: viaja por los chats).
    // Al cambiar el texto cambia la versión, y las redes piden la imagen nueva
    if (sorteo.sorteadoAt) return { titulo: '¡Ya hay ganador!', bajada: `${sorteo.titulo}: la ${sorteo.premio} se sorteó el ${dia(sorteo.sorteadoAt)}.`, fotos: null };
    return { titulo: sorteo.titulo, bajada: `Gana: ${sorteo.premio}. Resultado el ${dia(sorteo.resultadoEl)}.`, fotos: null };
  }
  const [ajustes, publicos, rubros] = await Promise.all([
    prisma.companySettings.findFirst({
      select: { tagline: true, productsMetaTitle: true, productsMetaDescription: true, servicesMetaTitle: true, servicesMetaDescription: true, coursesMetaTitle: true, coursesMetaDescription: true },
    }),
    getPublicSettings(),
    // C-225: lo que vende la tienda, para el título de la portada
    pagina === 'inicio' ? getRubros() : Promise.resolve([] as string[]),
  ]);
  const envios = publicos.deliveryEnabled ? ' Envíos a toda Venezuela.' : '';
  const corta = (texto: string | null | undefined) => (texto ? plainText(texto, 110) : null);
  switch (pagina) {
    case 'inicio':
      // La frase es de Andrés (chispa/conocimiento/01-reglas-de-marca.md); se eligió el 16/10 en vez de la lista de
      // categorías, para que la portada diga "aquí lo encuentras", como Amazon o Walmart
      return {
        // C-225: si el lema del panel es esta misma frase (lo es desde el 14/11), el título dice lo que vende la tienda
        titulo: ajustes?.tagline && ajustes.tagline.trim() !== 'Todo lo encuentras con nosotros.'
          ? ajustes.tagline
          : (() => { const r = rubrosEnPalabras(rubros); return r.charAt(0).toLocaleUpperCase('es') + r.slice(1); })(),
        lema: 'Todo lo encuentras con nosotros.',
        bajada: envios.trim() || null,
        fotos: 'destacados',
      };
    case 'productos':
      return { titulo: ajustes?.productsMetaTitle || 'Todos los productos', bajada: corta(ajustes?.productsMetaDescription) ?? `Precios en dólares y bolívares.${envios}`, fotos: 'recientes' };
    case 'categorias': {
      const categorias = await categoriasPrincipales(4);
      return { titulo: 'Categorías', bajada: categorias.length > 0 ? `${listaEs(categorias)} y más.` : null, fotos: 'recientes' };
    }
    case 'servicios':
      return { titulo: ajustes?.servicesMetaTitle || 'Servicios', bajada: corta(ajustes?.servicesMetaDescription) ?? 'Instalación de CCTV, redes, puntos de venta y mantenimiento técnico.', fotos: null };
    default:
      return { titulo: ajustes?.coursesMetaTitle || 'Cursos', bajada: corta(ajustes?.coursesMetaDescription) ?? 'Aprende redes, electrónica, CCTV, gaming y más.', fotos: null };
  }
});

export const versionDePagina = (pagina: PaginaCompartida, c: ContenidoPagina, fotos: string[]) => version('pagina', pagina, c.titulo, c.lema, c.bajada, ...fotos);

// ---------- Curso (C-281, F-08)

const NIVELES: Record<string, string> = { PRINCIPIANTE: 'Principiante', INTERMEDIO: 'Intermedio', AVANZADO: 'Avanzado' };

/** Solo los cursos a la vista: uno apagado no tiene imagen */
const cursoParaCompartir = cache(async (slug: string) => {
  const curso = await prisma.course.findFirst({ where: { slug, isActive: true }, select: { slug: true, title: true, priceUSD: true, level: true, thumbnail: true } });
  return curso ? { ...curso, priceUSD: Number(curso.priceUSD) } : null;
});
type CursoCompartido = NonNullable<Awaited<ReturnType<typeof cursoParaCompartir>>>;

function datosDeCurso(c: CursoCompartido): Omit<DatosProducto, 'foto'> {
  return {
    nombre: c.title,
    precio: c.priceUSD > 0 ? formatUSD(c.priceUSD) : 'Gratis',
    condicion: 'Curso',
    detalle: (c.level && NIVELES[c.level]) || 'Cursos',
  };
}

const versionDeCurso = (c: CursoCompartido) => version('curso', c.slug, c.title, c.priceUSD, c.level, c.thumbnail);

// ---------- Fotos

/** Sin foto: el ícono de la marca sobre blanco */
async function fotoOIcono(url: string | null, lado: number): Promise<string> {
  const buffer = await leerFoto(url);
  if (buffer) {
    try { return await prepararFoto(buffer, lado); } catch { /* foto dañada: va el ícono */ }
  }
  const icono = (await cargarMarca()).icono;
  return prepararFoto(Buffer.from(icono.split(',')[1], 'base64'), lado);
}

/**
 * Los productos del mosaico: hasta 4 a la vista, los destacados primero (o los más nuevos). Cambian con el catálogo,
 * y por eso sus fotos entran en la versión: si cambian, cambia la dirección y las redes piden la imagen nueva.
 */
const fotosElegidas = cache(async (categoriaIds: string[] | null, orden: 'destacados' | 'recientes'): Promise<string[]> => {
  if (categoriaIds && categoriaIds.length === 0) return [];
  const filas = await prisma.product.findMany({
    where: await visibleProducts({ AND: [categoriaIds ? { categoryId: { in: categoriaIds } } : {}, { mainImage: { not: null } }] }),
    orderBy: orden === 'destacados' ? [{ isFeatured: 'desc' }, { createdAt: 'desc' }] : [{ createdAt: 'desc' }],
    select: { mainImage: true },
    take: 4,
  });
  return filas.map((f) => f.mainImage).filter((url): url is string => Boolean(url));
});

async function fotosDelMosaico(urls: string[]): Promise<string[]> {
  const fotos = await Promise.all(urls.map(leerFoto));
  return Promise.all(fotos.filter((f): f is Buffer => f !== null).map((f) => prepararFoto(f, LADO_MOSAICO)));
}

const idsDeCategoria = cache(async (slug: string): Promise<string[] | null> => {
  const cat = await prisma.category.findUnique({
    where: { slug },
    select: { id: true, children: { select: { id: true } } },
  });
  if (!cat) return null;
  return [cat.id, ...cat.children.map((c) => c.id)];
});

/** Las fotos del mosaico de una página, según lo que diga su contenido */
const fotosDePagina = (contenido: ContenidoPagina): Promise<string[]> =>
  contenido.fotos === 'regalos' ? fotosDeRegalos() : contenido.fotos ? fotosElegidas(null, contenido.fotos) : Promise.resolve([]);

// ---------- La tarjeta pedida

export interface TarjetaLista {
  /** La que va en la dirección y la llave de la memoria del servidor: cambia con todo lo que se ve */
  version: string;
  dibujar: () => Promise<ReactElement>;
}

const marcaCompleta = async () => ({ ...(await cargarMarca()), dominio: new URL(siteUrl()).host });

export async function tarjetaPara(tipo: TipoTarjeta, clave: string): Promise<TarjetaLista | null> {
  if (tipo === 'producto') {
    const producto = await getProductBySlug(clave);
    if (!producto) return null;
    const v = versionDeProducto(producto);
    return {
      version: v,
      dibujar: async () => {
        const [marca, foto] = await Promise.all([marcaCompleta(), fotoOIcono(fotoPrincipal(producto), LADO_PRODUCTO)]);
        return TarjetaProducto({ estilo: 'claro', marca, datos: { ...datosDeProducto(producto), foto } });
      },
    };
  }

  if (tipo === 'categoria') {
    const [categoria, ids, publicos] = await Promise.all([
      getCategorySummary(clave),
      idsDeCategoria(clave),
      getPublicSettings(),
    ]);
    if (!categoria || !ids) return null;
    const urls = await fotosElegidas(ids, 'destacados');
    const v = versionDeCategoria(categoria, urls, publicos.deliveryEnabled);
    return {
      version: v,
      dibujar: async () => {
        const [marca, fotos] = await Promise.all([marcaCompleta(), fotosDelMosaico(urls)]);
        const bajada = plainText(categoryText(categoria, publicos.deliveryEnabled), 110);
        return fotos.length > 0
          ? TarjetaVitrina({ estilo: 'oscuro', marca, titulo: categoria.name, bajada, fotos })
          : TarjetaPagina({ marca, titulo: categoria.name, bajada });
      },
    };
  }

  if (tipo === 'curso') {
    const curso = await cursoParaCompartir(clave);
    if (!curso) return null;
    return {
      version: versionDeCurso(curso),
      dibujar: async () => {
        const [marca, foto] = await Promise.all([marcaCompleta(), fotoOIcono(curso.thumbnail, LADO_PRODUCTO)]);
        return TarjetaProducto({ estilo: 'claro', marca, datos: { ...datosDeCurso(curso), foto } });
      },
    };
  }

  if (!esPagina(clave)) return null;
  const contenido = await contenidoDePagina(clave);
  const urls = await fotosDePagina(contenido);
  const v = versionDePagina(clave, contenido, urls);
  return {
    version: v,
    dibujar: async () => {
      const [marca, fotos] = await Promise.all([marcaCompleta(), fotosDelMosaico(urls)]);
      return fotos.length > 0
        ? TarjetaVitrina({ estilo: 'oscuro', marca, titulo: contenido.titulo, lema: contenido.lema, bajada: contenido.bajada, fotos })
        : TarjetaPagina({ marca, titulo: contenido.titulo, lema: contenido.lema, bajada: contenido.bajada });
    },
  };
}

// ---------- Para los metadatos de cada página

export interface ImagenCompartida { url: string; width: number; height: number; type: string; alt: string }

export const imagenGenerada = (tipo: TipoTarjeta, clave: string, v: string, alt: string): ImagenCompartida => ({
  url: `${siteUrl()}/og/${tipo}/${encodeURIComponent(clave)}?v=${v}`,
  width: ANCHO,
  height: ALTO,
  type: 'image/jpeg',
  alt,
});

/** La imagen de una página: la subida a mano en Configuración → SEO manda (decisión del 16/10); si no hay, la generada */
export async function imagenDePagina(pagina: PaginaCompartida, subidaAMano?: string | null): Promise<ImagenCompartida | { url: string; alt: string }> {
  const contenido = await contenidoDePagina(pagina);
  const propia = absoluteUrl(subidaAMano);
  if (propia) return { url: propia, alt: contenido.titulo };
  const urls = await fotosDePagina(contenido);
  return imagenGenerada('pagina', pagina, versionDePagina(pagina, contenido, urls), contenido.titulo);
}

/** C-281 (F-08): la imagen de un curso; sin el curso a la vista, la de la página de Cursos */
export async function imagenDeCurso(slug: string): Promise<ImagenCompartida | { url: string; alt: string }> {
  const curso = await cursoParaCompartir(slug);
  if (!curso) return imagenDePagina('cursos');
  return imagenGenerada('curso', curso.slug, versionDeCurso(curso), curso.title);
}

/** La imagen de una categoría, con la versión de sus productos de hoy y su texto */
export async function imagenDeCategoria(
  categoria: Pick<CategorySummary, 'slug' | 'name' | 'description' | 'brands'>,
): Promise<ImagenCompartida> {
  const [ids, publicos] = await Promise.all([idsDeCategoria(categoria.slug), getPublicSettings()]);
  const urls = ids ? await fotosElegidas(ids, 'destacados') : [];
  return imagenGenerada('categoria', categoria.slug, versionDeCategoria(categoria, urls, publicos.deliveryEnabled), categoria.name);
}

/**
 * Open Graph y X de una página con su imagen. Cada página lleva los suyos: sin ellos heredaba los del layout y decía
 * ser la portada (C-149). og:title y og:description, si no se pasan, Next los toma del título y la descripción de la página.
 */
export async function compartirPagina(pagina: PaginaCompartida, ruta: string, subidaAMano?: string | null): Promise<Pick<Metadata, 'openGraph' | 'twitter'>> {
  const imagen = await imagenDePagina(pagina, subidaAMano);
  return {
    openGraph: { url: ruta, type: 'website', locale: 'es_VE', images: [imagen] },
    twitter: { card: 'summary_large_image', images: [imagen.url] },
  };
}
