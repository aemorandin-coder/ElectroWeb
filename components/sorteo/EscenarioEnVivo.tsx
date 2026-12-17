'use client';

// G-80: Escenario En Vivo en /sorteo para transmitir por TikTok Live e Instagram Live sin abrir el panel administrativo.
// - Dirección visual aprobada (Propuesta A · Estudio Broadcast): Double-Bezel blanco + reloj protagonista azul de marca +
//   logos oficiales a color de TikTok e Instagram + 3 pasos claros sin jerga ni píldoras rojas que aturdan.
// - Solo equipo (esAdmin): Semáforo Pre-Sorteo (órdenes sin confirmar PAID, reseñas pendientes, avisos), selector rápido de
//   hora del Live y Modo Pantalla Completa (ocultando todo lo administrativo) con Modo Ensayo y Sorteo Oficial en 4 actos.
// - Kit de marca estricto: solo brand-500/600/700 y sus claros, blanco, ink y success-strong. Píldoras siempre sólidas opacas.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import {
  IconoAgrandar, IconoCalendario, IconoChat, IconoCheck, IconoCerrar, IconoClientes, IconoCupon, IconoDescargar,
  IconoEnVivo, IconoFlechaArribaDerecha, IconoOcultar, IconoOrdenes, IconoParlante, IconoPlay, IconoPremio, IconoRepetir,
  IconoVerificado,
} from '@/components/iconos';
import BoletoEpico from '@/components/sorteo/BoletoEpico';
import { LogoInstagramColor, LogoTikTokColor } from '@/components/sorteo/LogosRedes';
import { dibujoDelSorteo } from '@/components/sorteo/MisBoletos';
import { FUNDIDO, diaLargo, nombreConLogo } from '@/components/sorteo/PremioSorteo';
import Container from '@/components/ui/Container';
import type { MisBoletosPublicos } from '@/lib/dto/sorteo';
import { useBodyScrollLock } from '@/lib/hooks/useBodyScrollLock';
import { prefiereMenosMovimiento } from '@/lib/motion/resorte';
import { horaLiveTexto, instanteLive } from '@/lib/sorteo/esquema';
import { partesDelPremio } from '@/lib/sorteo/premio';
import type { BoletoMuestraEnVivo, DatosEnVivoPublicos, EstadoPrevioSorteo } from '@/lib/sorteo/servidor';
import type { BoletoParaDibujar } from '@/lib/sorteo/dibujo';

type FaseEscenario = 'listo' | 'conteo' | 'girando' | 'ganador';

interface GanadorEscenario {
  codigo: string;
  correoTapado: string;
  origenLimpio: string;
  tipo: 'compra' | 'estrella' | 'resena' | 'amigos';
  boletos: number;
  huellaCorta: string;
  esSimulacro: boolean;
}

const ALTO_TARJETA = 84;
const ESPACIO_TARJETA = 10;
const PASO_CARRIL = ALTO_TARJETA + ESPACIO_TARJETA;
const TOTAL_CARRIL = 76;
const INDICE_GANADOR = 68;
const DURACION_GIRO_MS = 6800;
const DEMORA_CORREO_EN_VIVO_MS = 12_000;

const ETIQUETA_TIPO: Record<BoletoMuestraEnVivo['tipo'], string> = {
  compra: 'Compra',
  estrella: 'Producto estrella',
  resena: 'Reseña',
  amigos: 'Invitó amigos',
};

const COLORES_CONFETI = ['#ffffff', '#2a63cd', '#aac1eb', '#7599de', '#d4e0f5'] as const;

const BOLETOS_DEMO_ENSAYO: BoletoMuestraEnVivo[] = [
  { codigo: 'E5A-9K2', correoTapado: 'ca***@gmail.com', tipo: 'compra' },
  { codigo: 'M7P-4R8', correoTapado: 'ma***@hotmail.com', tipo: 'estrella' },
  { codigo: 'V3N-8T5', correoTapado: 'lu***@gmail.com', tipo: 'amigos' },
  { codigo: 'K9D-2W6', correoTapado: 'an***@gmail.com', tipo: 'resena' },
  { codigo: 'B4H-6X3', correoTapado: 'jo***@icloud.com', tipo: 'compra' },
  { codigo: 'R8F-5Z9', correoTapado: 'so***@gmail.com', tipo: 'compra' },
];

/* ---------- Audio sintetizado limpio con Web Audio API (sin archivos ni dependencias) ---------- */
function crearSintetizador() {
  let ctx: AudioContext | null = null;
  const abrir = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  };
  return {
    beep(frecuencia: number, duracion = 0.14, volumen = 0.12) {
      const a = abrir();
      if (!a) return;
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(frecuencia, a.currentTime);
      gain.gain.setValueAtTime(0.001, a.currentTime);
      gain.gain.exponentialRampToValueAtTime(volumen, a.currentTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, a.currentTime + duracion);
      osc.connect(gain);
      gain.connect(a.destination);
      osc.start();
      osc.stop(a.currentTime + duracion + 0.02);
    },
    tick(velocidad01: number) {
      const a = abrir();
      if (!a) return;
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520 + velocidad01 * 240, a.currentTime);
      gain.gain.setValueAtTime(0.001, a.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.08, a.currentTime + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.045);
      osc.connect(gain);
      gain.connect(a.destination);
      osc.start();
      osc.stop(a.currentTime + 0.05);
    },
    fanfarria() {
      const a = abrir();
      if (!a) return;
      const notas = [523.25, 659.25, 783.99, 1046.5];
      notas.forEach((freq, i) => {
        const inicio = a.currentTime + i * 0.095;
        const osc = a.createOscillator();
        const gain = a.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, inicio);
        gain.gain.setValueAtTime(0.001, inicio);
        gain.gain.exponentialRampToValueAtTime(0.14, inicio + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, inicio + 0.65);
        osc.connect(gain);
        gain.connect(a.destination);
        osc.start(inicio);
        osc.stop(inicio + 0.68);
      });
    },
    cerrar() {
      if (ctx) {
        void ctx.close().catch(() => undefined);
        ctx = null;
      }
    },
  };
}

function construirCarril(muestra: BoletoMuestraEnVivo[], ganador: BoletoMuestraEnVivo): BoletoMuestraEnVivo[] {
  const fuente = muestra.length > 0 ? muestra : BOLETOS_DEMO_ENSAYO;
  const carril: BoletoMuestraEnVivo[] = [];
  for (let i = 0; i < TOTAL_CARRIL; i++) {
    if (i === INDICE_GANADOR) {
      carril.push(ganador);
    } else {
      const idx = (i * 7 + (i % 5) * 3) % fuente.length;
      const candidato = fuente[idx];
      // Evitamos repetir exactamente el boleto ganador justo al lado para más tensión visual
      if (Math.abs(i - INDICE_GANADOR) <= 2 && candidato.codigo === ganador.codigo && fuente.length > 1) {
        carril.push(fuente[(idx + 1) % fuente.length]);
      } else {
        carril.push(candidato);
      }
    }
  }
  return carril;
}

function tiempoRestante(objetivoMs: number, ahoraMs: number) {
  const diff = Math.max(0, objetivoMs - ahoraMs);
  const s = Math.floor(diff / 1000);
  return {
    terminado: diff === 0,
    dias: Math.floor(s / 86400),
    horas: Math.floor((s % 86400) / 3600),
    minutos: Math.floor((s % 3600) / 60),
    segundos: s % 60,
  };
}

function diaConSemana(fecha: Date): string {
  const txt = new Intl.DateTimeFormat('es-VE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Caracas',
  }).format(fecha);
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

function urlSeguraRed(url: string | null | undefined): string | null {
  if (!url) return null;
  const limpio = url.trim();
  return /^https?:\/\//i.test(limpio) ? limpio : null;
}

export default function EscenarioEnVivo({
  inicial,
  esAdmin,
  sorteoDibujo,
  redes = {},
}: {
  inicial: DatosEnVivoPublicos;
  esAdmin: boolean;
  sorteoDibujo: MisBoletosPublicos['sorteo'];
  redes?: { tiktok?: string | null; instagram?: string | null };
}) {
  const router = useRouter();
  const [datos, setDatos] = useState<DatosEnVivoPublicos>(inicial);
  // null en SSR para evitar hydration mismatch (#418) con el contador de segundos
  const [ahora, setAhora] = useState<number | null>(null);
  const [pantallaCompleta, setPantallaCompleta] = useState(false);

  // Estado del Semáforo Pre-Sorteo (solo admin)
  const [previo, setPrevio] = useState<EstadoPrevioSorteo | null>(null);
  const [cargandoPrevio, setCargandoPrevio] = useState(esAdmin && inicial.estado !== 'sorteado');
  const [horaInput, setHoraInput] = useState(inicial.horaLive || '19:30');
  const [guardandoHora, setGuardandoHora] = useState(false);

  // Estado del Escenario en Pantalla Completa
  const [fase, setFase] = useState<FaseEscenario>('listo');
  const [cuenta, setCuenta] = useState<number>(3);
  const [sonido, setSonido] = useState(true);
  const [confirmandoOficial, setConfirmandoOficial] = useState(false);
  const [errorEscenario, setErrorEscenario] = useState<string | null>(null);
  const [esSimulacroActivo, setEsSimulacroActivo] = useState(false);
  const [ganadorActual, setGanadorActual] = useState<GanadorEscenario | null>(() =>
    inicial.ganador
      ? {
          codigo: inicial.ganador.codigo,
          correoTapado: inicial.ganador.correoTapado,
          origenLimpio: inicial.ganador.origenLimpio,
          tipo: inicial.ganador.tipo,
          boletos: inicial.ganador.boletos,
          huellaCorta: inicial.ganador.huellaCorta,
          esSimulacro: false,
        }
      : null,
  );
  const [carril, setCarril] = useState<BoletoMuestraEnVivo[]>(() =>
    construirCarril(inicial.muestraBoletos, inicial.muestraBoletos[0] ?? BOLETOS_DEMO_ENSAYO[0]),
  );
  const [indiceCarril, setIndiceCarril] = useState(0);
  const [desplazamientoPx, setDesplazamientoPx] = useState(0);

  const synthRef = useRef<ReturnType<typeof crearSintetizador> | null>(null);
  const rafRef = useRef<number>(0);
  const timeoutsRef = useRef<number[]>([]);
  const confetiCanvasRef = useRef<HTMLCanvasElement>(null);
  const necesitoRefreshRef = useRef(false);

  useBodyScrollLock(pantallaCompleta);

  const limpiarTemporizadores = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    for (const id of timeoutsRef.current) window.clearTimeout(id);
    timeoutsRef.current = [];
  }, []);

  useEffect(() => {
    synthRef.current = crearSintetizador();
    return () => {
      limpiarTemporizadores();
      synthRef.current?.cerrar();
    };
  }, [limpiarTemporizadores]);

  // Reloj 1 s para la cuenta regresiva en sala de espera (arranca tras montar para cero mismatch SSR/cliente)
  useEffect(() => {
    if (datos.estado !== 'espera') return;
    const primero = window.setTimeout(() => setAhora(Date.now()), 0);
    const id = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => {
      window.clearTimeout(primero);
      window.clearInterval(id);
    };
  }, [datos.estado]);

  // Polling ligero cada 5 s para espectadores en sala de espera (se pausa si cambian de pestaña o están girando en vivo)
  useEffect(() => {
    if (datos.estado !== 'espera' || fase === 'conteo' || fase === 'girando') return;
    let cancelado = false;
    const consultar = async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      try {
        const r = await fetch('/api/sorteo/en-vivo', { cache: 'no-store' });
        if (!r.ok || cancelado) return;
        const nuevo = (await r.json()) as { sorteo: DatosEnVivoPublicos | null };
        if (!nuevo.sorteo || cancelado) return;
        setDatos(nuevo.sorteo);
        if (nuevo.sorteo.estado === 'sorteado' && nuevo.sorteo.ganador) {
          setGanadorActual({
            codigo: nuevo.sorteo.ganador.codigo,
            correoTapado: nuevo.sorteo.ganador.correoTapado,
            origenLimpio: nuevo.sorteo.ganador.origenLimpio,
            tipo: nuevo.sorteo.ganador.tipo,
            boletos: nuevo.sorteo.ganador.boletos,
            huellaCorta: nuevo.sorteo.ganador.huellaCorta,
            esSimulacro: false,
          });
          router.refresh();
        }
      } catch {
        // Silencioso: se vuelve a intentar en el siguiente ciclo
      }
    };
    const id = window.setInterval(() => void consultar(), 5000);
    return () => {
      cancelado = true;
      window.clearInterval(id);
    };
  }, [datos.estado, fase, router]);

  // Cargar Semáforo Pre-Sorteo para el equipo
  useEffect(() => {
    if (!esAdmin || datos.estado === 'sorteado') return;
    let vivo = true;
    fetch('/api/admin/sorteo/previo', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: EstadoPrevioSorteo | null) => {
        if (!vivo || !d || typeof d.ordenesPendientes !== 'number') return;
        setPrevio(d);
        if (d.horaLive) setHoraInput(d.horaLive);
      })
      .catch(() => undefined)
      .finally(() => {
        if (vivo) setCargandoPrevio(false);
      });
    return () => {
      vivo = false;
    };
  }, [esAdmin, datos.estado]);

  // Tecla Escape para cerrar pantalla completa (bloqueada durante el giro oficial)
  useEffect(() => {
    if (!pantallaCompleta) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if ((fase === 'conteo' || fase === 'girando') && !esSimulacroActivo) return;
      limpiarTemporizadores();
      setPantallaCompleta(false);
      setConfirmandoOficial(false);
      if (necesitoRefreshRef.current) {
        necesitoRefreshRef.current = false;
        router.refresh();
      }
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [pantallaCompleta, fase, esSimulacroActivo, limpiarTemporizadores, router]);

  // Ráfaga única de confeti en canvas con colores del kit de marca al revelar el ganador
  const dispararConfeti = useCallback(() => {
    if (prefiereMenosMovimiento()) return;
    const canvas = confetiCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const piezas = Array.from({ length: 90 }, (_, i) => {
      const angulo = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
      const vel = 420 + Math.random() * 520;
      return {
        x: W * (0.2 + (i % 3) * 0.3) + (Math.random() - 0.5) * 90,
        y: H * 0.48,
        vx: Math.cos(angulo) * vel,
        vy: Math.sin(angulo) * vel - 120,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 11,
        w: 7 + Math.random() * 6,
        h: 10 + Math.random() * 8,
        color: COLORES_CONFETI[i % COLORES_CONFETI.length],
      };
    });

    const inicio = performance.now();
    const paso = (ahoraMs: number) => {
      const dt = (ahoraMs - inicio) / 1000;
      if (dt > 3.2) {
        ctx.clearRect(0, 0, W, H);
        return;
      }
      ctx.clearRect(0, 0, W, H);
      const opacidad = dt > 2.2 ? Math.max(0, 1 - (dt - 2.2)) : 1;
      ctx.globalAlpha = opacidad;
      for (const p of piezas) {
        const x = p.x + p.vx * dt;
        const y = p.y + p.vy * dt + 780 * dt * dt;
        const rot = p.rot + p.vrot * dt;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      rafRef.current = requestAnimationFrame(paso);
    };
    rafRef.current = requestAnimationFrame(paso);
  }, []);

  const guardarHoraLive = async () => {
    setGuardandoHora(true);
    try {
      const r = await fetch('/api/admin/sorteo/previo', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ horaLive: horaInput }),
      });
      const d = (await r.json().catch(() => null)) as { horaLive?: string; error?: string } | null;
      if (!r.ok) {
        toast.error(d?.error || 'No se pudo guardar la hora');
        return;
      }
      const nueva = d?.horaLive || null;
      setDatos((prev) => ({ ...prev, horaLive: nueva }));
      setPrevio((prev) => (prev ? { ...prev, horaLive: nueva ?? '' } : prev));
      toast.success(nueva ? `Hora del Live guardada: ${horaLiveTexto(nueva)}` : 'Hora del Live borrada');
    } finally {
      setGuardandoHora(false);
    }
  };

  const abrirPantallaCompleta = (irAGanador = false) => {
    limpiarTemporizadores();
    setErrorEscenario(null);
    setConfirmandoOficial(false);
    if (irAGanador && datos.ganador) {
      setEsSimulacroActivo(false);
      setGanadorActual({
        codigo: datos.ganador.codigo,
        correoTapado: datos.ganador.correoTapado,
        origenLimpio: datos.ganador.origenLimpio,
        tipo: datos.ganador.tipo,
        boletos: datos.ganador.boletos,
        huellaCorta: datos.ganador.huellaCorta,
        esSimulacro: false,
      });
      setFase('ganador');
    } else {
      setFase('listo');
      setDesplazamientoPx(0);
      setIndiceCarril(0);
    }
    setPantallaCompleta(true);
  };

  const cerrarPantallaCompleta = () => {
    if ((fase === 'conteo' || fase === 'girando') && !esSimulacroActivo) return;
    limpiarTemporizadores();
    setPantallaCompleta(false);
    setConfirmandoOficial(false);
    if (necesitoRefreshRef.current) {
      necesitoRefreshRef.current = false;
      router.refresh();
    }
  };

  /** Ejecuta la secuencia de 4 actos: conteo 3-2-1 → giro físico de tómbola → revelación Boleto Épico */
  const ejecutarSecuencia = useCallback(
    async (oficial: boolean) => {
      limpiarTemporizadores();
      setErrorEscenario(null);
      setConfirmandoOficial(false);
      setEsSimulacroActivo(!oficial);

      const reducido = prefiereMenosMovimiento();
      const muestra = datos.muestraBoletos.length > 0 ? datos.muestraBoletos : BOLETOS_DEMO_ENSAYO;

      // Para simulacro elegimos ganador inmediato en el navegador (nunca toca la base de datos)
      let promesaOficial: Promise<GanadorEscenario> | null = null;
      let resultadoSimulacro: GanadorEscenario | null = null;

      if (!oficial) {
        const elegido = muestra[Math.floor(Math.random() * muestra.length)];
        resultadoSimulacro = {
          codigo: elegido.codigo,
          correoTapado: elegido.correoTapado,
          origenLimpio: ETIQUETA_TIPO[elegido.tipo] === 'Compra' ? 'Compra en Electro Shop' : ETIQUETA_TIPO[elegido.tipo],
          tipo: elegido.tipo,
          boletos: Math.max(datos.totalBoletos, muestra.length),
          huellaCorta: 'SIMULACRO-PRUEBA',
          esSimulacro: true,
        };
      }

      const lanzarGiro = async () => {
        setFase('girando');
        setDesplazamientoPx(0);
        setIndiceCarril(0);

        if (oficial) {
          promesaOficial = fetch('/api/admin/sorteo/sortear', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sorteoId: datos.sorteoId, demoraCorreoMs: DEMORA_CORREO_EN_VIVO_MS }),
          }).then(async (r) => {
            const d = (await r.json().catch(() => null)) as {
              error?: string;
              ganadorCodigo?: string;
              ganadorTapado?: string;
              origenLimpio?: string;
              tipo?: BoletoMuestraEnVivo['tipo'];
              boletos?: number;
              huellaCorta?: string;
            } | null;
            if (!r.ok || !d?.ganadorCodigo) {
              throw new Error(d?.error || 'No se pudo realizar el sorteo');
            }
            return {
              codigo: d.ganadorCodigo,
              correoTapado: d.ganadorTapado ?? 'ga***@correo.com',
              origenLimpio: d.origenLimpio ?? 'Compra en Electro Shop',
              tipo: d.tipo ?? 'compra',
              boletos: d.boletos ?? datos.totalBoletos,
              huellaCorta: d.huellaCorta ?? '',
              esSimulacro: false,
            };
          });
        }

        let ganadorFinal: GanadorEscenario;
        try {
          ganadorFinal = oficial ? await (promesaOficial as Promise<GanadorEscenario>) : (resultadoSimulacro as GanadorEscenario);
        } catch (err) {
          setFase('listo');
          setErrorEscenario(err instanceof Error ? err.message : 'No se pudo completar el sorteo');
          return;
        }

        const carrilFinal = construirCarril(muestra, {
          codigo: ganadorFinal.codigo,
          correoTapado: ganadorFinal.correoTapado,
          tipo: ganadorFinal.tipo,
        });
        setCarril(carrilFinal);

        if (oficial) {
          necesitoRefreshRef.current = true;
          setDatos((prev) => ({
            ...prev,
            estado: 'sorteado',
            totalBoletos: ganadorFinal.boletos,
            ganador: {
              codigo: ganadorFinal.codigo,
              correoTapado: ganadorFinal.correoTapado,
              origenLimpio: ganadorFinal.origenLimpio,
              tipo: ganadorFinal.tipo,
              boletos: ganadorFinal.boletos,
              huellaCorta: ganadorFinal.huellaCorta,
              sorteadoAt: new Date().toISOString(),
            },
          }));
        }

        if (reducido) {
          setIndiceCarril(INDICE_GANADOR);
          setDesplazamientoPx(INDICE_GANADOR * PASO_CARRIL);
          setGanadorActual(ganadorFinal);
          setFase('ganador');
          if (sonido) synthRef.current?.fanfarria();
          return;
        }

        const inicioGiro = performance.now();
        const destinoPx = INDICE_GANADOR * PASO_CARRIL;
        let ultimoPaso = -1;

        const animar = (ahoraMs: number) => {
          const u = Math.min(1, (ahoraMs - inicioGiro) / DURACION_GIRO_MS);
          // Desaceleración suave tipo tómbola mecánica: 1 - (1 - u)^4
          const progreso = 1 - Math.pow(1 - u, 4);
          const px = progreso * destinoPx;
          const idxActual = Math.min(TOTAL_CARRIL - 1, Math.round(px / PASO_CARRIL));
          setDesplazamientoPx(px);
          if (idxActual !== ultimoPaso) {
            ultimoPaso = idxActual;
            setIndiceCarril(idxActual);
            if (sonido) synthRef.current?.tick(1 - u);
          }
          if (u < 1) {
            rafRef.current = requestAnimationFrame(animar);
          } else {
            setGanadorActual(ganadorFinal);
            setFase('ganador');
            if (sonido) synthRef.current?.fanfarria();
            // Disparamos el confeti un frame después de montar el canvas de ganador
            const tid = window.setTimeout(() => dispararConfeti(), 40);
            timeoutsRef.current.push(tid);
          }
        };
        rafRef.current = requestAnimationFrame(animar);
      };

      if (reducido) {
        await lanzarGiro();
        return;
      }

      // Acto 2: Cuenta regresiva 3 · 2 · 1
      setFase('conteo');
      setCuenta(3);
      if (sonido) synthRef.current?.beep(440);
      timeoutsRef.current.push(
        window.setTimeout(() => {
          setCuenta(2);
          if (sonido) synthRef.current?.beep(520);
        }, 850),
        window.setTimeout(() => {
          setCuenta(1);
          if (sonido) synthRef.current?.beep(660);
        }, 1700),
        window.setTimeout(() => {
          if (sonido) synthRef.current?.beep(880, 0.22, 0.14);
          void lanzarGiro();
        }, 2550),
      );
    },
    [datos.muestraBoletos, datos.sorteoId, datos.totalBoletos, dispararConfeti, limpiarTemporizadores, sonido],
  );

  const fechaResultado = useMemo(() => new Date(datos.resultadoEl), [datos.resultadoEl]);
  const fechaCierre = useMemo(() => new Date(datos.hasta), [datos.hasta]);
  const fechaLiveLarga = useMemo(() => diaConSemana(fechaResultado), [fechaResultado]);
  const horaFormateada = horaLiveTexto(datos.horaLive);
  const instanteObjetivo = useMemo(() => instanteLive(fechaResultado, datos.horaLive).getTime(), [fechaResultado, datos.horaLive]);
  const falta = useMemo(
    () => (ahora === null ? null : tiempoRestante(instanteObjetivo, ahora)),
    [instanteObjetivo, ahora],
  );
  const { nombre: nombrePremio } = partesDelPremio(datos.premio);
  const premioCortoTitulo = useMemo(() => {
    const limpio = nombrePremio.replace(/\bSony\b/gi, '').replace(/\s+/g, ' ').trim();
    return limpio || datos.nombreCorto || 'premio';
  }, [nombrePremio, datos.nombreCorto]);
  const urlTikTok = urlSeguraRed(redes.tiktok);
  const urlInstagram = urlSeguraRed(redes.instagram);

  // Datos para dibujar el Boleto Épico del ganador dentro del Escenario En Vivo
  const boletoGanadorParaDibujo = useMemo<{ boleto: BoletoParaDibujar; sorteo: ReturnType<typeof dibujoDelSorteo> } | null>(() => {
    if (!ganadorActual) return null;
    return {
      boleto: {
        codigo: ganadorActual.codigo,
        tipo: ganadorActual.tipo,
        origen: ganadorActual.origenLimpio,
        n: 1,
        total: Math.max(1, ganadorActual.boletos),
      },
      sorteo: dibujoDelSorteo(sorteoDibujo, ganadorActual.correoTapado),
    };
  }, [ganadorActual, sorteoDibujo]);

  const totalPendientesSemaforo = (previo?.ordenesPendientes ?? 0) + (previo?.resenasPendientes ?? 0) + (previo?.participantesConAviso ?? 0);

  return (
    <>
      <Container className={datos.estado === 'espera' ? 'pt-8' : 'pt-6'}>
        <div className="space-y-4">
          {/* Barra / Semáforo exclusivo para el equipo (oculto para clientes y oculto en Pantalla Completa) */}
          {esAdmin && (
            <section
              aria-label="Control del sorteo en vivo para el equipo"
              className="rounded-2xl border border-brand-200 bg-brand-50 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white">
                    <IconoEnVivo className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-full bg-brand-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                        Solo equipo
                      </span>
                      <h2 className="text-base font-bold text-ink">Control del Escenario En Vivo</h2>
                      {datos.estado !== 'sorteado' && previo && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold text-white ${
                            totalPendientesSemaforo === 0 ? 'bg-success-strong' : 'bg-brand-500'
                          }`}
                        >
                          <IconoCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          {totalPendientesSemaforo === 0 ? 'Todo listo para el Live' : `${totalPendientesSemaforo} pendiente${totalPendientesSemaforo === 1 ? '' : 's'} por revisar`}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-ink-soft">
                      Transmite directamente desde esta página en Modo Pantalla Completa sin exponer el panel administrativo.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {datos.estado !== 'sorteado' ? (
                    <button
                      type="button"
                      onClick={() => abrirPantallaCompleta(false)}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white transition-transform hover:bg-brand-600 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 motion-reduce:transition-none"
                    >
                      <IconoAgrandar className="h-4 w-4" aria-hidden="true" />
                      {datos.estado === 'espera' ? 'Abrir Escenario En Vivo' : 'Ensayar Escenario En Vivo'}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => abrirPantallaCompleta(true)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600"
                      >
                        <IconoAgrandar className="h-4 w-4" aria-hidden="true" /> Pantalla de ganador
                      </button>
                      <a
                        href="/api/admin/sorteo/acta?formato=csv"
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-100"
                      >
                        <IconoDescargar className="h-4 w-4" aria-hidden="true" /> Acta CSV
                      </a>
                      <a
                        href="/api/admin/sorteo/acta?formato=completo"
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-100"
                      >
                        <IconoVerificado className="h-4 w-4" aria-hidden="true" /> Acta SHA-256
                      </a>
                    </>
                  )}
                </div>
              </div>

              {datos.estado !== 'sorteado' && (
                <div className="mt-4 grid gap-3 border-t border-brand-200 pt-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                  {/* Semáforo Pre-Sorteo */}
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <SemaforoItem
                      icono={IconoOrdenes}
                      etiqueta="Órdenes sin confirmar"
                      cantidad={previo?.ordenesPendientes ?? null}
                      cargando={cargandoPrevio}
                      href="/admin/orders"
                      okTexto="Todas confirmadas"
                      pendienteTexto="Confirmar pagos"
                    />
                    <SemaforoItem
                      icono={IconoChat}
                      etiqueta="Reseñas por aprobar"
                      cantidad={previo?.resenasPendientes ?? null}
                      cargando={cargandoPrevio}
                      href="/admin/reviews"
                      okTexto="Sin pendientes"
                      pendienteTexto="Revisar reseñas"
                    />
                    <SemaforoItem
                      icono={IconoClientes}
                      etiqueta="Avisos de invitados"
                      cantidad={previo?.participantesConAviso ?? null}
                      cargando={cargandoPrevio}
                      href="/admin/discount-requests?vista=sorteo"
                      okTexto="Sin alertas"
                      pendienteTexto="Ver en tablero"
                    />
                  </div>

                  {/* Selector rápido de hora del Live */}
                  <div className="flex flex-wrap items-end gap-2 rounded-xl border border-brand-200 bg-white p-3">
                    <div>
                      <label htmlFor="hora-live-rapida" className="block text-xs font-semibold text-ink-soft">
                        Hora del Live (VE)
                      </label>
                      <input
                        id="hora-live-rapida"
                        type="time"
                        value={horaInput}
                        onChange={(e) => setHoraInput(e.target.value)}
                        className="mt-1 h-9 rounded-lg border border-line-strong bg-white px-2.5 text-sm font-semibold text-ink focus:border-brand-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={guardandoHora}
                      onClick={() => void guardarHoraLive()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-500 px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-600 disabled:opacity-60"
                    >
                      {guardandoHora ? 'Guardando…' : 'Guardar hora'}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Vista pública cuando está ABIERTO: Propuesta A compacta (Double-Bezel blanco + logos oficiales a color) */}
          {datos.estado === 'abierto' && (
            <section
              aria-label="Transmisión en vivo del sorteo"
              className="rounded-[1.65rem] border border-brand-200 bg-brand-100 p-1.5 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-5 rounded-[1.25rem] bg-white px-5 py-5 sm:px-7 sm:py-6">
                <div className="min-w-0 max-w-xl space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-700 px-3.5 py-1.5 text-xs font-bold text-white">
                      <IconoCalendario className="h-3.5 w-3.5" aria-hidden="true" />
                      {fechaLiveLarga}{horaFormateada ? ` · ${horaFormateada} VE` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white">
                      <IconoCupon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="tabular-nums">{datos.totalBoletos}</span> {datos.totalBoletos === 1 ? 'boleto' : 'boletos'} en juego
                    </span>
                  </div>
                  <h2 className="text-xl font-bold leading-snug tracking-tight text-ink sm:text-2xl">
                    Elegimos al ganador en vivo por TikTok e Instagram
                  </h2>
                  <p className="text-sm leading-relaxed text-ink-soft">
                    Aún tienes chance hasta el <strong className="font-semibold text-ink">{diaLargo(fechaCierre)}</strong> a medianoche. El boleto ganador sale en cámara y aparece aquí al instante.
                  </p>
                </div>

                <div className="grid w-full gap-2.5 sm:w-auto sm:grid-cols-2">
                  <TarjetaRed
                    plataforma="tiktok"
                    href={urlTikTok}
                    subtitulo={horaFormateada ? `En vivo · ${horaFormateada}` : 'Transmisión oficial'}
                    chica
                  />
                  <TarjetaRed
                    plataforma="instagram"
                    href={urlInstagram}
                    subtitulo={horaFormateada ? `En vivo · ${horaFormateada}` : 'Transmisión oficial'}
                    chica
                  />
                </div>
              </div>
            </section>
          )}

          {/* Vista pública cuando YA CERRÓ (EN ESPERA): Propuesta A · Estudio Broadcast (Double-Bezel Blanco + Reloj Protagonista Azul) */}
          {datos.estado === 'espera' && (
            <section
              aria-labelledby="sala-espera-titulo"
              className="rounded-[1.75rem] border border-brand-200 bg-brand-100 p-1.5 shadow-sm"
            >
              <div className="overflow-hidden rounded-[1.35rem] bg-white">
                <div className="grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.92fr)]">
                  {/* Columna izquierda blanca: promesa clara + accesos con logos oficiales a color */}
                  <div className="flex flex-col justify-between gap-6 p-5 sm:p-8 lg:p-9">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-700 px-3.5 py-1.5 text-xs font-bold text-white">
                          <IconoEnVivo className="h-3.5 w-3.5" aria-hidden="true" />
                          {fechaLiveLarga}{horaFormateada ? ` · ${horaFormateada} VE` : ''}
                        </span>
                      </div>
                      <h2
                        id="sala-espera-titulo"
                        className="mt-4 text-2xl font-bold leading-[1.08] tracking-tight text-ink sm:text-4xl"
                      >
                        Esta {premioCortoTitulo} se sortea <span className="text-brand-500">en vivo</span>
                      </h2>
                      <p className="mt-3 max-w-[50ch] text-sm leading-relaxed text-ink-soft sm:text-base">
                        Giramos todos los boletos reales en cámara, sin ruletas externas. Si sale tu código, queda publicado aquí al instante y te escribimos al correo.
                      </p>
                    </div>

                    <div>
                      <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted">
                        Conéctate gratis a la transmisión
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <TarjetaRed
                          plataforma="tiktok"
                          href={urlTikTok}
                          subtitulo={horaFormateada ? `Ver en vivo · ${horaFormateada}` : 'Ver en vivo'}
                        />
                        <TarjetaRed
                          plataforma="instagram"
                          href={urlInstagram}
                          subtitulo={horaFormateada ? `Ver en vivo · ${horaFormateada}` : 'Ver en vivo'}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Columna derecha azul de marca: reloj protagonista + contadores */}
                  <div className="flex flex-col justify-between gap-6 bg-brand-700 p-5 text-white sm:p-8">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold uppercase tracking-[0.12em] text-brand-200">
                          {falta?.terminado ? 'Transmisión en curso' : 'Cuenta regresiva al Live'}
                        </p>
                        <span className="inline-flex items-center rounded-full bg-brand-500 px-3 py-1 text-xs font-semibold text-white">
                          Hora Venezuela
                        </span>
                      </div>

                      {falta?.terminado ? (
                        <div className="mt-4 rounded-2xl bg-white p-5 text-center text-brand-700 shadow-sm">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-700 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
                            <IconoEnVivo className="h-3.5 w-3.5" aria-hidden="true" /> En transmisión
                          </span>
                          <p className="mt-3 text-lg font-bold text-ink">Esperando el giro oficial</p>
                          <p className="mt-1 text-xs text-ink-soft">Esta página se actualiza sola apenas salga el boleto ganador.</p>
                        </div>
                      ) : (
                        <div className="mt-4 grid grid-cols-4 gap-2">
                          <BloqueTiempo valor={falta ? falta.dias : null} etiqueta="Días" />
                          <BloqueTiempo valor={falta ? falta.horas : null} etiqueta="Horas" />
                          <BloqueTiempo valor={falta ? falta.minutos : null} etiqueta="Min" />
                          <BloqueTiempo valor={falta ? falta.segundos : null} etiqueta="Seg" />
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 border-t border-brand-600 pt-5">
                      <div className="rounded-2xl bg-brand-600 px-4 py-3">
                        <p className="text-2xl font-bold leading-none text-white tabular-nums">{datos.totalBoletos}</p>
                        <p className="mt-1 text-xs text-brand-200">Boletos en la tómbola</p>
                      </div>
                      <div className="rounded-2xl bg-brand-600 px-4 py-3">
                        <p className="text-2xl font-bold leading-none text-white tabular-nums">{datos.totalParticipantes}</p>
                        <p className="mt-1 text-xs text-brand-200">Participantes activos</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Franja inferior: 3 pasos simples con números blancos centrados */}
                <ol className="grid divide-y divide-brand-200 border-t border-line bg-brand-50 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
                  <PasoLive
                    numero="1"
                    titulo="Ten tus boletos a la mano"
                    detalle="Revisa tus códigos aquí abajo antes de empezar."
                  />
                  <PasoLive
                    numero="2"
                    titulo={horaFormateada ? `Entra al Live a las ${horaFormateada}` : 'Entra al Live oficial'}
                    detalle="Transmitimos al mismo tiempo por TikTok e Instagram."
                  />
                  <PasoLive
                    numero="3"
                    titulo="Ganador al instante"
                    detalle="Sale en cámara, aparece en esta página y recibe su correo."
                  />
                </ol>
              </div>
            </section>
          )}
        </div>
      </Container>

      {/* ================= MODO PANTALLA COMPLETA PARA TRANSMISIÓN EN VIVO ================= */}
      {pantallaCompleta && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Escenario En Vivo del Sorteo"
          className="fixed inset-0 z-[var(--z-popup)] flex flex-col overflow-y-auto bg-brand-700 text-white"
        >
          {/* Canvas de confeti (una sola ráfaga al revelar ganador) */}
          <canvas
            ref={confetiCanvasRef}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-20 h-full w-full"
          />

          {/* Barra superior limpia para cámara (sin píldoras rojas que aturdan) */}
          <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-brand-600 px-4 py-3 sm:px-8 sm:py-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-brand text-base tracking-wide text-white sm:text-xl">ELECTRO SHOP</span>
              {esSimulacroActivo && (fase === 'conteo' || fase === 'girando' || fase === 'ganador') ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
                  Simulacro de prueba
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
                  <IconoEnVivo className="h-3.5 w-3.5" aria-hidden="true" />
                  Sorteo en vivo
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-brand-700 tabular-nums sm:text-sm">
                <IconoCupon className="h-4 w-4 text-brand-500" aria-hidden="true" />
                {datos.totalBoletos} boletos
              </span>
              <span className="hidden items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-brand-700 tabular-nums sm:inline-flex sm:text-sm">
                <IconoClientes className="h-4 w-4 text-brand-500" aria-hidden="true" />
                {datos.totalParticipantes} participantes
              </span>
              <button
                type="button"
                onClick={cerrarPantallaCompleta}
                disabled={(fase === 'conteo' || fase === 'girando') && !esSimulacroActivo}
                aria-label="Salir de pantalla completa"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white transition-colors hover:bg-brand-500 disabled:opacity-40"
              >
                <IconoCerrar className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Escenario principal centrado */}
          <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-6 sm:px-8">
            <div className="w-full max-w-5xl">
              {/* ACTO 1: LISTO PARA SORTEAR */}
              {fase === 'listo' && (
                <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
                  <div className="text-center lg:text-left">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-200">{datos.titulo}</p>
                    <h2 className="mt-2 text-3xl font-bold leading-tight text-white sm:text-5xl">
                      {nombreConLogo(nombrePremio, datos.nombreCorto)}
                    </h2>
                    <p className="mt-3 text-base text-brand-100 sm:text-lg">
                      {datos.totalBoletos > 0
                        ? `Todo listo: ${datos.totalBoletos} ${datos.totalBoletos === 1 ? 'boleto oficial' : 'boletos oficiales'} participando al azar.`
                        : 'Aún no hay boletos cargados en este entorno. Puedes correr un simulacro de prueba.'}
                    </p>

                    <div className="mt-5 flex flex-wrap justify-center gap-2.5 lg:justify-start">
                      <span className="inline-flex items-center gap-2.5 rounded-xl bg-white py-1.5 pl-1.5 pr-3.5 text-sm font-bold text-ink">
                        <LogoTikTokColor chico />
                        TikTok Live
                      </span>
                      <span className="inline-flex items-center gap-2.5 rounded-xl bg-white py-1.5 pl-1.5 pr-3.5 text-sm font-bold text-ink">
                        <LogoInstagramColor chico />
                        Instagram Live
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-3.5 py-2 text-sm font-semibold text-white">
                        <IconoCalendario className="h-4 w-4" aria-hidden="true" />
                        {diaLargo(fechaResultado)}{horaFormateada ? ` · ${horaFormateada}` : ''}
                      </span>
                    </div>

                    {errorEscenario && (
                      <p role="alert" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-deal px-4 py-2.5 text-sm font-semibold text-white">
                        {errorEscenario}
                      </p>
                    )}
                  </div>

                  {/* Foto protagonista del premio */}
                  <div className="mx-auto w-full max-w-xs lg:max-w-none">
                    {datos.imagen ? (
                      <div className="relative mx-auto aspect-square w-52 sm:w-80">
                        <Image src={datos.imagen} alt={datos.premio} fill sizes="320px" className={`object-contain ${FUNDIDO}`} />
                      </div>
                    ) : (
                      <div className="flex aspect-square w-52 flex-col items-center justify-center rounded-3xl bg-brand-600 text-brand-100 sm:w-64">
                        <IconoPremio className="h-16 w-16" aria-hidden="true" />
                        <p className="mt-2 text-sm font-semibold">{datos.premio}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ACTO 2: CUENTA REGRESIVA 3 · 2 · 1 */}
              {fase === 'conteo' && (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <span className="inline-flex items-center rounded-full bg-brand-500 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-white">
                    {esSimulacroActivo ? 'Ensayo de prueba' : 'Sorteo oficial'}
                  </span>
                  <div
                    key={cuenta}
                    className="mt-6 flex h-44 w-44 items-center justify-center rounded-full bg-white text-8xl font-bold text-brand-700 shadow-2xl tabular-nums transition-transform duration-300 starting:scale-75 motion-reduce:transition-none sm:h-56 sm:w-56 sm:text-9xl"
                  >
                    {cuenta}
                  </div>
                  <p className="mt-6 text-lg font-semibold text-brand-100 sm:text-2xl">
                    {esSimulacroActivo ? 'Iniciando giro de ensayo…' : 'Mezclando todos los boletos oficiales…'}
                  </p>
                </div>
              )}

              {/* ACTO 3: TÓMBOLA DE BOLETOS EN MOVIMIENTO */}
              {fase === 'girando' && (
                <div className="mx-auto max-w-xl text-center">
                  <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white">
                      <IconoEnVivo className="h-3.5 w-3.5" aria-hidden="true" />
                      {esSimulacroActivo ? 'Giro de ensayo' : 'Escogiendo ganador al azar'}
                    </span>
                  </div>

                  {/* Ventana vertical de la tómbola (funciona igual de bien en móvil 360px y monitor 1440px) */}
                  <div className="relative mx-auto h-[22rem] w-full overflow-hidden rounded-3xl bg-brand-600 shadow-2xl sm:h-[25rem]">
                    {/* Punteros laterales fijos fuera de las tarjetas (nunca cruzan texto al girar) */}
                    <span aria-hidden="true" className="pointer-events-none absolute left-1.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 rotate-45 rounded-xs bg-white shadow" />
                    <span aria-hidden="true" className="pointer-events-none absolute right-1.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 rotate-45 rounded-xs bg-white shadow" />
                    <div
                      className="absolute inset-x-5 top-1/2 will-change-transform sm:inset-x-6"
                      style={{
                        transform: `translateY(${-(desplazamientoPx + ALTO_TARJETA / 2)}px)`,
                      }}
                    >
                      {carril.map((b, i) => {
                        const esCentro = i === indiceCarril;
                        return (
                          <div
                            key={`${i}-${b.codigo}`}
                            style={{ height: ALTO_TARJETA, marginBottom: ESPACIO_TARJETA }}
                            className={`flex items-center justify-between gap-3 rounded-2xl px-4 sm:px-6 ${
                              esCentro ? 'bg-white text-ink shadow-xl' : 'border border-brand-500 bg-brand-700 text-white'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                                  esCentro ? 'bg-brand-500 text-white' : 'bg-brand-600 text-white'
                                }`}
                              >
                                <IconoCupon className="h-5 w-5" aria-hidden="true" />
                              </span>
                              <div className="min-w-0 text-left">
                                <p className={`text-xl font-bold tracking-wider tabular-nums sm:text-2xl ${esCentro ? 'text-brand-700' : 'text-white'}`}>
                                  {b.codigo}
                                </p>
                                <p className={`truncate text-xs font-medium sm:text-sm ${esCentro ? 'text-ink-soft' : 'text-brand-100'}`}>
                                  {b.correoTapado}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                                esCentro ? 'bg-brand-700 text-white' : 'bg-brand-500 text-white'
                              }`}
                            >
                              {ETIQUETA_TIPO[b.tipo]}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <p className="mt-4 text-sm font-medium text-brand-100">
                    Azar criptográfico entre {datos.totalBoletos} boletos · electroshopve.com/sorteo
                  </p>
                </div>
              )}

              {/* ACTO 4: REVELACIÓN DEL BOLETO ÉPICO GANADOR */}
              {fase === 'ganador' && ganadorActual && (
                <div className="space-y-6 text-center">
                  <div className="flex flex-col items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white ${
                        ganadorActual.esSimulacro ? 'bg-brand-500' : 'bg-success-strong'
                      }`}
                    >
                      <IconoPremio className="h-4 w-4" aria-hidden="true" />
                      {ganadorActual.esSimulacro ? 'Simulacro de prueba · No es el ganador real' : 'Ganador oficial verificado'}
                    </span>
                    <h2 className="text-3xl font-bold leading-tight text-white sm:text-5xl">
                      {ganadorActual.esSimulacro ? '¡Así se verá el ganador!' : '¡Tenemos ganador!'}
                    </h2>
                  </div>

                  <div className="grid items-center gap-6 rounded-3xl bg-white p-5 text-ink shadow-2xl sm:p-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                    {/* Boleto Épico oficial del ganador */}
                    <div className="mx-auto w-full max-w-md py-2">
                      {boletoGanadorParaDibujo && (
                        <BoletoEpico
                          key={`${ganadorActual.codigo}-${ganadorActual.esSimulacro ? 'sim' : 'real'}`}
                          boleto={boletoGanadorParaDibujo.boleto}
                          sorteo={boletoGanadorParaDibujo.sorteo}
                          foto={sorteoDibujo.imagen}
                        />
                      )}
                    </div>

                    {/* Ficha pública de verificación inmediata */}
                    <div className="space-y-4 text-left">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted">Boleto ganador</p>
                        <p className="mt-1 text-4xl font-bold tracking-wider text-brand-700 tabular-nums sm:text-5xl">
                          {ganadorActual.codigo}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-brand-50 p-4">
                        <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">Cuenta ganadora</p>
                        <p className="mt-1 break-all text-xl font-bold text-ink sm:text-2xl">{ganadorActual.correoTapado}</p>
                        <p className="mt-1 text-sm font-medium text-ink-soft">
                          {ganadorActual.origenLimpio} · Entre {ganadorActual.boletos} boletos
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-700 px-3 py-1 font-semibold text-white">
                          <IconoVerificado className="h-3.5 w-3.5" aria-hidden="true" />
                          Huella SHA-256: {ganadorActual.huellaCorta || 'Verificada'}
                        </span>
                      </div>

                      <p className="text-sm font-medium text-ink-soft">
                        {ganadorActual.esSimulacro
                          ? 'Este fue un simulacro: ningún dato fue guardado ni se enviaron correos.'
                          : 'Ya quedó publicado en electroshopve.com/sorteo y los avisos por correo salen automáticamente en unos segundos.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </main>

          {/* Barra inferior discreta de controles del anfitrión */}
          {esAdmin && (
            <footer className="relative z-10 border-t border-brand-600 bg-brand-700 px-3 py-2.5 sm:px-8 sm:py-4">
              <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSonido((v) => !v)}
                    aria-label={sonido ? 'Silenciar sonido' : 'Activar sonido'}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-500 sm:px-3.5 sm:text-sm"
                  >
                    {sonido ? <IconoParlante className="h-4 w-4" aria-hidden="true" /> : <IconoOcultar className="h-4 w-4" aria-hidden="true" />}
                    <span>{sonido ? 'Sonido' : 'Silencio'}</span>
                  </button>

                  {datos.estado !== 'sorteado' && fase !== 'conteo' && fase !== 'girando' && (
                    <button
                      type="button"
                      onClick={() => void ejecutarSecuencia(false)}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-500 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-brand-600 sm:flex-initial sm:px-4 sm:text-sm"
                    >
                      {fase === 'ganador' ? <IconoRepetir className="h-4 w-4" aria-hidden="true" /> : <IconoPlay className="h-4 w-4" aria-hidden="true" />}
                      {fase === 'ganador' ? 'Repetir ensayo' : 'Ensayar (Simulacro)'}
                    </button>
                  )}

                  {fase === 'ganador' && esSimulacroActivo && (
                    <button
                      type="button"
                      onClick={() => {
                        setFase('listo');
                        setEsSimulacroActivo(false);
                      }}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-brand-500 sm:px-4 sm:text-sm"
                    >
                      Volver a la sala
                    </button>
                  )}
                </div>

                {/* Control oficial del sorteo */}
                <div className="flex flex-wrap items-center gap-2">
                  {datos.estado === 'abierto' && (
                    <span className="text-xs font-medium text-brand-200">
                      El botón oficial se habilita al cerrar el sorteo ({diaLargo(new Date(datos.hasta))}).
                    </span>
                  )}

                  {datos.estado === 'espera' && fase !== 'conteo' && fase !== 'girando' && (
                    confirmandoOficial ? (
                      <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl bg-brand-600 p-2 sm:w-auto">
                        <span className="px-2 text-xs font-bold text-white sm:text-sm">
                          ¿Confirmas sortear oficialmente? (Irreversible)
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void ejecutarSecuencia(true)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-bold text-brand-700 transition-transform active:scale-[0.98]"
                          >
                            <IconoPremio className="h-4 w-4" aria-hidden="true" /> Sí, sortear ahora
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmandoOficial(false)}
                            className="inline-flex min-h-10 items-center rounded-xl bg-brand-700 px-3 text-sm font-semibold text-white hover:bg-brand-500"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={datos.totalBoletos === 0}
                        onClick={() => setConfirmandoOficial(true)}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-brand-700 shadow-lg transition-transform hover:scale-[1.01] active:scale-[0.98] disabled:opacity-50 motion-reduce:transition-none sm:w-auto"
                      >
                        <IconoPremio className="h-5 w-5 text-brand-500" aria-hidden="true" />
                        Iniciar sorteo oficial
                      </button>
                    )
                  )}

                  {datos.estado === 'sorteado' && !esSimulacroActivo && (
                    <button
                      type="button"
                      onClick={cerrarPantallaCompleta}
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-brand-700 sm:w-auto"
                    >
                      Ver página oficial del sorteo
                    </button>
                  )}
                </div>
              </div>
            </footer>
          )}
        </div>
      )}
    </>
  );
}

function BloqueTiempo({ valor, etiqueta }: { valor: number | null; etiqueta: string }) {
  return (
    <div className="rounded-2xl bg-white px-2 py-3.5 text-center text-brand-700 shadow-sm sm:px-3">
      <span className="block text-2xl font-bold leading-none tracking-tight tabular-nums sm:text-3xl">
        {valor === null ? '--' : String(valor).padStart(2, '0')}
      </span>
      <span className="mt-1.5 block text-xs font-bold uppercase tracking-wider text-muted">{etiqueta}</span>
    </div>
  );
}

function TarjetaRed({
  plataforma,
  href,
  subtitulo,
  chica = false,
}: {
  plataforma: 'tiktok' | 'instagram';
  href: string | null;
  subtitulo: string;
  chica?: boolean;
}) {
  const titulo = plataforma === 'tiktok' ? 'TikTok Live' : 'Instagram Live';
  const contenido = (
    <>
      <span className="flex min-w-0 items-center gap-3">
        {plataforma === 'tiktok' ? <LogoTikTokColor chico={chica} /> : <LogoInstagramColor chico={chica} />}
        <span className="min-w-0 text-left">
          <span className="block truncate text-sm font-bold leading-tight text-ink">{titulo}</span>
          <span className="mt-0.5 block truncate text-xs text-muted">{subtitulo}</span>
        </span>
      </span>
      {href && (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:bg-brand-500 group-hover:text-white motion-reduce:transition-none">
          <IconoFlechaArribaDerecha className="h-4 w-4" aria-hidden="true" />
        </span>
      )}
    </>
  );

  const clases = `group flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-line-strong bg-surface px-3.5 py-2.5 text-ink transition-all duration-200 motion-reduce:transition-none ${
    href
      ? 'hover:border-brand-400 hover:bg-white hover:shadow-sm active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500'
      : ''
  }`;

  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={clases}>
        {contenido}
      </a>
    );
  }
  return <div className={clases}>{contenido}</div>;
}

function PasoLive({ numero, titulo, detalle }: { numero: string; titulo: string; detalle: string }) {
  return (
    <li className="flex items-start gap-3 px-5 py-4 sm:px-6">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-sm font-bold text-white tabular-nums">
        {numero}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-bold leading-snug text-ink">{titulo}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">{detalle}</p>
      </div>
    </li>
  );
}

function SemaforoItem({
  icono: Icono,
  etiqueta,
  cantidad,
  cargando,
  href,
  okTexto,
  pendienteTexto,
}: {
  icono: typeof IconoOrdenes;
  etiqueta: string;
  cantidad: number | null;
  cargando: boolean;
  href: string;
  okTexto: string;
  pendienteTexto: string;
}) {
  const listo = cantidad === 0;
  return (
    <div className="flex items-start justify-between gap-2 rounded-xl border border-brand-200 bg-white p-3">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="iconos-marca flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
          <Icono className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink">{etiqueta}</p>
          {cargando || cantidad === null ? (
            <p className="mt-0.5 text-xs text-muted">Revisando…</p>
          ) : listo ? (
            <p className="mt-0.5 text-xs font-semibold text-success-strong">{okTexto}</p>
          ) : (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-brand-700 px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                {cantidad}
              </span>
              <Link href={href} className="text-xs font-semibold text-brand-600 hover:underline">
                {pendienteTexto}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
