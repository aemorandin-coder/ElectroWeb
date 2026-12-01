'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useCargarAlMontar } from '@/lib/hooks/useCargarAlMontar';

// G-78 / C-169: borrador automático en el navegador con `schemaVersion` y mezcla de valores por defecto.
const PREFIJO = 'es:borrador:';
const ESPERA_MS = 2_000;
const CADUCA_MS = 7 * 24 * 3_600_000;

export interface BorradorGuardado<T> {
  schemaVersion?: number;
  datos: T;
  base: T;
  baseVersion: string | null;
  guardadoEn: string;
}

function mezclarConDefaults<T>(valor: T, defaults?: T): T {
  if (!defaults || !valor || typeof valor !== 'object' || Array.isArray(valor)) return valor;
  return { ...defaults, ...valor };
}

function leer<T>(clave: string, schemaVersion?: number, defaults?: T): BorradorGuardado<T> | null {
  try {
    const crudo = localStorage.getItem(PREFIJO + clave);
    if (!crudo) return null;
    const borrador = JSON.parse(crudo) as BorradorGuardado<T>;
    if (!borrador?.datos || !borrador.guardadoEn || Date.now() - new Date(borrador.guardadoEn).getTime() > CADUCA_MS) {
      localStorage.removeItem(PREFIJO + clave);
      return null;
    }
    if (schemaVersion !== undefined && borrador.schemaVersion !== schemaVersion) {
      localStorage.removeItem(PREFIJO + clave);
      return null;
    }
    return {
      ...borrador,
      datos: mezclarConDefaults(borrador.datos, defaults),
      base: mezclarConDefaults(borrador.base, defaults),
    };
  } catch {
    return null;
  }
}

interface Opciones<T> {
  clave: string | null;
  datos: T | null;
  base: T | null;
  baseVersion: string | null;
  sucio: boolean;
  schemaVersion?: number;
  defaults?: T;
}

export function useBorradorLocal<T>({ clave, datos, base, baseVersion, sucio, schemaVersion, defaults }: Opciones<T>) {
  const [guardado, setGuardado] = useState<BorradorGuardado<T> | null>(null);

  useCargarAlMontar(() => {
    setGuardado(clave ? leer<T>(clave, schemaVersion, defaults) : null);
  }, [clave, schemaVersion]);

  const borrador = guardado !== null && JSON.stringify(guardado.datos) !== JSON.stringify(datos) ? guardado : null;
  const pendiente = borrador !== null;

  const ultimo = useRef({ datos, base, baseVersion });
  useEffect(() => {
    ultimo.current = { datos, base, baseVersion };
  });

  useEffect(() => {
    if (!clave || !sucio || pendiente || !datos || !base) return;
    const temporizador = setTimeout(() => {
      try {
        const nuevo: BorradorGuardado<T> = {
          ...(schemaVersion !== undefined ? { schemaVersion } : {}),
          datos,
          base,
          baseVersion,
          guardadoEn: new Date().toISOString(),
        };
        localStorage.setItem(PREFIJO + clave, JSON.stringify(nuevo));
      } catch {
        // Sin almacenamiento disponible
      }
    }, ESPERA_MS);
    return () => clearTimeout(temporizador);
  }, [clave, sucio, pendiente, datos, base, baseVersion, schemaVersion]);

  useEffect(() => {
    if (!sucio) return;
    const aviso = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
    };
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [sucio]);

  const quitar = useCallback(() => {
    if (!clave) return;
    try {
      localStorage.removeItem(PREFIJO + clave);
    } catch {
      // Nada que quitar
    }
  }, [clave]);

  const limpiar = useCallback(() => {
    quitar();
    setGuardado(null);
  }, [quitar]);

  return { borrador, limpiar };
}
