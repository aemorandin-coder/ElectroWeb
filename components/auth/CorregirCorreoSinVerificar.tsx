'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import {
  IconoCargando,
  IconoCheck,
  IconoCorreo,
  IconoCuenta,
  IconoEditar,
  IconoEnviar,
} from '@/components/iconos';
import {
  adminError,
  adminHint,
  adminInput,
  adminLabel,
  adminPrimaryButton,
  adminSecondaryButton,
  iconoAccion,
} from '@/lib/admin-ui';
import { correoSchema, sugerirCorreo } from '@/lib/validations/registro';

type Variante = 'registro' | 'perfil' | 'sorteo' | 'checkout';

interface Props {
  correoActual: string;
  variante: Variante;
  /** Ruta interna a la que vuelve el cliente tras tocar el enlace del correo (/sorteo, /checkout). */
  destino?: string | null;
  /** Avisa al componente padre cuando el correo cambió en la base. */
  onActualizado?: (nuevoCorreo: string) => void | Promise<void>;
  /** Cuando el registro del sorteo ya cerró pero aún falta el Live (G-81). */
  sorteoCerrado?: boolean;
}

/**
 * G-81 (Propuesta A): permite a un cliente con cuenta sin verificar reenviar el enlace o corregir
 * un error de tipeo en su correo en línea, sin salir de donde está (registro, Mi perfil, checkout o sorteo).
 * Usa contenedor <div> (nunca <form>) para poder vivir dentro de formularios como DatosPersonales o Checkout.
 */
export default function CorregirCorreoSinVerificar({
  correoActual,
  variante,
  destino = null,
  onActualizado,
  sorteoCerrado = false,
}: Props) {
  const { update: actualizarSesion } = useSession();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const [correoLocal, setCorreoLocal] = useState<string | null>(null);
  const correoVisible = correoLocal ?? correoActual;
  const [editando, setEditando] = useState(false);
  const [nuevoCorreo, setNuevoCorreo] = useState(correoActual);
  const [error, setError] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [reenviando, setReenviando] = useState(false);

  useEffect(() => {
    if (editando) {
      inputRef.current?.focus();
    }
  }, [editando]);

  const sugerencia = sugerirCorreo(nuevoCorreo);

  const abrirEditor = () => {
    setNuevoCorreo(correoVisible);
    setError('');
    setConfirmacion('');
    setEditando(true);
  };

  const cerrarEditor = () => {
    setEditando(false);
    setError('');
    setNuevoCorreo(correoVisible);
  };

  const reenviar = async () => {
    setReenviando(true);
    setError('');
    setConfirmacion('');
    try {
      const res = await fetch('/api/auth/resend-verification', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const msg = data.message || `Te enviamos un enlace nuevo a ${correoVisible}.`;
        toast.success(msg);
        setConfirmacion(msg);
      } else {
        const msg = data.error || 'No se pudo enviar el correo. Intenta de nuevo en un minuto.';
        toast.error(msg);
        setError(msg);
      }
    } catch {
      const msg = 'Sin conexión. Revisa tu internet e intenta de nuevo.';
      toast.error(msg);
      setError(msg);
    } finally {
      setReenviando(false);
    }
  };

  const guardar = async () => {
    setError('');
    setConfirmacion('');
    const validacion = correoSchema.safeParse(nuevoCorreo);
    if (!validacion.success) {
      setError(validacion.error.issues[0]?.message ?? 'Escribe un correo válido, por ejemplo nombre@gmail.com');
      inputRef.current?.focus();
      return;
    }
    const limpio = validacion.data;
    if (limpio === correoVisible.trim().toLowerCase()) {
      setError('Cambia al menos una letra o usa «Reenviar enlace».');
      inputRef.current?.focus();
      return;
    }

    setGuardando(true);
    try {
      const res = await fetch('/api/auth/correct-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: limpio, destino }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.error || 'No pudimos actualizar tu correo. Intenta de nuevo.';
        setError(msg);
        inputRef.current?.focus();
        return;
      }
      const actualizado = typeof data.email === 'string' ? data.email : limpio;
      setCorreoLocal(actualizado);
      setEditando(false);
      const msg = data.message || `Correo actualizado a ${actualizado} y enlace nuevo enviado.`;
      toast.success(msg);
      setConfirmacion(msg);
      await actualizarSesion().catch(() => {});
      await onActualizado?.(actualizado);
    } catch {
      setError('Sin conexión. Revisa tu internet e intenta de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  const editorEnLinea = editando ? (
    <div
      role="region"
      aria-label="Corregir correo"
      className="mt-3 rounded-xl border border-brand-300 bg-white p-3 text-left"
    >
      <label htmlFor={inputId} className={adminLabel}>
        Correo correcto
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        maxLength={255}
        value={nuevoCorreo}
        onChange={(e) => {
          setNuevoCorreo(e.target.value);
          if (error) setError('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void guardar();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            cerrarEditor();
          }
        }}
        disabled={guardando}
        placeholder="nombre@gmail.com"
        className={adminInput(Boolean(error))}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${inputId}-error` : `${inputId}-hint`}
      />
      {error ? (
        <p id={`${inputId}-error`} className={adminError}>
          {error}
        </p>
      ) : sugerencia ? (
        <p id={`${inputId}-hint`} className={adminHint}>
          ¿Quisiste decir{' '}
          <button
            type="button"
            onClick={() => setNuevoCorreo(sugerencia)}
            className="font-semibold text-brand-600 underline underline-offset-2"
          >
            {sugerencia}
          </button>
          ?
        </p>
      ) : (
        <p id={`${inputId}-hint`} className={adminHint}>
          Enviamos un enlace nuevo y anulamos el anterior.
        </p>
      )}
      {/* Apilados en 360 px para que los textos no se partan en dos líneas */}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => void guardar()}
          disabled={guardando}
          className={`${adminPrimaryButton} w-full sm:flex-1`}
        >
          {guardando ? (
            <>
              <IconoCargando className="h-4 w-4 animate-spin" aria-hidden="true" />
              Guardando…
            </>
          ) : (
            'Guardar y enviar'
          )}
        </button>
        <button
          type="button"
          onClick={cerrarEditor}
          disabled={guardando}
          className={`${adminSecondaryButton} w-full sm:w-auto`}
        >
          Cancelar
        </button>
      </div>
    </div>
  ) : null;

  const avisoConfirmacion = confirmacion ? (
    <p className="mt-2.5 flex items-start gap-1.5 text-left text-xs font-semibold text-success-strong" role="status">
      <IconoCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{confirmacion}</span>
    </p>
  ) : null;

  const avisoErrorFuera = !editando && error ? (
    <p className="mt-2 text-left text-xs font-semibold text-deal" role="alert">
      {error}
    </p>
  ) : null;

  if (variante === 'registro') {
    return (
      <div className="mt-4 rounded-2xl border border-brand-200 bg-brand-50 p-4 text-center">
        <p className="break-words text-base font-bold text-brand-700 [overflow-wrap:anywhere]">
          {correoVisible}
        </p>
        <p className="mt-1.5 text-xs text-ink-soft">
          Revisa tu bandeja y Spam. Si lo escribiste mal, corrígelo ahora:
        </p>
        {!editando && (
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={abrirEditor}
              disabled={reenviando}
              className={`${adminSecondaryButton} w-full sm:w-auto`}
            >
              <IconoEditar className="h-4 w-4" aria-hidden="true" />
              Corregir correo
            </button>
            <button
              type="button"
              onClick={() => void reenviar()}
              disabled={reenviando}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-100 disabled:opacity-50 sm:w-auto"
            >
              {reenviando ? (
                <IconoCargando className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <IconoEnviar className="h-4 w-4" aria-hidden="true" />
              )}
              {reenviando ? 'Enviando…' : 'Reenviar enlace'}
            </button>
          </div>
        )}
        {editorEnLinea}
        {avisoConfirmacion}
        {avisoErrorFuera}
      </div>
    );
  }

  if (variante === 'checkout') {
    return (
      <div className="w-full max-w-sm mx-auto text-center">
        <div className="w-12 h-12 bg-brand-500 rounded-full flex items-center justify-center mx-auto mb-3 text-white shadow-sm">
          <IconoCorreo className="w-6 h-6" aria-hidden="true" />
        </div>
        <h3 className="text-base font-bold text-ink mb-1">Activa tu cuenta para pagar</h3>
        <p className="text-xs text-muted mb-3 [overflow-wrap:anywhere]">
          Toca el enlace del correo que te enviamos a{' '}
          <span className="font-semibold text-ink">{correoVisible}</span>. Al volver aquí, ya puedes pagar.
        </p>
        {!editando && (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void reenviar()}
              disabled={reenviando}
              className={`${adminPrimaryButton} w-full`}
            >
              {reenviando ? (
                <IconoCargando className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <IconoCorreo className="h-4 w-4" aria-hidden="true" />
              )}
              {reenviando ? 'Enviando…' : 'Reenviar el correo'}
            </button>
            <button
              type="button"
              onClick={abrirEditor}
              disabled={reenviando}
              className={`${adminSecondaryButton} w-full`}
            >
              <IconoEditar className="h-4 w-4" aria-hidden="true" />
              ¿Lo escribiste mal? Corregir correo
            </button>
            <Link
              href="/customer/profile?tab=datos"
              className="mt-1 inline-flex min-h-10 items-center justify-center gap-1.5 text-xs font-semibold text-brand-600 hover:underline"
            >
              <IconoCuenta className="h-4 w-4" aria-hidden="true" />
              Ir a Mi Cuenta
            </Link>
          </div>
        )}
        {editorEnLinea}
        {avisoConfirmacion}
        {avisoErrorFuera}
      </div>
    );
  }

  if (variante === 'sorteo') {
    return (
      <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50 p-3.5 text-sm text-brand-900">
        <div className="flex items-start gap-3">
          <IconoCorreo className={iconoAccion} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="leading-snug [overflow-wrap:anywhere]">
              {sorteoCerrado ? (
                <>
                  Tu correo{' '}
                  <strong className="font-semibold text-brand-800">{correoVisible}</strong>{' '}
                  aún está sin verificar. Actívalo o corrígelo antes del sorteo en vivo para recibir los avisos y confirmar tu participación.
                </>
              ) : (
                <>
                  Activa tu cuenta desde{' '}
                  <strong className="font-semibold text-brand-800">{correoVisible}</strong>: la necesitas para comprar y confirmar tus boletos.
                </>
              )}
            </p>
            {!editando && (
              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <button
                  type="button"
                  onClick={abrirEditor}
                  disabled={reenviando}
                  className={`${adminPrimaryButton} w-full sm:w-auto`}
                >
                  <IconoEditar className="h-4 w-4" aria-hidden="true" />
                  Corregir correo
                </button>
                <button
                  type="button"
                  onClick={() => void reenviar()}
                  disabled={reenviando}
                  className={`${adminSecondaryButton} w-full sm:w-auto`}
                >
                  {reenviando ? (
                    <IconoCargando className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <IconoEnviar className="h-4 w-4" aria-hidden="true" />
                  )}
                  {reenviando ? 'Enviando…' : 'Reenviar enlace'}
                </button>
              </div>
            )}
          </div>
        </div>
        {editorEnLinea}
        {avisoConfirmacion}
        {avisoErrorFuera}
      </div>
    );
  }

  // Variante 'perfil' (Mi perfil · DatosPersonales)
  return (
    <div className="mt-2.5 rounded-xl border border-brand-200 bg-brand-50 p-3.5">
      <p className="text-sm text-ink">
        <strong className="font-semibold">¿No te llegó el enlace?</strong> Revisa Spam o corrige tu correo si hubo un error al escribirlo.
      </p>
      {!editando && (
        <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            onClick={() => void reenviar()}
            disabled={reenviando}
            className={`${adminSecondaryButton} w-full sm:w-auto`}
          >
            {reenviando ? (
              <IconoCargando className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <IconoEnviar className="h-4 w-4" aria-hidden="true" />
            )}
            {reenviando ? 'Enviando…' : 'Reenviar correo'}
          </button>
          <button
            type="button"
            onClick={abrirEditor}
            disabled={reenviando}
            className={`${adminPrimaryButton} w-full sm:w-auto`}
          >
            <IconoEditar className="h-4 w-4" aria-hidden="true" />
            Corregir correo
          </button>
        </div>
      )}
      {editorEnLinea}
      {avisoConfirmacion}
      {avisoErrorFuera}
    </div>
  );
}
