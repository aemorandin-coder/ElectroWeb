'use client';

// G-78 / herramientas-claras: carga masiva guiada con `Pasos`, plantilla .json, links externos a IAs con sus logos,
// separación clara entre subir .json y emparejar fotos, revisión inline y salida a borrador filtrado.

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { RiClaudeFill, RiGeminiFill, RiOpenaiFill } from 'react-icons/ri';
import {
  IconoAbrirAparte,
  IconoAdvertencia,
  IconoCargando,
  IconoCheck,
  IconoConfirmado,
  IconoCopiar,
  IconoDescargar,
  IconoDocumento,
  IconoError,
  IconoFlechaDerecha,
  IconoFlechaIzquierda,
  IconoImagen,
  IconoSubir,
} from '@/components/iconos';
import Pasos, { type Paso } from '@/components/admin/Pasos';
import {
  adminBadge,
  adminCard,
  adminError,
  adminHint,
  adminInput,
  adminLabel,
  adminNotice,
  adminPageHeader,
  adminPageSubtitle,
  adminPageTitle,
  adminPrimaryButton,
  adminSecondaryButton,
  adminSuccessButton,
} from '@/lib/admin-ui';
import { formatUSD } from '@/lib/currency';
import { conditionBadge } from '@/lib/product-condition';
import {
  IMPORT_MAX_ITEMS,
  IMPORT_MAX_PHOTOS,
  parseImportFile,
  photoCountError,
  photoKey,
  priceError,
  reviewImportItem,
  stockError,
} from '@/lib/product-import';
import type { ImportRowCheck } from '@/lib/product-import-server';
import { uploadProductPhoto } from '@/lib/product-photo-upload';

type Estado =
  | { tipo: 'pendiente' }
  | { tipo: 'subiendo'; detalle: string }
  | { tipo: 'creado'; id: string; sku: string }
  | { tipo: 'fallo'; mensaje: string };

interface Fila {
  raw: Record<string, unknown>;
  precio: string;
  stock: string;
  /** Fotos elegidas a mano para esta fila; null = las del .json, por nombre */
  fotosPropias: Foto[] | null;
  servidor: ImportRowCheck | null;
  estado: Estado;
}

interface Foto {
  file: File;
  url: string;
}

const nuevaFoto = (file: File): Foto => ({ file, url: URL.createObjectURL(file) });
const liberar = (lista: Foto[]) => lista.forEach((f) => URL.revokeObjectURL(f.url));
const esImagen = (f: File) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(f.name);
const numero = (v: string): number | null => (v.trim() === '' ? null : Number(v.trim().replace(',', '.')));

function productoFinal(f: Fila): Record<string, unknown> {
  return { ...f.raw, precioUSD: numero(f.precio), stock: numero(f.stock) };
}

const PROMPT_IA =
  'Adjunto la plantilla plantilla-productos.json de Electro Shop y las fotos de los productos. ' +
  'Investiga cada modelo exacto sin adivinar y llena la lista "productos" respetando los nombres de "categorias", "marcas" y el "ejemplo". ' +
  'Si no te di precio, deja precioUSD en null. Devuelve únicamente el JSON completo válido en un bloque de código.';

const PROVEEDORES_IA = [
  { nombre: 'Claude', url: 'https://claude.ai', Icon: RiClaudeFill },
  { nombre: 'ChatGPT', url: 'https://chatgpt.com', Icon: RiOpenaiFill },
  { nombre: 'Gemini', url: 'https://gemini.google.com', Icon: RiGeminiFill },
] as const;

async function descargarPlantilla(): Promise<string | null> {
  const r = await fetch('/api/products/import/template');
  if (!r.ok) return 'No se pudo descargar la plantilla';
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = r.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'plantilla-productos.json';
  a.click();
  URL.revokeObjectURL(url);
  return null;
}

export default function ImportarProductosPage() {
  const [paso, setPaso] = useState(0);
  const [plantillaBajada, setPlantillaBajada] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [filas, setFilas] = useState<Fila[]>([]);
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [archivo, setArchivo] = useState('');
  const [error, setError] = useState('');
  const [revisando, setRevisando] = useState(false);
  const [importando, setImportando] = useState(false);
  const [terminado, setTerminado] = useState(false);

  const jsonInputRef = useRef<HTMLInputElement>(null);
  const fotosInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!importando) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [importando]);

  const vivas = useRef<Foto[]>([]);
  useEffect(() => {
    vivas.current = [...fotos, ...filas.flatMap((f) => f.fotosPropias ?? [])];
  }, [fotos, filas]);
  useEffect(() => () => liberar(vivas.current), []);

  const porNombre = useMemo(() => new Map(fotos.map((f) => [photoKey(f.file.name), f])), [fotos]);

  const vista = useMemo(
    () =>
      filas.map((f) => {
        const { draft, errors, warnings } = reviewImportItem(productoFinal(f));
        const faltan = f.fotosPropias ? [] : draft.photos.filter((n) => !porNombre.has(photoKey(n)));
        const archivos =
          f.fotosPropias ?? draft.photos.map((n) => porNombre.get(photoKey(n))).filter((x): x is Foto => Boolean(x));
        const errores = [
          ...errors.filter((e) => e !== priceError(draft.priceUSD) && e !== stockError(draft.stock)),
          ...(f.servidor?.errors ?? []),
        ];
        if (faltan.length > 0) {
          errores.push(`Falta ${faltan.length === 1 ? 'la foto' : 'las fotos'}: ${faltan.map((n) => `"${n}"`).join(', ')}`);
        }
        const problemaFotos = draft.condition ? photoCountError(archivos.length, draft.condition.condition) : null;
        if (problemaFotos && faltan.length === 0) errores.push(problemaFotos);
        return {
          draft,
          archivos,
          errores,
          avisos: [...warnings, ...(f.servidor?.warnings ?? [])],
          errorPrecio: priceError(draft.priceUSD),
          errorStock: stockError(draft.stock),
        };
      }),
    [filas, porNombre],
  );

  const filaLista = (v: (typeof vista)[number]) => v.errores.length === 0 && !v.errorPrecio && !v.errorStock;
  const listas = vista.filter((v, i) => filaLista(v) && filas[i].estado.tipo !== 'creado').length;
  const usadas = new Set(vista.flatMap((v) => v.archivos));
  const sobrantes = fotos.filter((f) => !usadas.has(f));
  const creados = filas.filter((f) => f.estado.tipo === 'creado').length;
  const pendientes = filas.length - creados;
  const conFotosCompletas = vista.filter((v, i) => {
    const cond = v.draft.condition?.condition ?? 'NEW';
    return v.archivos.length > 0 && !photoCountError(v.archivos.length, cond) && filas[i].estado.tipo !== 'creado';
  }).length;

  const pasos: Paso[] = useMemo(
    () => [
      {
        titulo: 'Preparar',
        resumen: plantillaBajada ? 'Plantilla lista' : 'Baja la plantilla y llénala con IA',
        hecho: plantillaBajada || filas.length > 0,
        disponible: !importando,
        icono: IconoDescargar,
      },
      {
        titulo: 'Subir archivo',
        resumen: archivo || 'Elige el .json que te devolvió la IA',
        hecho: filas.length > 0,
        disponible: !importando,
        icono: IconoDocumento,
      },
      {
        titulo: 'Fotos',
        resumen: fotos.length > 0 ? `${fotos.length} fotos cargadas` : 'Sube las imágenes de los productos',
        hecho: filas.length > 0 && conFotosCompletas === filas.length,
        disponible: !importando && filas.length > 0,
        icono: IconoImagen,
      },
      {
        titulo: 'Revisar e importar',
        resumen: terminado ? `${creados} creados en borrador` : filas.length > 0 ? `${listas} de ${filas.length} listos` : 'Precios, stock y creación',
        hecho: terminado && creados > 0 && pendientes === 0,
        disponible: !importando && filas.length > 0,
        icono: IconoCheck,
      },
    ],
    [plantillaBajada, filas.length, importando, archivo, fotos.length, conFotosCompletas, terminado, creados, listas, pendientes],
  );

  const copiarPrompt = async () => {
    try {
      await navigator.clipboard.writeText(PROMPT_IA);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setError('No se pudo copiar automático: selecciona y copia el texto del recuadro.');
    }
  };

  const cargarJsonYFotos = async (seleccion: FileList | null) => {
    if (!seleccion?.length) return;
    const todos = Array.from(seleccion);
    const jsons = todos.filter((f) => /\.json$/i.test(f.name) || f.type === 'application/json');
    const imagenes = todos.filter(esImagen);
    setError('');

    if (jsons.length > 1) {
      setError('Elige un solo archivo .json.');
      return;
    }
    if (jsons.length === 0) {
      if (imagenes.length > 0 && filas.length > 0) {
        agregarFotosGenerales(imagenes);
        return;
      }
      setError('Ese archivo no termina en .json. Elige el archivo que descargaste desde la IA.');
      return;
    }

    const { items, error: problema } = parseImportFile(await jsons[0].text());
    if (problema) {
      setError(problema);
      return;
    }

    setArchivo(jsons[0].name);
    if (imagenes.length > 0) {
      liberar(fotos);
      setFotos(imagenes.map(nuevaFoto));
    }
    setTerminado(false);
    setRevisando(true);

    const base: Fila[] = items.map((it) => {
      const raw = it && typeof it === 'object' && !Array.isArray(it) ? (it as Record<string, unknown>) : {};
      const precio = typeof raw.precioUSD === 'number' || typeof raw.precioUSD === 'string' ? String(raw.precioUSD) : '';
      return {
        raw,
        precio,
        stock: String(reviewImportItem(raw).draft.stock),
        fotosPropias: null,
        servidor: null,
        estado: { tipo: 'pendiente' },
      };
    });
    setFilas(base);

    try {
      const r = await fetch('/api/products/import/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productos: items }),
      });
      const data = (await r.json().catch(() => null)) as { filas?: ImportRowCheck[]; error?: string } | null;
      if (!r.ok || !data?.filas) throw new Error(data?.error || 'No se pudo revisar el archivo');
      setFilas(base.map((f, i) => ({ ...f, servidor: data.filas?.[i] ?? null })));
      setPaso(2);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo revisar el archivo');
      setFilas([]);
    } finally {
      setRevisando(false);
    }
  };

  const agregarFotosGenerales = (imagenes: File[]) => {
    if (imagenes.length === 0) return;
    setError('');
    const nuevas = new Set(imagenes.map((i) => photoKey(i.name)));
    liberar(fotos.filter((p) => nuevas.has(photoKey(p.file.name))));
    setFotos([...fotos.filter((p) => !nuevas.has(photoKey(p.file.name))), ...imagenes.map(nuevaFoto)]);
  };

  const cambiarFila = (i: number, cambios: Partial<Fila>) =>
    setFilas((prev) => prev.map((f, j) => (j === i ? { ...f, ...cambios } : f)));

  const importar = async () => {
    setImportando(true);
    for (let i = 0; i < filas.length; i++) {
      const v = vista[i];
      if (filas[i].estado.tipo === 'creado' || !filaLista(v)) continue;
      const badge = v.draft.condition?.condition === 'NEW';
      try {
        const urls: string[] = [];
        for (const [n, foto] of v.archivos.entries()) {
          cambiarFila(i, { estado: { tipo: 'subiendo', detalle: `Subiendo foto ${n + 1} de ${v.archivos.length}` } });
          const subida = await uploadProductPhoto(foto.file, {
            badge,
            onWait: (s) =>
              cambiarFila(i, {
                estado: { tipo: 'subiendo', detalle: `Esperando ${s} s (límite de subida por minuto)` },
              }),
          });
          urls.push(subida.url);
        }
        cambiarFila(i, { estado: { tipo: 'subiendo', detalle: 'Creando en borrador…' } });
        const r = await fetch('/api/products/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ producto: productoFinal(filas[i]), imagenes: urls }),
        });
        const data = (await r.json().catch(() => null)) as { id?: string; sku?: string; error?: string } | null;
        if (!r.ok || !data?.id) throw new Error(data?.error || 'No se pudo crear');
        cambiarFila(i, { estado: { tipo: 'creado', id: data.id, sku: data.sku ?? '' } });
      } catch (e) {
        cambiarFila(i, { estado: { tipo: 'fallo', mensaje: e instanceof Error ? e.message : 'Error de conexión' } });
      }
    }
    setImportando(false);
    setTerminado(true);
  };

  const reiniciar = () => {
    liberar(vivas.current);
    setFilas([]);
    setFotos([]);
    setArchivo('');
    setError('');
    setTerminado(false);
    setPaso(1);
    if (jsonInputRef.current) jsonInputRef.current.value = '';
    if (fotosInputRef.current) fotosInputRef.current.value = '';
  };

  return (
    <div className="min-w-0 space-y-5">
      <div className={adminPageHeader}>
        <div>
          <Link
            href="/admin/products"
            className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
          >
            <IconoFlechaIzquierda className="h-4 w-4" aria-hidden="true" /> Productos
          </Link>
          <h1 className={adminPageTitle}>Importar varios productos</h1>
          <p className={adminPageSubtitle}>Todo entra como borrador para revisarlo antes de publicar.</p>
        </div>
      </div>

      <Pasos pasos={pasos} actual={paso} onIr={setPaso} etiqueta="Pasos de importación" />

      {error && (
        <div className={`${adminNotice('danger')} flex items-start gap-2.5 font-semibold`} role="alert">
          <IconoError className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Paso 1: Preparar con plantilla + IA */}
      {paso === 0 && (
        <section className={`${adminCard} space-y-5`} aria-labelledby="imp-p1">
          <div>
            <h2 id="imp-p1" className="text-lg font-semibold text-ink">1. Prepara el archivo con una IA</h2>
            <p className="mt-1 text-sm text-muted">
              Descarga la plantilla del día (trae categorías y marcas reales), ábrela con tu IA favorita junto a las fotos y pídele que la llene.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                const err = await descargarPlantilla();
                if (err) setError(err);
                else setPlantillaBajada(true);
              }}
              className={adminPrimaryButton}
            >
              <IconoDescargar className="h-4 w-4" aria-hidden="true" /> Descargar plantilla (.json)
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface p-3.5 text-sm text-ink-soft">
              <p className="font-semibold text-ink">Productos nuevos</p>
              <p className="mt-1 text-xs text-muted">Quita el fondo antes en el teléfono; la tienda agrega fondo blanco y la cinta ES.</p>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3.5 text-sm text-ink-soft">
              <p className="font-semibold text-ink">Usados o reacondicionados</p>
              <p className="mt-1 text-xs text-muted">Mínimo 3 fotos reales de esa unidad (frente, atrás y detalles), sin quitar el fondo.</p>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-ink">Instrucciones listas para copiar en la IA</p>
              <button type="button" onClick={() => void copiarPrompt()} className={`${adminSecondaryButton} min-h-10 px-3! text-xs`}>
                <IconoCopiar className="h-4 w-4" aria-hidden="true" /> {copiado ? '¡Copiado!' : 'Copiar texto'}
              </button>
            </div>
            <p className="rounded-lg border border-line bg-white p-3 text-xs leading-relaxed text-ink-soft">{PROMPT_IA}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              {PROVEEDORES_IA.map(({ nombre, url, Icon }) => (
                <a
                  key={nombre}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={adminSecondaryButton}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Abrir {nombre}
                  <IconoAbrirAparte className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>

          <div className="flex justify-end border-t border-line pt-4">
            <button type="button" onClick={() => setPaso(1)} className={adminPrimaryButton}>
              Ya tengo el archivo .json <IconoFlechaDerecha className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Paso 2: Subir el .json */}
      {paso === 1 && (
        <section className={`${adminCard} space-y-5`} aria-labelledby="imp-p2">
          <div>
            <h2 id="imp-p2" className="text-lg font-semibold text-ink">2. Sube el archivo .json</h2>
            <p className={adminHint}>Hasta {IMPORT_MAX_ITEMS} productos por carga. En el siguiente paso eliges las fotos.</p>
          </div>

          <label className="flex min-h-44 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line p-6 text-center transition-colors hover:border-brand-500 hover:bg-brand-50 focus-within:border-brand-500">
            {revisando ? (
              <IconoCargando className="h-8 w-8 animate-spin text-brand-500" aria-hidden="true" />
            ) : (
              <IconoSubir className="h-8 w-8 text-subtle" aria-hidden="true" />
            )}
            <span className="text-sm font-semibold text-ink">
              {revisando ? 'Revisando categorías, SKUs y datos…' : archivo ? `Cambiar ${archivo}` : 'Elegir archivo .json'}
            </span>
            <span className="text-xs text-muted">Si quieres, también puedes incluir fotos en la misma selección</span>
            <input
              ref={jsonInputRef}
              type="file"
              multiple
              accept=".json,application/json,image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={revisando}
              onChange={(e) => {
                void cargarJsonYFotos(e.target.files);
                e.target.value = '';
              }}
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <button type="button" onClick={() => setPaso(0)} className={adminSecondaryButton}>
              <IconoFlechaIzquierda className="h-4 w-4" aria-hidden="true" /> Volver a Preparar
            </button>
            {filas.length > 0 && (
              <button type="button" onClick={() => setPaso(2)} className={adminPrimaryButton}>
                Continuar a Fotos <IconoFlechaDerecha className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </section>
      )}

      {/* Paso 3: Subir fotos */}
      {paso === 2 && filas.length > 0 && (
        <section className={`${adminCard} space-y-5`} aria-labelledby="imp-p3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="imp-p3" className="text-lg font-semibold text-ink">3. Sube las fotos de los productos</h2>
              <p className={adminHint}>
                Las emparejamos automático si sus nombres coinciden con el .json. También puedes asignar fotos producto por producto en el paso siguiente.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className={adminBadge(conFotosCompletas === filas.length ? 'success' : 'brand')}>
                {conFotosCompletas} de {filas.length} con fotos completas
              </span>
              {sobrantes.length > 0 && <span className={adminBadge('neutral')}>{sobrantes.length} sin emparejar</span>}
            </div>
          </div>

          <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line p-6 text-center transition-colors hover:border-brand-500 hover:bg-brand-50 focus-within:border-brand-500">
            <IconoImagen className="h-8 w-8 text-subtle" aria-hidden="true" />
            <span className="text-sm font-semibold text-ink">
              {fotos.length > 0 ? `Sumar más fotos (${fotos.length} cargadas)` : 'Elegir fotos (PNG, JPG o WebP)'}
            </span>
            <span className="text-xs text-muted">Hasta {IMPORT_MAX_PHOTOS} fotos por producto</span>
            <input
              ref={fotosInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => {
                agregarFotosGenerales(Array.from(e.target.files ?? []).filter(esImagen));
                e.target.value = '';
              }}
            />
          </label>

          {sobrantes.length > 0 && (
            <div className={adminNotice('warning')}>
              <p className="font-semibold text-ink">
                {sobrantes.length === 1 ? '1 foto no coincidió por nombre:' : `${sobrantes.length} fotos no coincidieron por nombre:`}
              </p>
              <p className="mt-1 text-xs text-ink-soft">
                {sobrantes.slice(0, 8).map((f) => f.file.name).join(', ')}
                {sobrantes.length > 8 ? '…' : ''} — puedes elegirlas directo en cada producto en el paso 4.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <button type="button" onClick={() => setPaso(1)} className={adminSecondaryButton}>
              <IconoFlechaIzquierda className="h-4 w-4" aria-hidden="true" /> Cambiar .json
            </button>
            <button type="button" onClick={() => setPaso(3)} className={adminPrimaryButton}>
              Revisar {filas.length} {filas.length === 1 ? 'producto' : 'productos'}{' '}
              <IconoFlechaDerecha className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Paso 4: Revisar e importar */}
      {paso === 3 && filas.length > 0 && (
        <div className="space-y-4">
          <div className={`${adminCard} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
            <div className="min-w-0">
              <p className="flex items-center gap-2 truncate text-sm font-semibold text-ink">
                <IconoDocumento className="h-4 w-4 shrink-0" aria-hidden="true" /> {archivo}
              </p>
              <p className="mt-1 text-sm text-muted">
                {terminado
                  ? `${creados} ${creados === 1 ? 'creado' : 'creados'} en borrador${pendientes ? ` · ${pendientes} sin crear` : ''}`
                  : `${filas.length} productos · ${listas} ${listas === 1 ? 'listo' : 'listos'}${filas.length - listas ? ` · ${filas.length - listas} por corregir` : ''} · ${fotos.length} fotos`}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {!importando && (
                <button type="button" onClick={reiniciar} className={adminSecondaryButton}>
                  {terminado ? 'Importar otro archivo' : 'Cambiar archivo'}
                </button>
              )}
              {pendientes > 0 && (
                <>
                  <button type="button" onClick={() => setPaso(2)} disabled={importando} className={adminSecondaryButton}>
                    <IconoImagen className="h-4 w-4" aria-hidden="true" /> Fotos
                  </button>
                  {(!terminado || listas > 0) && (
                    <button
                      type="button"
                      onClick={() => void importar()}
                      disabled={importando || revisando || listas === 0}
                      className={adminPrimaryButton}
                    >
                      {importando ? 'Importando…' : terminado ? `Reintentar ${listas}` : `Crear ${listas} en borrador`}
                    </button>
                  )}
                </>
              )}
              {creados > 0 && (
                <Link href="/admin/products?filtro=borradores" className={listas > 0 ? adminSecondaryButton : adminSuccessButton}>
                  Ver borradores creados <IconoFlechaDerecha className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>

          <ul className="space-y-3">
            {filas.map((f, i) => {
              const v = vista[i];
              const etiqueta = v.draft.condition ? conditionBadge(v.draft.condition.condition, v.draft.condition.conditionGrade) : null;
              const bloqueada = importando || f.estado.tipo === 'creado';
              return (
                <li key={i} className={adminCard}>
                  <div className="flex gap-3">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-line bg-white">
                      {v.archivos[0] ? (
                        <Image src={v.archivos[0].url} alt="" fill sizes="80px" className="object-contain p-1" unoptimized />
                      ) : (
                        <div className="flex h-full items-center justify-center text-subtle">
                          <IconoImagen className="h-6 w-6" aria-hidden="true" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="text-xs tabular-nums text-muted">Fila {i + 1}</span>
                        {etiqueta && <span className={adminBadge('neutral')}>{etiqueta}</span>}
                        <EstadoFila estado={f.estado} listo={filaLista(v)} />
                      </p>
                      <p className="mt-1 font-semibold text-ink">{v.draft.name || 'Sin nombre'}</p>
                      <p className="text-sm text-muted">
                        {[
                          f.servidor?.category ?? v.draft.category,
                          f.servidor?.brand,
                          f.estado.tipo === 'creado' ? `SKU ${f.estado.sku}` : v.draft.sku ? `SKU ${v.draft.sku}` : 'SKU automático',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-[10rem_8rem_1fr]">
                    <div>
                      <label htmlFor={`precio-${i}`} className={adminLabel}>Precio USD</label>
                      <input
                        id={`precio-${i}`}
                        inputMode="decimal"
                        className={`${adminInput(Boolean(v.errorPrecio))} tabular-nums`}
                        value={f.precio}
                        disabled={bloqueada}
                        placeholder="0,00"
                        onChange={(e) => cambiarFila(i, { precio: e.target.value.replace(/[^0-9.,]/g, '') })}
                        aria-invalid={Boolean(v.errorPrecio)}
                        aria-describedby={v.errorPrecio ? `precio-${i}-error` : undefined}
                      />
                      {v.errorPrecio ? (
                        <p id={`precio-${i}-error`} className={adminError}>{v.errorPrecio}</p>
                      ) : v.draft.priceUSD ? (
                        <p className={adminHint}>{formatUSD(v.draft.priceUSD)}</p>
                      ) : null}
                    </div>
                    <div>
                      <label htmlFor={`stock-${i}`} className={adminLabel}>Stock</label>
                      <input
                        id={`stock-${i}`}
                        inputMode="numeric"
                        className={`${adminInput(Boolean(v.errorStock))} tabular-nums`}
                        value={f.stock}
                        disabled={bloqueada}
                        placeholder="0"
                        onChange={(e) => cambiarFila(i, { stock: e.target.value.replace(/\D/g, '') })}
                        aria-invalid={Boolean(v.errorStock)}
                      />
                      {v.errorStock && <p className={adminError}>{v.errorStock}</p>}
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <p className={adminLabel}>Fotos ({v.archivos.length})</p>
                      <label
                        className={`${adminSecondaryButton} cursor-pointer focus-within:outline-2 focus-within:outline-brand-500 ${
                          bloqueada ? 'pointer-events-none opacity-50' : ''
                        }`}
                      >
                        <IconoImagen className="h-4 w-4" aria-hidden="true" /> {f.fotosPropias ? 'Cambiar fotos' : 'Elegir fotos'}
                        <input
                          type="file"
                          multiple
                          accept="image/png,image/jpeg,image/webp"
                          className="sr-only"
                          disabled={bloqueada}
                          onChange={(e) => {
                            const l = Array.from(e.target.files ?? []).filter(esImagen);
                            if (l.length) {
                              liberar(f.fotosPropias ?? []);
                              cambiarFila(i, { fotosPropias: l.map(nuevaFoto) });
                            }
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <p className={adminHint}>
                        {f.fotosPropias ? 'Elegidas para este producto' : 'Del .json por nombre'}. La 1.ª es la principal.
                      </p>
                    </div>
                  </div>

                  {f.estado.tipo === 'creado' && (
                    <Link href={`/admin/products/${f.estado.id}`} className={`${adminSecondaryButton} mt-3`}>
                      Abrir borrador para completar y publicar
                    </Link>
                  )}
                  {f.estado.tipo === 'fallo' && (
                    <p className={`${adminNotice('danger')} mt-3`} role="alert">{f.estado.mensaje}</p>
                  )}
                  {f.estado.tipo !== 'creado' && v.errores.length > 0 && (
                    <ul className="mt-3 space-y-1 text-sm text-deal">
                      {v.errores.map((e) => (
                        <li key={e} className="flex gap-2">
                          <IconoError className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          {e}
                        </li>
                      ))}
                    </ul>
                  )}
                  {f.estado.tipo !== 'creado' && v.avisos.length > 0 && (
                    <ul className="mt-2 space-y-1 text-sm text-warning-strong">
                      {v.avisos.map((a) => (
                        <li key={a} className="flex gap-2">
                          <IconoAdvertencia className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          {a}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Escape ante problemas (herramientas-claras) */}
      <details className="rounded-2xl border border-line bg-white p-4">
        <summary className="cursor-pointer text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-brand-500">
          ¿Te trabaste? Soluciones rápidas
        </summary>
        <div className="mt-3 space-y-2.5 text-sm text-ink-soft">
          <p>
            <strong className="text-ink">• Dice que el archivo no es JSON válido:</strong> pide a la IA: &quot;Devuelve solo el código .json completo en un bloque, sin explicación antes ni después&quot; y descarga el archivo o guárdalo terminado en <code className="rounded bg-surface px-1 py-0.5 text-xs">.json</code>.
          </p>
          <p>
            <strong className="text-ink">• Las fotos no se emparejan solas:</strong> sube todas las imágenes en el paso 3 y usa &quot;Elegir fotos&quot; en el producto específico dentro del paso 4.
          </p>
          <p>
            <strong className="text-ink">• Categoría no encontrada:</strong> descarga la plantilla actualizada del paso 1; la ruta exacta está en la lista <code className="rounded bg-surface px-1 py-0.5 text-xs">categorias</code>.
          </p>
          <p className="pt-1">
            <Link href="/admin/products/new" className="font-semibold text-brand-700 hover:underline">
              ¿Es un solo producto? Créalo directo desde Nuevo producto →
            </Link>
          </p>
        </div>
      </details>
    </div>
  );
}

function EstadoFila({ estado, listo }: { estado: Estado; listo: boolean }) {
  if (estado.tipo === 'creado') {
    return (
      <span className={adminBadge('success')}>
        <IconoConfirmado className="h-3.5 w-3.5" aria-hidden="true" /> Creado en borrador
      </span>
    );
  }
  if (estado.tipo === 'subiendo') {
    return (
      <span className={adminBadge('brand')} role="status">
        <IconoCargando className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> {estado.detalle}
      </span>
    );
  }
  if (estado.tipo === 'fallo') return <span className={adminBadge('danger')}>No se creó</span>;
  return listo ? <span className={adminBadge('success')}>Listo</span> : <span className={adminBadge('danger')}>Por corregir</span>;
}
