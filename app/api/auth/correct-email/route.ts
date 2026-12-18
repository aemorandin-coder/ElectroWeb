import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { normalizarCorreo } from '@/lib/correo';
import { sendVerificationEmail } from '@/lib/email-service';
import { checkRateLimit, getClientIP, getRateLimitHeaders } from '@/lib/rate-limit';
import { corregirCorreoSchema } from '@/lib/validations/registro';
import { origenPermitido } from '@/lib/origen-peticion';
import { rutaInternaSegura } from '@/lib/rutas';
import { tokenParaGuardar } from '@/lib/token-huella';

// G-81: permite al cliente corregir un error de tipeo en su correo únicamente mientras su cuenta siga sin verificar.
// Invalida enlaces anteriores de activación/recuperación, guarda el correo nuevo y envía un enlace fresco.
const LIMITE_POR_IP = { maxRequests: 25, windowSeconds: 60 * 60 };
const LIMITE_POR_USUARIO = { maxRequests: 3, windowSeconds: 60 * 60 };
// Respaldo en base de datos por si el servidor se reinicia: 1 del registro + hasta 3 correcciones + margen de reenvíos
const MAX_TOKENS_POR_HORA_BD = 6;

export async function POST(request: NextRequest) {
  try {
    // proxy.ts omite /api/auth/* por los callbacks OAuth de NextAuth: esta mutación sí valida el Origin aquí (C-285)
    const origenValido = origenPermitido({
      origin: request.headers.get('origin'),
      host: request.headers.get('x-forwarded-host') || request.headers.get('host'),
      permitidos: [process.env.NEXTAUTH_URL, process.env.NEXT_PUBLIC_BASE_URL, process.env.NEXT_PUBLIC_APP_URL, process.env.APP_URL],
    });
    if (!origenValido) {
      return NextResponse.json({ error: 'Origen no permitido' }, { status: 403 });
    }
    const clientIP = getClientIP(request);
    const limiteIp = checkRateLimit(clientIP, 'auth:correct-email:ip', LIMITE_POR_IP);
    if (!limiteIp.success) {
      return NextResponse.json(
        { error: 'Demasiados intentos. Espera unos minutos antes de volver a intentarlo.' },
        { status: 429, headers: getRateLimitHeaders(limiteIp, LIMITE_POR_IP) }
      );
    }

    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Inicia sesión para corregir tu correo.' },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        emailVerified: true,
        profile: { select: { accountStatus: true } },
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'No encontramos tu cuenta.' }, { status: 404 });
    }
    if (user.role !== 'USER') {
      return NextResponse.json(
        { error: 'Solo las cuentas de clientes pueden corregir su correo desde aquí.' },
        { status: 403 }
      );
    }
    if (user.profile?.accountStatus === 'SUSPENDED') {
      return NextResponse.json(
        { error: 'Tu cuenta está suspendida. Escríbenos por WhatsApp para ayudarte.' },
        { status: 403 }
      );
    }
    if (user.emailVerified) {
      return NextResponse.json(
        { error: 'Tu correo ya está verificado. Si necesitas cambiarlo, escríbenos por WhatsApp.' },
        { status: 409 }
      );
    }

    const body = await request.json().catch(() => null);
    const validacion = corregirCorreoSchema.safeParse(body);
    if (!validacion.success) {
      return NextResponse.json(
        { error: validacion.error.issues[0]?.message ?? 'Escribe un correo válido, por ejemplo nombre@gmail.com', field: 'email' },
        { status: 400 }
      );
    }

    const nuevoCorreo = validacion.data.email;
    const destino = rutaInternaSegura(validacion.data.destino ?? null);

    if (normalizarCorreo(user.email) === nuevoCorreo) {
      return NextResponse.json(
        { error: 'Ese ya es tu correo actual. Escribe uno distinto o usa «Reenviar enlace».', field: 'email' },
        { status: 400 }
      );
    }

    // Verificar primero que no pertenezca a otra cuenta antes de consumir el tope de cambios
    const ocupado = await prisma.user.findFirst({
      where: { email: { equals: nuevoCorreo, mode: 'insensitive' }, NOT: { id: user.id } },
      select: { id: true },
    });
    if (ocupado) {
      return NextResponse.json(
        { error: 'Ese correo ya tiene una cuenta. Inicia sesión con él o escribe otro correo.', field: 'email' },
        { status: 400 }
      );
    }

    // Tope en memoria (3 cambios por hora por cliente) + respaldo persistente en BD
    const hace1h = new Date(Date.now() - 60 * 60 * 1000);
    const tokensUltimaHora = await prisma.emailVerificationToken.count({
      where: { userId: user.id, createdAt: { gte: hace1h } },
    });
    if (tokensUltimaHora >= MAX_TOKENS_POR_HORA_BD) {
      return NextResponse.json(
        { error: 'Ya hiciste varios intentos en la última hora. Espera un rato o escríbenos por WhatsApp.' },
        { status: 429 }
      );
    }

    const limiteUsuario = checkRateLimit(user.id, 'auth:correct-email:user', LIMITE_POR_USUARIO);
    if (!limiteUsuario.success) {
      return NextResponse.json(
        { error: 'Ya corregiste tu correo 3 veces en la última hora. Espera un rato o escríbenos por WhatsApp.' },
        { status: 429, headers: getRateLimitHeaders(limiteUsuario, LIMITE_POR_USUARIO) }
      );
    }

    // Si el cliente llegó invitado al sorteo, el correo nuevo conserva ese recordatorio
    const participacion = await prisma.participanteSorteo.findFirst({
      where: { userId: user.id, invitadoPorId: { not: null }, sorteo: { activo: true } },
      select: { id: true },
    });
    const invitadoAlSorteo = Boolean(participacion);

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const actualizado = await prisma.$transaction(async (tx) => {
      // Atómico: solo cambia el correo si sigue sin verificar en este mismo instante (evita desverificar por carrera)
      const res = await tx.user.updateMany({
        where: { id: user.id, emailVerified: null },
        data: { email: nuevoCorreo },
      });
      if (res.count === 0) return false;
      // Invalida enlaces anteriores poniendo vencimiento en 1970 (conserva createdAt para el conteo por hora)
      await tx.emailVerificationToken.updateMany({
        where: { userId: user.id, expiresAt: { gt: new Date() } },
        data: { expiresAt: new Date(0) },
      });
      await tx.passwordResetToken.deleteMany({ where: { userId: user.id } });
      await tx.emailVerificationToken.create({
        data: {
          userId: user.id,
          token: tokenParaGuardar(token),
          expiresAt,
        },
      });
      return true;
    });

    if (!actualizado) {
      return NextResponse.json(
        { error: 'Tu correo ya está verificado. Si necesitas cambiarlo, escríbenos por WhatsApp.' },
        { status: 409 }
      );
    }

    let correoEnviado = true;
    try {
      const resultado = await sendVerificationEmail(nuevoCorreo, token, user.name || undefined, {
        destino,
        invitadoAlSorteo,
      });
      correoEnviado = resultado.success;
    } catch (emailError) {
      correoEnviado = false;
      console.error('[G-81] Error enviando enlace al correo corregido:', emailError);
    }

    return NextResponse.json({
      ok: true,
      email: nuevoCorreo,
      correoEnviado,
      cambiosRestantes: limiteUsuario.remaining,
      message: correoEnviado
        ? `Correo corregido a ${nuevoCorreo}. Te enviamos un enlace nuevo a tu bandeja.`
        : `Guardamos tu correo ${nuevoCorreo}, pero no pudimos enviar el enlace ahora. Toca «Reenviar enlace» en un minuto.`,
    });
  } catch (error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json(
        { error: 'Ese correo ya tiene una cuenta. Inicia sesión con él o escribe otro correo.', field: 'email' },
        { status: 400 }
      );
    }
    console.error('[G-81] Error al corregir correo sin verificar:', error);
    return NextResponse.json(
      { error: 'No pudimos actualizar tu correo. Intenta de nuevo en unos minutos.' },
      { status: 500 }
    );
  }
}
