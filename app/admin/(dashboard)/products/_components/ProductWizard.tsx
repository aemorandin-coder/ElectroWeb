'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import toast from 'react-hot-toast';
import {
  IconoAdvertencia,
  IconoCheck,
  IconoDigital,
  IconoFlechaDerecha,
  IconoFlechaIzquierda,
  IconoImagen,
  IconoPaquete,
  IconoTienda,
  IconoVariantes,
} from '@/components/iconos';
import Opcion from '@/components/admin/Opcion';
import Pasos, { type Paso } from '@/components/admin/Pasos';
import BorradorRecuperado from '@/components/admin/edicion/BorradorRecuperado';
import {
  adminNotice,
  adminPageTitle,
  adminPrimaryButton,
  adminSecondaryButton,
} from '@/lib/admin-ui';
import { iguales } from '@/lib/edicion/combinar';
import { useBorradorLocal } from '@/lib/edicion/useBorrador';
import { parseDimensionesCaja, validarParaPublicar, type SeccionProducto } from '@/lib/productos/reglas-publicacion';
import { construirPayloadProducto } from './editor/useEditorProducto';
import {
  DEFAULT_WIZARD_DATA,
  PRODUCTO_BORRADOR_VERSION,
  leerNumero,
  validateDigitalStep1,
  validateDigitalStep2,
  validateDigitalStep3,
  validatePhysicalStep1,
  validatePhysicalStep2,
  validatePhysicalStep3,
  validatePublish,
  type Category,
  type WizardData,
} from './wizard/types';
import type { EstadoProducto } from './wizard/producto-a-formulario';
import ImagePanel from './wizard/ImagePanel';
import PhysicalStep1BasicInfo from './wizard/physical/Step1BasicInfo';
import PhysicalStep2Prices from './wizard/physical/Step2Prices';
import PhysicalStep3Specs from './wizard/physical/Step3Specs';
import DigitalStep1Platform from './wizard/digital/Step1Platform';
import DigitalStep2Variants from './wizard/digital/Step2Variants';
import DigitalStep3Delivery from './wizard/digital/Step3Delivery';
import StepSEO from './wizard/StepSEO';
import StepPublish from './wizard/StepPublish';
import { vistaRecordada } from './lista/vista';

const TOTAL_PASOS = 4;
const CREACION_INICIAL: WizardData = { ...DEFAULT_WIZARD_DATA, productType: 'PHYSICAL' };

/**
 * G-78: asistente exclusivo de creación (/admin/products/new).
 * Usa `components/admin/Pasos` en 4 pasos claros, selector inline Físico/Digital, fotos visibles en móvil
 * y "Google y redes" colapsable en el último paso.
 */
export default function ProductWizard({
  initialCategoryId,
}: {
  initialCategoryId?: string;
} = {}) {
  const router = useRouter();
  const { data: sesion } = useSession();
  const yo = sesion?.user?.id;

  const baseInicial = useMemo<WizardData>(
    () => ({
      ...CREACION_INICIAL,
      ...(initialCategoryId ? { categoryId: initialCategoryId } : {}),
    }),
    [initialCategoryId],
  );

  const [step, setStep] = useState(0);
  const [data, setData] = useState<WizardData>(() => ({
    ...CREACION_INICIAL,
    ...(initialCategoryId ? { categoryId: initialCategoryId } : {}),
  }));
  const [categories, setCategories] = useState<Category[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);

  const tipo = (data.productType ?? 'PHYSICAL') as 'PHYSICAL' | 'DIGITAL';
  const hayCambios = useMemo(() => !iguales(data, baseInicial), [data, baseInicial]);

  const clave = yo ? `product:nuevo:${yo}` : null;
  const { borrador, limpiar: limpiarBorrador } = useBorradorLocal<WizardData>({
    clave,
    datos: data,
    base: baseInicial,
    baseVersion: null,
    sucio: hayCambios,
    schemaVersion: PRODUCTO_BORRADOR_VERSION,
    defaults: baseInicial,
  });

  useEffect(() => {
    fetch('/api/categories')
      .then((r) => (r.ok ? r.json() : []))
      .then((lista: Category[]) => {
        const seguras = Array.isArray(lista) ? lista : [];
        setCategories(seguras);
        if (initialCategoryId && !seguras.some((c) => c.id === initialCategoryId)) {
          setData((prev) =>
            prev.categoryId === initialCategoryId ? { ...prev, categoryId: '' } : prev,
          );
        }
      })
      .catch(() => {});
  }, [initialCategoryId]);

  const merge = useCallback((updates: Partial<WizardData>) => {
    setData((prev) => ({ ...prev, ...updates }));
    setErrors((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const k of Object.keys(updates)) {
        if (next[k]) {
          delete next[k];
          changed = true;
        }
      }
      if (next.general) {
        delete next.general;
        changed = true;
      }
      return changed ? next : prev;
    });
  }, []);

  const cambiarTipo = (nuevoTipo: 'PHYSICAL' | 'DIGITAL') => {
    if (nuevoTipo === tipo) return;
    setErrors({});
    merge({ productType: nuevoTipo });
  };

  const erroresPaso = useCallback(
    (s: number, d: WizardData = data): Record<string, string> => {
      const t = (d.productType ?? 'PHYSICAL') as 'PHYSICAL' | 'DIGITAL';
      if (t === 'PHYSICAL') {
        if (s === 0) return validatePhysicalStep1(d);
        if (s === 1) return validatePhysicalStep2(d);
        if (s === 2) return { ...validatePublish(d), ...validatePhysicalStep3(d) };
        return {};
      }
      if (s === 0) return validateDigitalStep1(d);
      if (s === 1) return validateDigitalStep2(d);
      if (s === 2) return { ...validatePublish(d), ...validateDigitalStep3(d) };
      return {};
    },
    [data],
  );

  const s0Hecho = Object.keys(erroresPaso(0)).length === 0;
  const s1Hecho = Object.keys(erroresPaso(1)).length === 0;
  const s2Hecho = Object.keys(erroresPaso(2)).length === 0;

  const pasos: Paso[] = useMemo(() => {
    if (tipo === 'PHYSICAL') {
      return [
        {
          titulo: 'Datos básicos',
          resumen: data.name.trim() || 'Nombre, SKU y categoría',
          hecho: s0Hecho,
          disponible: true,
          icono: IconoPaquete,
        },
        {
          titulo: 'Precio y envío',
          resumen: leerNumero(data.priceUSD) > 0 ? `$${data.priceUSD} · ${data.stock || '0'} u.` : 'Precio, stock y caja',
          hecho: s1Hecho,
          disponible: s0Hecho || step >= 1,
          icono: IconoTienda,
        },
        {
          titulo: 'Fotos y detalles',
          resumen: data.images.length > 0 ? `${data.images.length} ${data.images.length === 1 ? 'foto' : 'fotos'}` : 'Imágenes y ficha técnica',
          hecho: s2Hecho,
          disponible: (s0Hecho && s1Hecho) || step >= 2,
          icono: IconoImagen,
        },
        {
          titulo: 'Revisar y publicar',
          resumen: s0Hecho && s1Hecho && s2Hecho ? 'Listo para publicar' : 'Vista previa y estado',
          hecho: false,
          disponible: (s0Hecho && s1Hecho && s2Hecho) || step >= 3,
          icono: IconoCheck,
        },
      ];
    }
    return [
      {
        titulo: 'Plataforma y datos',
        resumen: data.name.trim() || 'Plataforma, nombre y SKU',
        hecho: s0Hecho,
        disponible: true,
        icono: IconoDigital,
      },
      {
        titulo: 'Montos y precios',
        resumen: `${data.digitalVariants.filter((v) => v.isActive).length} montos activos`,
        hecho: s1Hecho,
        disponible: s0Hecho || step >= 1,
        icono: IconoVariantes,
      },
      {
        titulo: 'Fotos y entrega',
        resumen: data.images.length > 0 ? `${data.images.length} fotos y entrega` : 'Imagen e instrucciones',
        hecho: s2Hecho,
        disponible: (s0Hecho && s1Hecho) || step >= 2,
        icono: IconoImagen,
      },
      {
        titulo: 'Revisar y publicar',
        resumen: s0Hecho && s1Hecho && s2Hecho ? 'Listo para publicar' : 'Vista previa y estado',
        hecho: false,
        disponible: (s0Hecho && s1Hecho && s2Hecho) || step >= 3,
        icono: IconoCheck,
      },
    ];
  }, [tipo, data, s0Hecho, s1Hecho, s2Hecho, step]);

  const irAPaso = (target: number) => {
    if (target < 0 || target >= TOTAL_PASOS) return;
    if (target > step) {
      const errs = erroresPaso(step);
      if (Object.keys(errs).length > 0) {
        setErrors(errs);
        const msg = Object.values(errs).find(Boolean);
        toast.error(msg || 'Completa los datos obligatorios antes de avanzar');
        return;
      }
    }
    setErrors({});
    setStep(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const irSeccionPublicacion = (sec: SeccionProducto) => {
    setErrors({});
    if (sec === 'general' || sec === 'condicion') setStep(0);
    else if (sec === 'envio' || sec === 'montos') setStep(1);
    else if (sec === 'fotos' || sec === 'entrega') setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const validarBorrador = (): { ok: boolean; paso?: number } => {
    const e0 = erroresPaso(0);
    if (Object.keys(e0).length > 0) {
      setErrors(e0);
      toast.error(`Falta completar "${pasos[0].titulo}": ${Object.values(e0).find(Boolean) ?? ''}`);
      return { ok: false, paso: 0 };
    }
    if (tipo === 'PHYSICAL') {
      const precio = leerNumero(data.priceUSD);
      if (!(precio > 0) || precio > 1_000_000) {
        setErrors({ priceUSD: 'Escribe un precio de venta para guardar el borrador' });
        toast.error('Pon el precio de venta antes de guardar el borrador');
        return { ok: false, paso: 1 };
      }
    } else {
      const e1 = validateDigitalStep2(data);
      if (Object.keys(e1).length > 0) {
        setErrors(e1);
        toast.error(e1.digitalVariants || 'Agrega al menos un monto activo');
        return { ok: false, paso: 1 };
      }
    }
    return { ok: true };
  };

  const handleSubmit = async (publishStatus: EstadoProducto) => {
    if (publishStatus === 'DRAFT') {
      const check = validarBorrador();
      if (!check.ok) {
        if (check.paso !== undefined) setStep(check.paso);
        return;
      }
    } else {
      for (let s = 0; s < TOTAL_PASOS - 1; s++) {
        const errs = erroresPaso(s);
        if (Object.keys(errs).length > 0) {
          setErrors(errs);
          setStep(s);
          toast.error(`Falta completar "${pasos[s].titulo}": ${Object.values(errs).find(Boolean) ?? ''}`);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }
      const activas = data.digitalVariants.filter((v) => v.isActive && Number.parseFloat((v.priceUSD || '').replace(',', '.')) > 0);
      const pub = validarParaPublicar({
        name: data.name,
        sku: data.sku,
        categoryId: data.categoryId,
        productType: tipo,
        priceUSD: tipo === 'PHYSICAL' ? leerNumero(data.priceUSD) || 0 : 0,
        images: data.images,
        weightKg: Number.isFinite(leerNumero(data.weightKg)) ? leerNumero(data.weightKg) : null,
        dimensions: [data.dimensionLength, data.dimensionWidth, data.dimensionHeight].every((v) => leerNumero(v) > 0)
          ? parseDimensionesCaja({
              length: leerNumero(data.dimensionLength),
              width: leerNumero(data.dimensionWidth),
              height: leerNumero(data.dimensionHeight),
            })
          : null,
        condition: data.condition,
        conditionGrade: data.conditionGrade || null,
        packaging: data.packaging || null,
        includedItems: data.includedItems || null,
        digitalPlatform: data.digitalPlatform || null,
        deliveryMethod: data.deliveryMethod,
        accountFieldLabel: data.accountFieldLabel || null,
        activeVariantsWithPriceCount: activas.length,
      });
      if (!pub.ok) {
        toast.error(pub.faltantes[0].etiqueta);
        irSeccionPublicacion(pub.faltantes[0].seccion);
        return;
      }
    }

    setIsLoading(true);
    setErrors({});
    try {
      const payload = construirPayloadProducto(data, publishStatus, { incluirStockDigital: true });
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const guardado = (await res.json().catch(() => null)) as { slug?: string } | null;
        limpiarBorrador();
        toast.success(
          (t) => (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{publishStatus === 'PUBLISHED' ? 'Producto publicado' : 'Guardado como borrador: no se ve en la tienda'}</span>
              {publishStatus === 'PUBLISHED' && guardado?.slug && (
                <a
                  href={`/productos/${guardado.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => toast.dismiss(t.id)}
                  className="font-semibold text-brand-700 underline"
                >
                  Ver en la tienda
                </a>
              )}
            </span>
          ),
          { duration: 6000 },
        );
        router.push(vistaRecordada());
        return;
      }

      const cuerpo = (await res.json().catch(() => ({}))) as { error?: string; details?: string };
      setErrors({ general: cuerpo.details ? `${cuerpo.error}: ${cuerpo.details}` : cuerpo.error || 'Error al crear el producto.' });
    } catch {
      setErrors({ general: 'Error de conexión. Verifica tu internet.' });
    } finally {
      setIsLoading(false);
    }
  };

  const recuperarBorrador = () => {
    if (!borrador) return;
    setData({ ...CREACION_INICIAL, ...borrador.datos, productType: borrador.datos.productType ?? 'PHYSICAL' });
    setStep(0);
  };

  const descartar = () => {
    if (hayCambios && !window.confirm('¿Descartar este producto sin guardar?')) return;
    limpiarBorrador();
    router.push(vistaRecordada());
  };

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            href={vistaRecordada()}
            className="mb-1.5 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
          >
            <IconoFlechaIzquierda className="h-4 w-4" aria-hidden="true" /> Productos
          </Link>
          <h1 className={adminPageTitle}>Nuevo producto</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/products/importar" className={adminSecondaryButton}>
            Importar varios (.json)
          </Link>
          {hayCambios && (
            <button type="button" onClick={descartar} className={`${adminSecondaryButton} px-3!`}>
              Descartar
            </button>
          )}
        </div>
      </div>

      <Pasos pasos={pasos} actual={step} onIr={irAPaso} etiqueta="Pasos" />

      {borrador && (
        <BorradorRecuperado
          guardadoEn={borrador.guardadoEn}
          que="un producto nuevo sin terminar"
          onRecuperar={recuperarBorrador}
          onDescartar={limpiarBorrador}
        />
      )}

      {errors.general && (
        <div className={`${adminNotice('danger')} flex items-start gap-2.5 font-semibold`} role="alert">
          <IconoAdvertencia className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{errors.general}</span>
        </div>
      )}

      <div className="min-w-0 rounded-2xl border border-line bg-white p-4 sm:p-6">
        {step === 0 && (
          <div className="space-y-6">
            <fieldset>
              <legend className="mb-2 block text-sm font-semibold text-ink">Tipo de producto</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Opcion
                  elegida={tipo === 'PHYSICAL'}
                  titulo="Producto físico"
                  detalle="Stock por unidades, peso, medidas y envío"
                  icono={IconoPaquete}
                  aria-pressed={tipo === 'PHYSICAL'}
                  onClick={() => cambiarTipo('PHYSICAL')}
                />
                <Opcion
                  elegida={tipo === 'DIGITAL'}
                  titulo="Producto digital"
                  detalle="Gift cards, pines, recargas o licencias por montos"
                  icono={IconoDigital}
                  aria-pressed={tipo === 'DIGITAL'}
                  onClick={() => cambiarTipo('DIGITAL')}
                />
              </div>
            </fieldset>

            {tipo === 'PHYSICAL' ? (
              <PhysicalStep1BasicInfo data={data} onChange={merge} errors={errors} categories={categories} />
            ) : (
              <DigitalStep1Platform data={data} onChange={merge} errors={errors} categories={categories} />
            )}
          </div>
        )}

        {step === 1 && (
          tipo === 'PHYSICAL' ? (
            <PhysicalStep2Prices data={data} onChange={merge} errors={errors} categories={categories} />
          ) : (
            <DigitalStep2Variants data={data} onChange={merge} errors={errors} categories={categories} />
          )
        )}

        {step === 2 && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_320px]">
            <div className="order-first lg:order-last">
              <ImagePanel
                images={data.images}
                onChange={(imgs) => merge({ images: imgs })}
                error={errors.images}
                badge={tipo !== 'PHYSICAL' || data.condition === 'NEW'}
                sinSticky
              />
            </div>
            <div className="min-w-0">
              {tipo === 'PHYSICAL' ? (
                <PhysicalStep3Specs data={data} onChange={merge} errors={errors} categories={categories} />
              ) : (
                <DigitalStep3Delivery data={data} onChange={merge} errors={errors} categories={categories} />
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <StepPublish
              data={data}
              errors={errors}
              isLoading={isLoading}
              isEditing={false}
              onPublish={() => void handleSubmit('PUBLISHED')}
              onDraft={() => void handleSubmit('DRAFT')}
              onIrSeccion={irSeccionPublicacion}
            />

            <details className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <summary className="cursor-pointer text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-brand-500">
                Google y redes sociales (opcional)
              </summary>
              <div className="mt-4">
                <StepSEO data={data} onChange={merge} errors={errors} categories={categories} />
              </div>
            </details>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
          {step > 0 ? (
            <button type="button" onClick={() => irAPaso(step - 1)} className={adminSecondaryButton}>
              <IconoFlechaIzquierda className="h-4 w-4" aria-hidden="true" /> Anterior
            </button>
          ) : (
            <span />
          )}

          {step < TOTAL_PASOS - 1 && (
            <button type="button" onClick={() => irAPaso(step + 1)} className={adminPrimaryButton}>
              {step === TOTAL_PASOS - 2 ? 'Revisar y publicar' : 'Continuar'}
              <IconoFlechaDerecha className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
