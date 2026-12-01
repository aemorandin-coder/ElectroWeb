'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import Asistente, { Campo, FilaResumen, type PasoAsistente } from '@/components/admin/Asistente';
import Opcion from '@/components/admin/Opcion';
import {
  IconoCheck,
  IconoCuadricula,
  IconoInfo,
  IconoLista,
  IconoPaquete,
  IconoTienda,
} from '@/components/iconos';
import { adminInput, adminNotice, adminSpinner } from '@/lib/admin-ui';
import { getAutoIcon, getCategoryIconOption } from '@/lib/category-icons';
import type { AdminCategoryDTO } from '@/lib/dto/category';
import { toSlugCategoria } from '@/lib/validations/category';
import SelectorIconoCategoria from './SelectorIconoCategoria';
import VistaPreviaCategoria from './VistaPreviaCategoria';
import type { CategoriaRaizOpcion } from './servidor';

type UbicacionCategoria = 'principal' | 'subcategoria' | 'departamento';

interface Props {
  raices: CategoriaRaizOpcion[];
  padreInicial: string | null;
}

/**
 * G-79: asistente guiado de creación de categoría en 2 pasos (PLAN.md §1.9).
 * Sin subida de imagen propia (A2) ni selector de 4 colores (A3); jerarquía estricta de 2 niveles (A5).
 */
export default function AsistenteCategoria({ raices, padreInicial }: Props) {
  const router = useRouter();
  const [paso, setPaso] = useState(0);
  const [name, setName] = useState('');
  const [ubicacion, setUbicacion] = useState<UbicacionCategoria>(
    padreInicial ? 'subcategoria' : 'principal',
  );
  const [parentId, setParentId] = useState(padreInicial ?? raices[0]?.id ?? '');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('');
  const [guardando, setGuardando] = useState(false);

  const nombreLimpio = name.trim();
  const descLimpia = description.trim();
  const slugPreview = toSlugCategoria(nombreLimpio);

  const padreElegido = useMemo(
    () => (ubicacion === 'subcategoria' ? raices.find((r) => r.id === parentId) ?? null : null),
    [ubicacion, raices, parentId],
  );

  const problemaPaso0 = useMemo(() => {
    if (!nombreLimpio) return 'Escribe el nombre de la categoría';
    if (nombreLimpio.length < 2) return 'Usa al menos 2 caracteres para el nombre';
    if (nombreLimpio.length > 60) return 'El nombre no puede pasar de 60 caracteres';
    if (!slugPreview) return 'El nombre debe incluir letras o números';
    if (ubicacion === 'subcategoria' && !padreElegido) return 'Elige de qué categoría principal depende';
    if (descLimpia.length > 300) return 'La descripción no puede pasar de 300 caracteres';
    return null;
  }, [nombreLimpio, slugPreview, ubicacion, padreElegido, descLimpia]);

  const resumenUbicacion = useMemo(() => {
    if (ubicacion === 'departamento') return 'Departamento aparte (vitrina propia)';
    if (ubicacion === 'subcategoria' && padreElegido) {
      return `Subcategoría dentro de ${padreElegido.name}`;
    }
    return 'Categoría principal (Tecnología y digital)';
  }, [ubicacion, padreElegido]);

  const opcionIcono = getCategoryIconOption(icon || (nombreLimpio ? getAutoIcon(nombreLimpio) : 'IconoCuadricula'));
  const etiquetaIcono = icon
    ? opcionIcono?.label ?? 'Elegido'
    : `Automático (${opcionIcono?.label ?? 'Otros'})`;

  const pasos: PasoAsistente[] = [
    {
      titulo: 'Datos e ícono',
      icono: IconoCuadricula,
      queHacer: 'Elige el nombre, dónde aparece en la tienda y su ícono.',
      resumen: nombreLimpio ? `${nombreLimpio} · ${etiquetaIcono}` : 'Nombre, ubicación e ícono',
      problema: problemaPaso0,
    },
    {
      titulo: 'Revisar y crear',
      icono: IconoCheck,
      queHacer: 'Confirma cómo la verán los clientes antes de crearla.',
      resumen: 'Vista previa lista',
      problema: null,
    },
  ];

  const handleCrear = async () => {
    if (problemaPaso0 || guardando) return;
    setGuardando(true);
    try {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nombreLimpio,
          description: descLimpia || null,
          icon: icon || null,
          parentId: ubicacion === 'subcategoria' ? padreElegido?.id ?? null : null,
          isDepartment: ubicacion === 'departamento',
        }),
      });
      const data = (await res.json().catch(() => null)) as (AdminCategoryDTO & { error?: string }) | null;
      if (!res.ok || !data?.id) {
        toast.error(data?.error || 'No se pudo crear la categoría');
        return;
      }
      toast.success('Categoría creada');
      router.push(`/admin/categories?categoria=${encodeURIComponent(data.id)}&nueva=1`);
      router.refresh();
    } catch {
      toast.error('Error de conexión al crear la categoría');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Asistente
      titulo={padreInicial ? 'Nueva subcategoría' : 'Nueva categoría'}
      subtitulo="Se crea en dos pasos y se oculta sola en la tienda hasta tener al menos 1 producto publicado."
      icono={IconoCuadricula}
      volver={{ href: '/admin/categories', texto: 'Volver a Categorías' }}
      etiqueta="Pasos para crear la categoría"
      pasos={pasos}
      paso={paso}
      onPaso={setPaso}
      vistaAncha
      final={{
        contenido: guardando ? (
          <>
            <span className={adminSpinner} aria-hidden="true" /> Creando…
          </>
        ) : (
          <>
            <IconoCheck className="h-4 w-4" aria-hidden="true" /> Crear categoría
          </>
        ),
        onClick: () => void handleCrear(),
        deshabilitado: guardando || Boolean(problemaPaso0),
      }}
      vistaPrevia={
        <VistaPreviaCategoria
          nombre={nombreLimpio}
          slug={slugPreview}
          descripcion={descLimpia}
          iconName={icon}
          esSubcategoria={ubicacion === 'subcategoria'}
          nombrePadre={padreElegido?.name}
          esDepartamento={ubicacion === 'departamento'}
          publicados={0}
        />
      }
    >
      {paso === 0 ? (
        <div className="space-y-6">
          <Campo
            etiqueta="Nombre de la categoría"
            id="cat-nueva-nombre"
            pista={
              <span>
                Dirección en la tienda:{' '}
                <code className="rounded bg-surface px-1.5 py-0.5 text-xs font-semibold text-ink">
                  /categorias/{slugPreview || 'nueva-categoria'}
                </code>
              </span>
            }
          >
            <input
              id="cat-nueva-nombre"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              placeholder="Ej. Herramientas Eléctricas o Tarjetas de Video"
              className={`${adminInput()} max-w-md`}
              autoFocus
            />
          </Campo>

          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold text-ink">¿Dónde va en la tienda?</legend>
            <div role="radiogroup" aria-label="Ubicación de la categoría" className="grid gap-2">
              <Opcion
                role="radio"
                aria-checked={ubicacion === 'principal'}
                elegida={ubicacion === 'principal'}
                onClick={() => setUbicacion('principal')}
                icono={IconoCuadricula}
                titulo="Categoría principal (Tecnología y digital)"
                detalle="Aparece en el menú principal, chips del inicio y catálogo general."
              />
              <Opcion
                role="radio"
                aria-checked={ubicacion === 'subcategoria'}
                elegida={ubicacion === 'subcategoria'}
                disabled={raices.length === 0}
                onClick={() => {
                  setUbicacion('subcategoria');
                  if (!parentId && raices[0]) setParentId(raices[0].id);
                }}
                icono={IconoLista}
                titulo="Subcategoría dentro de otra"
                detalle={
                  raices.length === 0
                    ? 'Primero crea al menos una categoría principal.'
                    : 'Agrupa productos debajo de una categoría principal o un departamento (máximo 2 niveles).'
                }
              />
              <Opcion
                role="radio"
                aria-checked={ubicacion === 'departamento'}
                elegida={ubicacion === 'departamento'}
                onClick={() => setUbicacion('departamento')}
                icono={IconoTienda}
                titulo="Departamento aparte"
                detalle="Vitrina propia separada de Tecnología (por ejemplo Ferretería o Electrodomésticos)."
              />
            </div>

            {ubicacion === 'subcategoria' && raices.length > 0 && (
              <div className="pt-2">
                <Campo
                  etiqueta="Categoría principal"
                  id="cat-nueva-padre"
                  pista="Solo aparecen categorías principales para mantener el catálogo claro en 2 niveles."
                >
                  <select
                    id="cat-nueva-padre"
                    value={parentId}
                    onChange={(e) => setParentId(e.target.value)}
                    className={`${adminInput()} sm:max-w-sm`}
                  >
                    {raices.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                        {r.isDepartment ? ' (Departamento)' : ''}
                      </option>
                    ))}
                  </select>
                </Campo>
              </div>
            )}
          </fieldset>

          <Campo
            etiqueta="Descripción corta (opcional)"
            id="cat-nueva-descripcion"
            pista={`Se muestra al abrir la categoría y al compartirla en WhatsApp o Google. (${descLimpia.length}/300)`}
          >
            <textarea
              id="cat-nueva-descripcion"
              rows={2}
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej. Taladros, esmeriles y herramientas inalámbricas con garantía en Guanare."
              className={`${adminInput()} max-w-xl resize-y`}
            />
          </Campo>

          <Campo etiqueta="Ícono en la tienda">
            <SelectorIconoCategoria
              nombreCategoria={nombreLimpio}
              value={icon}
              onChange={setIcon}
            />
          </Campo>
        </div>
      ) : (
        <div className="space-y-4">
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
            <FilaResumen
              icono={IconoCuadricula}
              titulo={nombreLimpio}
              detalle={`/categorias/${slugPreview}`}
              onCambiar={() => setPaso(0)}
            />
            <FilaResumen
              icono={ubicacion === 'departamento' ? IconoTienda : IconoPaquete}
              titulo={resumenUbicacion}
              detalle={
                ubicacion === 'subcategoria'
                  ? 'Sus productos suman automáticamente en el conteo de la categoría principal.'
                  : 'Puede tener subcategorías propias debajo.'
              }
              onCambiar={() => setPaso(0)}
            />
            <FilaResumen
              icono={IconoLista}
              titulo={`Ícono: ${etiquetaIcono}`}
              detalle={
                descLimpia || 'Sin descripción manual (se generará una descripción automática para Google y WhatsApp).'
              }
              onCambiar={() => setPaso(0)}
            />
          </ul>

          <div className={`${adminNotice('brand')} flex items-start gap-2.5`}>
            <IconoInfo className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
            <p className="text-sm text-ink">
              Al crearse tendrá <strong>0 productos publicados</strong>, así que quedará oculta en{' '}
              <code>/categorias</code> y el menú hasta que publiques el primer producto aquí.
            </p>
          </div>
        </div>
      )}
    </Asistente>
  );
}
