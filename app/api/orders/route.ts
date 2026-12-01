import { randomUUID } from 'crypto';
import { NextRequest, NextResponse, after } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { resolverFactura } from '@/lib/facturacion';
import { prisma } from '@/lib/prisma';
import { isAuthorized } from '@/lib/auth-helpers';
import {
  createNotification,
  notifyOrderConfirmed,
  notifyOrderDelivered,
} from '@/lib/notifications';
import { emitAdminEvent } from '@/lib/admin-events';
import { registrarAccionAdmin } from '@/lib/audit-log';
import { formatPuntos, formatUSD, formatVES } from '@/lib/currency';
import { formatOrderPaymentMethod, formatPaymentMethod } from '@/lib/format-helpers';
import { notifyStockCrossings } from '@/lib/stock-alerts';
import { OrderStatus, PaymentStatus, PaymentMethodType, Prisma } from '@prisma/client';
import {
  sendEmail,
  sendOrderDeliveredEmail,
} from '@/lib/email-service';
import { avisarClienteEnvio } from '@/lib/order-enviada';
import { avisarCancelacionAlProveedor, avisarVentaAlProveedor } from '@/lib/proveedores/despacho';
import { correoDeCompra } from '@/lib/email-templates/compra';
import { correoListoParaRetirar, correoOrdenCancelada } from '@/lib/email-templates/pedidos';
import { checkRateLimit, getRateLimitHeaders, RATE_LIMITS } from '@/lib/rate-limit';
import { orderBlockers, parseDeliveryMethod, parseOrderItems, quoteOrder, OrderInputError, type QuotedLine } from '@/lib/order-quote';
import { montoDecimal, roundMoney, type OrderGroupTotals } from '@/lib/pricing';
import type { EmbalajeGuardado } from '@/lib/embalaje';
import {
  orderPatchSchema,
  problemaOrdenCerrada,
  problemaTransicion,
  transicionPermitida,
  estadosSiguientes,
  ETIQUETA_ESTADO,
  pideConfirmarPago,
  stockYaDescontado,
  liberarReservas,
  MOTIVO_CANCELACION_MINIMO,
} from '@/lib/order-admin';
import { devolverStock } from '@/lib/inventario/devolver-stock';
import { recordPaidOrder, rejectOrderConversions } from '@/lib/influencer-commission';
import { avisarBoletoPorCompra } from '@/lib/sorteo/correos';
import { recordStudioOrder } from '@/lib/studio/tracking';
import { acreditarPagoSinOrden, pagoSinOrdenWhere } from '@/lib/pago-movil-sin-orden';
import { aCentimos, conciliar, montoBs, type Conciliacion } from '@/lib/pago-movil/monto';
import { mismaReferencia, referenciaCanonica } from '@/lib/pago-movil/referencia';
import { STUDIO_COOKIE } from '@/lib/studio/code';
import { avisarPedidoDigitalPorEntregar } from '@/lib/digital-delivery';
import { DestinoError, leerDestino, type DestinoOrden } from '@/lib/envios/destino';
import { actualizarRastreoZoom } from '@/lib/envios/seguimiento';
import { customerOrderSelect, type CustomerOrder } from '@/lib/dto/order';
import { leerCompraId } from '@/lib/compra-id';
import { revalidateStorefront } from '@/lib/revalidate-storefront';
import { publicarOrdenes, publicarStock } from '@/lib/realtime/bus';
import { RESERVA_PAGO_MANUAL_HORAS, claveReferencia, esPagoManual, leerReferenciaManual, repartirPuntos } from '@/lib/checkout-pago';
import { descontarDisponible, hayDisponible } from '@/lib/reservas';
import { ETIQUETA_ENTREGA, NOMBRE_EMPRESA, urlRastreo, usaEmpresa, type EmpresaGuia } from '@/lib/envios/empresas';
import { ordenesQueCoinciden } from '@/lib/admin/buscar';


// GET - Get all orders
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const userId = searchParams.get('userId');
    // Solo el equipo con MANAGE_ORDERS ve todas las órdenes. Antes bastaba no ser USER (un SUPPORT sin permiso las veía todas).
    // ?mine=1: el panel del cliente pide solo las propias aunque quien compra sea del equipo
    const esEquipo = isAuthorized(session, 'MANAGE_ORDERS') && searchParams.get('mine') !== '1';

    // PERFORMANCE: Pagination
    const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '25')));
    const all = searchParams.get('all') === 'true'; // For exports
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {};

    // Cliente (o cuenta sin permiso de órdenes): solo las suyas
    if (!esEquipo) {
      where.userId = session.user.id;
    } else if (userId) {
      // Admin can filter by userId
      where.userId = userId;
    }
    // C-276: el panel abre una orden por su dirección (/admin/orders?orden=<id>)
    const orden = searchParams.get('orden');
    if (esEquipo && orden) where.id = orden;

    if (status && status !== 'all') {
      where.status = status as Prisma.OrderWhereInput['status'];
    }

    // C-281 (A-07): el panel busca entre todas las órdenes (antes, el navegador solo entre las 50 cargadas)
    const busqueda = esEquipo ? (searchParams.get('q') ?? '').trim().slice(0, 80) : '';
    if (busqueda.length >= 2) where.OR = await ordenesQueCoinciden(busqueda);

    // Count total for pagination
    const total = await prisma.order.count({ where });

    // El cliente recibe solo su lista blanca (C-100): sin notas internas ni costos de proveedor
    if (!esEquipo) {
      const orders = await prisma.order.findMany({
        where,
        select: customerOrderSelect,
        orderBy: { createdAt: 'desc' },
        ...(all ? {} : { take: limit, skip }),
      });

      // Guías ZOOM en camino: se consulta el rastreo después de responder; al volver a abrir ya se ve lo nuevo
      const enCamino = orders
        .filter((o) => o.status === 'SHIPPED' && o.shippingCarrier === 'ZOOM' && o.trackingNumber)
        .map((o) => o.id);
      if (enCamino.length > 0) {
        after(() => actualizarRastreoZoom({ orderIds: enCamino, intervaloMs: 30 * 60 * 1000 }).catch((error) => {
          console.error('Error actualizando el rastreo del cliente:', error);
        }));
      }

      return NextResponse.json({
        orders,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasMore: page * limit < total },
      });
    }

    const orders = await prisma.order.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            profile: {
              select: {
                customerType: true,
                companyName: true,
                taxId: true,
                businessVerified: true,
                // C-126: datos de facturación en el detalle (antes solo nombre y correo)
                phone: true,
                idNumber: true,
              }
            }
          },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
                mainImage: true,
                productType: true,
              },
            },
          },
        },
        shipmentEvents: { orderBy: { occurredAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
      ...(all ? {} : { take: limit, skip }),
    });

    // C-126: los Pagos Móvil verificados de cada orden (referencia, banco, monto) para describir el pago
    const pagos = orders.length > 0
      ? await prisma.pagoMovilVerificacion.findMany({
          where: { orderId: { in: orders.map((o) => o.id) }, verificado: true },
          select: { orderId: true, referencia: true, bancoOrigen: true, importeVerificado: true, fechaPago: true },
          orderBy: { createdAt: 'asc' },
        })
      : [];
    const pagosPorOrden = new Map<string, Array<{ referencia: string; bancoOrigen: string; importeBs: number; fechaPago: string; tasa: null }>>();
    for (const p of pagos) {
      if (!p.orderId) continue;
      const lista = pagosPorOrden.get(p.orderId) ?? [];
      lista.push({ referencia: p.referencia, bancoOrigen: p.bancoOrigen, importeBs: Number(p.importeVerificado ?? 0), fechaPago: p.fechaPago.toISOString(), tasa: null });
      pagosPorOrden.set(p.orderId, lista);
    }

    // C-126: las tarjetas del panel cuentan todas las órdenes, no solo la página cargada (antes: las últimas 25)
    const porEstado = await prisma.order.groupBy({ by: ['status'], where: userId ? { userId } : {}, _count: { _all: true } });
    const contar = (estados: string[]) => porEstado.filter((g) => estados.includes(g.status)).reduce((n, g) => n + g._count._all, 0);
    const summary = {
      total: porEstado.reduce((n, g) => n + g._count._all, 0),
      // Ingresos: solo lo cobrado (antes sumaba también las pendientes sin pagar)
      revenueUSD: Number((await prisma.order.aggregate({
        where: { ...(userId ? { userId } : {}), paymentStatus: 'PAID', status: { notIn: ['CANCELLED', 'REFUNDED'] } },
        _sum: { totalUSD: true },
      }))._sum.totalUSD ?? 0),
      byStatus: Object.fromEntries(porEstado.map((g) => [g.status, g._count._all])),
      pending: contar(['PENDING']),
      inProgress: contar(['CONFIRMED', 'PAID', 'PROCESSING', 'READY_FOR_PICKUP', 'SHIPPED']),
      delivered: contar(['DELIVERED']),
    };

    // Return with pagination metadata
    return NextResponse.json({
      orders: orders.map((o) => ({ ...o, pagosMovil: pagosPorOrden.get(o.id) ?? [] })),
      summary,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasMore: page * limit < total,
      },
    });
  } catch (error) {
    console.error('Error fetching orders:', error);
    return NextResponse.json({ error: 'Error al obtener órdenes' }, { status: 500 });
  }
}

// C-125: una compra se puede pagar con hasta 3 Pagos Móvil (el primero y lo que faltó)
const MAX_PAGOS_MOVIL_POR_COMPRA = 3;
const ORDER_NUMBER_RETRIES = 5;
const ACCEPTED_PAYMENT_METHODS: string[] = ['WALLET', ...Object.values(PaymentMethodType)];

type CreatedOrder = Prisma.OrderGetPayload<{
  include: { items: true; user: { select: { name: true; email: true } } };
}>;

interface OrderGroup {
  totals: OrderGroupTotals;
  lines: QuotedLine[];
  deliveryMethod: string;
  /** Solo la orden física: destino, destinatario y quién paga el flete (C-100) */
  destino: DestinoOrden | null;
  shippingPaidBy: string | null;
  /** C-153: cómo se despacha (JSON), para el panel */
  packagingPlan: string | null;
  tag: string;
  /** C-199: el paquete sale de otra ciudad (lo despacha su proveedor); null = de la tienda */
  despacho: { codigo: string; nombre: string; estado: string } | null;
}

// ORD-{año}-{secuencia}. Se llama dentro de la transacción. El advisory lock serializa la creación
// de órdenes hasta el commit, así dos compras simultáneas no leen la misma secuencia; si aun así
// chocan (p. ej. una orden creada por otra vía), el @unique falla y el POST reintenta.
async function getNextOrderSequence(tx: Prisma.TransactionClient, year: number): Promise<number> {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(7426001)::text AS locked`;
  const rows = await tx.$queryRaw<Array<{ max: number | null }>>`
    SELECT MAX(CAST(split_part("orderNumber", '-', 3) AS INTEGER)) AS max
    FROM "orders"
    WHERE "orderNumber" LIKE ${`ORD-${year}-%`}
      AND split_part("orderNumber", '-', 3) ~ '^[0-9]{1,9}$'
  `;
  return Number(rows[0]?.max ?? 0) + 1;
}

function isOrderNumberConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError
    && error.code === 'P2002'
    && String(error.meta?.target ?? '').includes('orderNumber');
}

/** C-132: lo que se le dice al cliente cuando la referencia de su pago manual ya está en otra orden (antes y dentro de la transacción). */
function textoReferenciaRepetida(repetida: { orderNumber: string; userId: string | null }, userId: string): string {
  return repetida.userId === userId
    ? `Esa referencia ya está en tu pedido ${repetida.orderNumber}. Si es otro pago, revisa el número.`
    : 'Esa referencia ya se usó en otra compra. Revisa el número o escríbenos por WhatsApp.';
}

/** C-284: las órdenes de este cliente que salieron del mismo envío del checkout. Siempre por cliente y llave: nunca las de otra cuenta. */
function ordenesDeLaCompra(db: Prisma.TransactionClient, userId: string, compraId: string) {
  return db.order.findMany({ where: { userId, compraId }, select: customerOrderSelect, orderBy: { orderNumber: 'asc' } });
}

/** C-284: otra copia del mismo envío ya creó las órdenes: no se crea, cobra, descuenta ni avisa nada, y se responde con ellas. */
class CompraRepetida extends Error {
  ordenes: CustomerOrder[];

  constructor(ordenes: CustomerOrder[]) {
    super('Esta compra ya se había creado');
    this.name = 'CompraRepetida';
    this.ordenes = ordenes;
  }
}

/** C-284: la respuesta de un envío repetido, con la forma de la de éxito que lee el checkout (orders, totalUSD y porVerificar). */
function respuestaCompraRepetida(ordenes: CustomerOrder[]) {
  const porVerificar = ordenes.some((orden) => esPagoManual(orden.paymentMethod) && orden.paymentStatus === PaymentStatus.PENDING);
  return NextResponse.json({
    orders: ordenes,
    totalUSD: roundMoney(ordenes.reduce((suma, orden) => suma + Number(orden.totalUSD), 0)),
    repetida: true,
    ...(porVerificar ? { porVerificar: true } : {}),
  });
}

const DELIVERY_LABELS = ETIQUETA_ENTREGA;

/** C-132: "Marcar pagado" sin stock suficiente para la orden (sin contar lo apartado por otras). */
class StockInsuficiente extends Error {
  constructor(producto: string, pide: number, hay: number) {
    super(`No hay stock de "${producto}" para esta orden: lleva ${pide} y quedan ${hay} (contando lo apartado por otros pedidos). Repón el stock, o cancela la orden y devuelve el pago, antes de marcarla pagada.`);
    this.name = 'StockInsuficiente';
  }
}

/**
 * C-284: si una venta o un pago confirmado dejó un producto físico en 0, la tienda lo sabe al momento. Antes lo seguía
 * mostrando disponible hasta que vencían los 60 s del caché (el servidor no dejaba comprarlo). Se llama con `after`: fuera
 * de la transacción y sin frenar la respuesta. Si algo falla, la venta ya está hecha: solo se anota.
 */
async function renovarTiendaSiSeAgoto(productIds: string[]): Promise<void> {
  if (productIds.length === 0) return;
  try {
    const agotado = await prisma.product.findFirst({ where: { id: { in: productIds }, stock: { lte: 0 } }, select: { id: true } });
    if (agotado) revalidateStorefront();
  } catch (error) {
    console.error('Error revisando si la venta agotó un producto:', error);
  }
}

async function sendNewOrderNotifications(order: CreatedOrder, userId: string, paymentMethod: string) {
  await notifyOrderConfirmed(userId, order.orderNumber, order.id);

  const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const products = order.items.slice(0, 4).map((item) => `${item.productName || 'Producto'} x${item.quantity}`).join(', ')
    + (order.items.length > 4 ? ` y ${order.items.length - 4} más` : '');
  emitAdminEvent({
    type: 'ORDER_CREATED',
    title: `Nueva venta · ${order.orderNumber}`,
    summary: `${order.user?.name || order.user?.email || 'Un cliente'} compró ${units} ${units === 1 ? 'producto' : 'productos'}`,
    fields: [
      ['Total', `${formatUSD(Number(order.totalUSD))} (${formatVES(Number(order.totalVES))})`],
      ['Pago', `${formatOrderPaymentMethod(order)} · ${order.paymentStatus === 'PAID' ? 'confirmado' : 'por verificar'}${order.paymentReference ? ` · ref. ${order.paymentReference}` : ''}`],
      // C-199: el paquete de un proveedor que despacha él mismo hay que pasárselo
      ['Entrega', `${DELIVERY_LABELS[order.deliveryMethod || ''] || order.deliveryMethod}${order.dispatchCityName ? ` · sale desde ${order.dispatchCityName}: pásale el pedido al proveedor` : ''}`],
      ['Productos', products],
      ['Cliente', order.user?.email],
    ],
    link: '/admin/orders',
  });

  if (paymentMethod === 'WALLET') {
    await createNotification({
      userId,
      type: 'ORDER_PAID',
      title: 'Pago Confirmado',
      message: `El pago de tu orden #${order.orderNumber} quedó pagado con tus Puntos ES.`,
      link: `/customer/orders`,
      icon: 'payment'
    });
  }

  // C-219: un solo correo de la compra. Si el pago queda en revisión dice "¡Pedido recibido!" y que se está revisando
  // (antes salían dos correos a la vez: la confirmación y "Pedido pendiente de pago").
  try {
    if (order.user?.email) {
      const { asunto, html } = await correoDeCompra(order);
      await sendEmail({ to: order.user.email, subject: asunto, html });
    }
  } catch (emailError) {
    console.error('Error sending order confirmation email:', emailError);
    // No se falla la creación de la orden si el correo falla
  }
}

// POST - Create new order
// Contrato: { items: [{ productId, quantity, digitalVariantId?, digitalAmount?, digitalUsername? }], deliveryMethod,
//   shipping?: { carrier, mode, state, cityCode, city, officeCode, address, reference, recipient: { name, idNumber, phone } },
//   paymentMethod, mobilePaymentData?, usarPuntos?, companyPaymentMethodId?, paymentReference?, notes?, expectedTotalUSD? }
// C-132: `usarPuntos` con MOBILE_PAYMENT = pago mixto (Puntos ES + Pago Móvil por lo que falta). Un método manual
// (BINANCE_PAY, PAYPAL, ZELLE…) exige el id de un método activo de ese tipo y la referencia del pago.
// C-100: la dirección legible y los datos de la oficina los arma el servidor (lib/envios/destino.ts).
// C-147: `billing: { type: 'PERSON' | 'COMPANY', fiscalAddress? }` elige a nombre de quién va la factura.
// Precios, envío, descuentos, total y dueño de la orden se calculan aquí; el resto del body se ignora.
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    // SEGURIDAD: el dueño de la orden y el saldo que se descuenta salen siempre de la sesión
    const userId = session.user.id;

    // Rate limiting - sensitive for order creation
    const rateLimit = checkRateLimit(userId, 'orders:create', RATE_LIMITS.SENSITIVE);

    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Has realizado demasiadas operaciones. Espera unos minutos.' },
        {
          status: 429,
          headers: getRateLimitHeaders(rateLimit, RATE_LIMITS.SENSITIVE)
        }
      );
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ error: 'Solicitud inválida' }, { status: 400 });
    }

    // C-284: la llave de la compra. El checkout manda una por intento (lib/compra-id.ts): si ya hay órdenes de este cliente
    // con ella, el envío es el mismo que ya se procesó (doble toque, reintento por la red) y se responde con esas órdenes,
    // sin crear, cobrar, descontar ni avisar nada. Si no viene o no tiene la forma esperada, el servidor pone la suya.
    const compraRecibida = leerCompraId(body.compraId);
    if (compraRecibida) {
      const previas = await ordenesDeLaCompra(prisma, userId, compraRecibida);
      if (previas.length > 0) return respuestaCompraRepetida(previas);
    }
    const compraId = compraRecibida ?? randomUUID();

    // C-85: teléfono y cédula se piden en la primera compra (el registro ya no pide la cédula y Google no trae ninguno)
    const cuenta = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        profile: { select: { phone: true, idNumber: true, companyName: true, taxId: true, businessVerified: true, businessFiscalAddress: true } },
      },
    });
    const perfil = cuenta?.profile;
    if (!perfil?.phone?.trim() || !perfil?.idNumber?.trim()) {
      return NextResponse.json(
        { error: 'Completa tu teléfono y tu cédula antes de hacer el pedido.', field: 'datos-cliente' },
        { status: 400 }
      );
    }

    // C-147: a nombre de quién va la factura. Del body solo se lee la elección (y el domicilio fiscal la primera vez):
    // el nombre, la cédula, la razón social y el RIF salen de la cuenta, y la empresa tiene que estar verificada
    const factura = resolverFactura({ name: cuenta?.name ?? null, ...perfil }, body.billing);
    if (!factura.ok) {
      return NextResponse.json({ error: factura.error, field: 'datos-factura' }, { status: 400 });
    }

    const items = parseOrderItems(body.items);
    const deliveryMethod = parseDeliveryMethod(body.deliveryMethod);

    const paymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod : '';
    if (!ACCEPTED_PAYMENT_METHODS.includes(paymentMethod)) {
      return NextResponse.json({ error: 'Método de pago inválido' }, { status: 400 });
    }

    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : '';

    // C-132: pago mixto y pagos manuales. Antes cualquier tipo del enum (p. ej. ZELLE) creaba una orden pendiente,
    // aunque la tienda no ofreciera ese método
    const usarPuntos = paymentMethod === 'MOBILE_PAYMENT' && body.usarPuntos === true;
    let metodoManual: { id: string; name: string; minAmount: Prisma.Decimal | null; maxAmount: Prisma.Decimal | null } | null = null;
    let referenciaManual: string | null = null;
    if (paymentMethod !== 'WALLET' && paymentMethod !== 'MOBILE_PAYMENT') {
      if (!esPagoManual(paymentMethod)) {
        return NextResponse.json({ error: 'Ese método de pago no está disponible en el checkout.' }, { status: 400 });
      }
      const metodoId = typeof body.companyPaymentMethodId === 'string' ? body.companyPaymentMethodId : '';
      metodoManual = metodoId
        ? await prisma.companyPaymentMethod.findFirst({
            where: { id: metodoId, type: paymentMethod, isActive: true },
            select: { id: true, name: true, minAmount: true, maxAmount: true },
          })
        : null;
      if (!metodoManual) {
        return NextResponse.json({ error: 'Ese método de pago ya no está disponible. Elige otro.' }, { status: 400 });
      }
      const leida = leerReferenciaManual(body.paymentReference);
      if (!leida) {
        return NextResponse.json({ error: 'Escribe la referencia de tu pago: de 4 a 100 letras o números.', field: 'referencia-pago' }, { status: 400 });
      }
      referenciaManual = claveReferencia(leida);
    }

    // Pago Móvil de compra ya verificado por el banco y todavía libre (sin orden ni crédito). C-114: si la orden no se
    // puede crear, ese dinero ya entró: o pasa al saldo del cliente (rechazo definitivo) o sigue libre para reintentar.
    const mobilePaymentData = (body.mobilePaymentData && typeof body.mobilePaymentData === 'object'
      ? body.mobilePaymentData
      : {}) as Record<string, unknown>;
    // C-125: `referencias` trae todos los Pagos Móvil de esta compra (el primero y lo que faltó); `referencia` sigue
    // valiendo para un solo pago. S-01: cada una en su forma canónica (sin espacios, de 4 a 8 dígitos): las que no sirven
    // se descartan
    const referencias = [...new Set(
      [mobilePaymentData.referencia, ...(Array.isArray(mobilePaymentData.referencias) ? mobilePaymentData.referencias : [])]
        .map((r) => referenciaCanonica(r))
        .filter((r): r is string => r !== null)
    )].slice(0, MAX_PAGOS_MOVIL_POR_COMPRA);
    const referencia = referencias[0] ?? '';
    // S-01: los pagos libres del cliente cuya referencia guardada es la misma que alguna de las escritas, o termina en
    // ella o al revés (la verificación le devuelve como "reutilizado" un pago guardado con 8 dígitos aunque haya escrito
    // solo los últimos 4). Solo se miran los del propio cliente que siguen libres
    const pagosLibres = paymentMethod === 'MOBILE_PAYMENT' && referencias.length > 0
      ? (await prisma.pagoMovilVerificacion.findMany({
          where: { userId, ...pagoSinOrdenWhere },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }))
          .filter((v) => {
            const guardada = referenciaCanonica(v.referencia);
            return guardada !== null && referencias.some((escrita) => mismaReferencia(guardada, escrita));
          })
          .filter((v, i, todos) => todos.findIndex((w) => w.referencia === v.referencia) === i)
          .slice(0, MAX_PAGOS_MOVIL_POR_COMPRA)
      : [];
    const pagoLibre = pagosLibres[0] ?? null;
    const refsTexto = pagosLibres.map((v) => v.referencia).join(', ');

    /** Rechazo que no se arregla reintentando: los Pagos Móvil ya verificados pasan al saldo del cliente */
    const rechazoDefinitivo = async (error: string, details?: string[]) => {
      if (pagosLibres.length === 0) return NextResponse.json({ error, details }, { status: 400 });
      let creditedUSD = 0;
      for (const pago of pagosLibres) {
        const credito = await acreditarPagoSinOrden(pago.id, [error, ...(details ?? [])].join(' ').slice(0, 300));
        if (credito.ok) creditedUSD += credito.montoUSD;
      }
      if (!(creditedUSD > 0)) return NextResponse.json({ error, details }, { status: 400 });
      return NextResponse.json(
        {
          error: `No pudimos crear tu pedido: ${[error, ...(details ?? [])].join(' ')} Tu Pago Móvil no se perdió: te acreditamos ${formatPuntos(creditedUSD)} para que los uses en tu compra.`,
          creditedUSD,
        },
        { status: 400 }
      );
    };
    /** Rechazo que el cliente corrige y vuelve a confirmar: el pago sigue libre para esta misma compra */
    const conPagoRegistrado = (error: string) =>
      pagoLibre ? `${error} Tu Pago Móvil (ref. ${refsTexto}) quedó registrado: corrige y confirma de nuevo con la misma referencia.` : error;

    // C-102: cupón escrito o elegido en la ficha; el servidor lo valida de nuevo al cobrar
    const couponCode = typeof body.couponCode === 'string' && body.couponCode.trim() ? body.couponCode.trim().slice(0, 40) : null;
    const quote = await quoteOrder(userId, items, deliveryMethod, couponCode);
    const { calculation, settings } = quote;
    // C-167: si el código es de un promotor, la compra cuenta para él (aunque el descuento no haya aplicado a ninguna línea).
    // buscarCupon ya rechazó el código propio y el de un promotor pausado.
    const promotorDelCodigo = quote.coupon?.promotionId
      ? (await prisma.promotion.findUnique({ where: { id: quote.coupon.promotionId }, select: { influencerId: true } }))?.influencerId ?? null
      : null;

    if (quote.errors.length > 0) {
      return rechazoDefinitivo('Hay problemas con los productos de tu carrito.', quote.errors);
    }

    // C-114: montos mínimo y máximo y formas de entrega apagadas. La cotización ya los muestra y el checkout no deja
    // pagar mientras haya alguno: si igual llegan aquí (la regla cambió en medio), el pago pasa al saldo.
    const blockers = orderBlockers(calculation, settings, deliveryMethod);
    if (blockers.length > 0) {
      return rechazoDefinitivo(blockers[0], blockers.slice(1));
    }

    // C-100: destino y destinatario validados aquí (la oficina sale de la lista de ZOOM o MRW, no del navegador)
    let destino: DestinoOrden | null = null;
    if (calculation.physical) {
      try {
        destino = await leerDestino(body.shipping, deliveryMethod);
      } catch (destinoError) {
        if (destinoError instanceof DestinoError) {
          return NextResponse.json({ error: conPagoRegistrado(destinoError.message), field: destinoError.field }, { status: 400 });
        }
        throw destinoError;
      }
    }

    // Si el total que vio el cliente no coincide (precio o envío cambiaron), no se cobra nada:
    // se devuelve el cálculo actualizado para que lo revise y confirme de nuevo.
    if (typeof body.expectedTotalUSD === 'number' && Math.abs(body.expectedTotalUSD - calculation.totalUSD) > 0.01) {
      return NextResponse.json(
        {
          error: conPagoRegistrado(quote.coupon && !quote.coupon.applied && quote.coupon.message
            ? `${quote.coupon.message} Revisa el resumen actualizado y confirma de nuevo.`
            : 'El total de tu compra cambió. Revisa el resumen actualizado y confirma de nuevo.'),
          calculation,
          coupon: quote.coupon,
        },
        { status: 409 }
      );
    }

    // C-132: mínimo y máximo del método manual, y una referencia no sirve para dos compras
    if (metodoManual && referenciaManual) {
      const min = metodoManual.minAmount !== null ? Number(metodoManual.minAmount) : null;
      const max = metodoManual.maxAmount !== null ? Number(metodoManual.maxAmount) : null;
      if (min !== null && calculation.totalUSD < min) {
        return NextResponse.json({ error: `Con ${metodoManual.name} el mínimo es ${formatUSD(min)}. Elige otro método.` }, { status: 400 });
      }
      if (max !== null && calculation.totalUSD > max) {
        return NextResponse.json({ error: `Con ${metodoManual.name} el máximo es ${formatUSD(max)}. Elige otro método.` }, { status: 400 });
      }
      const repetida = await prisma.order.findFirst({
        where: { paymentMethod, paymentReference: referenciaManual, status: { not: OrderStatus.CANCELLED } },
        select: { orderNumber: true, userId: true },
      });
      if (repetida) {
        return NextResponse.json(
          { error: textoReferenciaRepetida(repetida, userId), field: 'referencia-pago' },
          { status: 409 }
        );
      }
    }

    // =============================================
    // SEGURIDAD: Verificar pago móvil en servidor
    // =============================================
    // NUNCA confiar en body.mobilePaymentData.verified del cliente: la verificación debe existir
    // en la base de datos, no estar usada y cubrir el total calculado aquí.
    const exchangeRateVES = settings?.exchangeRateVES ? Number(settings.exchangeRateVES) : 0;

    // C-132: pago mixto. Los puntos salen del saldo real del servidor; el Pago Móvil tiene que cubrir lo que falta
    let puntosMixto = 0;
    let aCubrirPagoMovil = calculation.totalUSD;
    if (usarPuntos) {
      const cuenta = await prisma.userBalance.findUnique({ where: { userId }, select: { balance: true } });
      const reparto = repartirPuntos(Number(cuenta?.balance ?? 0), calculation.totalUSD);
      if (!reparto.mixto) {
        return NextResponse.json(
          {
            error: conPagoRegistrado(reparto.puntosUSD > 0
              ? 'Tus Puntos ES ya cubren el total: elige "Pagar con Puntos ES".'
              : 'Ya no tienes Puntos ES para combinar con el Pago Móvil. Paga el total por Pago Móvil.'),
            puntosCambiaron: true,
          },
          { status: 409 }
        );
      }
      puntosMixto = reparto.puntosUSD;
      aCubrirPagoMovil = reparto.restanteUSD;
    }

    let mobilePaymentVerificationIds: string[] = [];
    let isPaymentConfirmed = paymentMethod === 'WALLET';
    /** C-125: cómo cuadró el Pago Móvil con el total (exacto, redondeo, de más). Null si no hubo */
    let conciliacion: Conciliacion | null = null;

    if (paymentMethod === 'MOBILE_PAYMENT' && referencia) {
      // Solo verificaciones libres: sin orden y sin haberse pasado al saldo (C-114)
      if (pagosLibres.length > 0) {
        // Cada pago vale en USD a SU tasa congelada (la de la cotización que vio el cliente). Antes se comparaba con la
        // tasa del momento de crear la orden y un 1 % de margen: con la tasa nueva, un pago exacto podía "no alcanzar"
        const tasaConciliacion = Number(pagoLibre?.tasaVES ?? 0) || exchangeRateVES;
        const pagadoBs = aCentimos(pagosLibres.reduce((suma, v) => {
          const tasa = Number(v.tasaVES ?? 0) || exchangeRateVES;
          return suma + (tasa > 0 ? (Number(v.importeVerificado ?? 0) / tasa) * tasaConciliacion : 0);
        }, 0)) / 100;
        conciliacion = tasaConciliacion > 0 ? conciliar(pagadoBs, aCubrirPagoMovil, tasaConciliacion) : null;

        if (conciliacion && conciliacion.estado !== 'FALTA') {
          isPaymentConfirmed = true;
          mobilePaymentVerificationIds = pagosLibres.map((v) => v.id);
        } else {
          // C-125: pago incompleto. Antes se creaba la orden "pendiente" con el pago adentro y el dinero quedaba
          // trabado hasta que alguien la revisara. Ahora no se crea: el pago sigue libre y el cliente paga lo que falta
          console.warn(`[PAGO MOVIL] ${refsTexto} no cubre el total (Bs. ${pagadoBs} de Bs. ${conciliacion?.esperadoBs ?? '?'}) - usuario ${userId}`);
          return NextResponse.json(
            {
              error: conciliacion
                ? `Recibimos ${formatVES(conciliacion.pagadoBs)} y el total es ${formatVES(conciliacion.esperadoBs)}. Te faltan ${formatVES(-conciliacion.diferenciaBs)}: haz otro Pago Móvil por esa diferencia y verifícalo. Lo que ya pagaste queda registrado.`
                : 'No pudimos confirmar el monto de tu pago porque falta la tasa de la tienda. Escríbenos por WhatsApp.',
              pagoIncompleto: conciliacion
                ? { faltaBs: -conciliacion.diferenciaBs, faltaUSD: -conciliacion.diferenciaUSD, pagadoBs: conciliacion.pagadoBs, esperadoBs: conciliacion.esperadoBs, tasa: tasaConciliacion, referencias: pagosLibres.map((v) => v.referencia) }
                : null,
            },
            { status: 402 }
          );
        }
      } else {
        console.warn(`[SECURITY] Intento de orden con pago móvil no verificado: ${referencia} por usuario ${userId}`);
      }
    }
    // C-132: sin un Pago Móvil verificado no hay orden. Antes se creaba igual, "pendiente", con una referencia que el
    // banco nunca confirmó
    if (paymentMethod === 'MOBILE_PAYMENT' && !isPaymentConfirmed) {
      return NextResponse.json({ error: 'Verifica tu Pago Móvil antes de completar el pedido.' }, { status: 400 });
    }
    /** Pagó de más (fuera del redondeo): la diferencia pasa a su saldo en USD a la tasa congelada del pago */
    const sobranteUSD = conciliacion?.estado === 'SOBREPAGO' ? conciliacion.diferenciaUSD : 0;

    // Unidades físicas por producto (para descontar stock o reservarlo)
    const physicalQuantities = new Map<string, number>();
    for (const line of quote.lines) {
      if (line.productType !== 'DIGITAL') {
        physicalQuantities.set(line.productId, (physicalQuantities.get(line.productId) ?? 0) + line.quantity);
      }
    }

    const discountRequestIds = [...new Set(
      quote.lines.map(line => line.discountRequestId).filter((id): id is string => id !== null)
    )];

    // La compra se divide en una orden física (con envío) y una digital, como hasta ahora. C-199: una orden física por
    // paquete (la tienda, y cada proveedor que despacha él mismo desde su ciudad), cada una con su embalaje y su guía.
    const groups: OrderGroup[] = [];
    for (const paquete of calculation.paquetes) {
      const fisicas = quote.lines.filter(line => line.productType !== 'DIGITAL' && (line.origen ?? null) === paquete.origen);
      // C-153: el plan de despacho queda en la orden: piezas y peso para la guía y, con empaques configurados,
      // qué empaque usar y qué va dentro. Es la copia del momento de la compra (las medidas pueden cambiar después).
      const plan = paquete.shipping.packaging;
      const embalaje: EmbalajeGuardado | null = deliveryMethod === 'SHIPPING'
        ? {
          piezas: Math.max(paquete.shipping.pieces, 1),
          pesoKg: plan ? plan.pesoKg : roundMoney(fisicas.reduce((kg, line) => kg + (line.weightKg || 0.1) * line.quantity, 0)),
          bultos: plan?.bultos ?? [],
          estimados: plan?.estimados ?? [],
        }
        : null;
      groups.push({
        totals: paquete.totals,
        lines: fisicas,
        deliveryMethod,
        destino,
        shippingPaidBy: paquete.shipping.paidBy,
        packagingPlan: embalaje ? JSON.stringify(embalaje) : null,
        tag: paquete.origen ? `[Desde ${paquete.origenNombre}]` : '[Productos Físicos]',
        despacho: paquete.origen ? { codigo: paquete.origen, nombre: paquete.origenNombre, estado: paquete.origenEstado } : null,
      });
    }
    if (calculation.digital) {
      groups.push({
        totals: calculation.digital,
        lines: quote.lines.filter(line => line.productType === 'DIGITAL'),
        deliveryMethod: 'DIGITAL',
        destino: null,
        shippingPaidBy: null,
        packagingPlan: null,
        tag: '[Productos Digitales]',
        despacho: null,
      });
    }

    const createOrders = () => prisma.$transaction(async (tx) => {
      const year = new Date().getFullYear();
      let sequence = await getNextOrderSequence(tx, year);

      // C-284: con el candado de las órdenes tomado se vuelve a buscar la compra: si la otra copia del mismo envío ganó,
      // sus órdenes ya existen y no se crea nada (todavía no se tocaron Puntos ES, stock ni ofertas). Va antes de mirar la
      // referencia del pago manual: esa referencia es la de esas mismas órdenes. Una llave que puso el servidor no puede existir.
      if (compraRecibida) {
        const yaCreadas = await ordenesDeLaCompra(tx, userId, compraRecibida);
        if (yaCreadas.length > 0) throw new CompraRepetida(yaCreadas);
      }

      // C-284: con el candado de las órdenes tomado se vuelve a mirar la referencia del pago manual: dos compras a la vez
      // con la misma referencia no pasan las dos, la segunda ya ve la orden de la primera.
      if (metodoManual && referenciaManual) {
        const repetida = await tx.order.findFirst({
          where: { paymentMethod, paymentReference: referenciaManual, status: { not: OrderStatus.CANCELLED } },
          select: { orderNumber: true, userId: true },
        });
        if (repetida) throw new OrderInputError(textoReferenciaRepetida(repetida, userId), 409);
      }

      const orderNumbers = groups.map(() => `ORD-${year}-${String(sequence++).padStart(4, '0')}`);

      // Pago con billetera: se descuenta el total del servidor solo si el saldo alcanza (atómico)
      let balanceId: string | null = null;
      if (paymentMethod === 'WALLET') {
        const userBalance = await tx.userBalance.findUnique({
          where: { userId },
          select: { id: true },
        });

        const debited = userBalance
          ? await tx.userBalance.updateMany({
            // Montos como texto exacto (C-96): con number, un total de 9,45 llegaba como 9.449999999999999
            where: { id: userBalance.id, balance: { gte: montoDecimal(calculation.totalUSD) } },
            data: {
              balance: { decrement: montoDecimal(calculation.totalUSD) },
              totalSpent: { increment: montoDecimal(calculation.totalUSD) },
            },
          })
          : { count: 0 };

        if (!userBalance || debited.count === 0) {
          throw new OrderInputError('No te alcanzan los Puntos ES para esta compra');
        }
        balanceId = userBalance.id;
      } else if (puntosMixto > 0) {
        // C-132: la parte en Puntos ES del pago mixto, solo si todavía alcanza (cambió desde la cotización: se reintenta)
        const cuenta = await tx.userBalance.findUnique({ where: { userId }, select: { id: true } });
        const debitado = cuenta
          ? await tx.userBalance.updateMany({
            where: { id: cuenta.id, balance: { gte: montoDecimal(puntosMixto) } },
            data: { balance: { decrement: montoDecimal(puntosMixto) }, totalSpent: { increment: montoDecimal(puntosMixto) } },
          })
          : { count: 0 };
        if (!cuenta || debitado.count === 0) {
          throw new OrderInputError('Tus Puntos ES cambiaron mientras pagabas. Revisa el total y confirma de nuevo.', 409);
        }
        balanceId = cuenta.id;
      }
      /** Puntos ES que le tocan a cada orden (física y digital), en céntimos exactos */
      let puntosPorRepartir = paymentMethod === 'WALLET' ? calculation.totalUSD : puntosMixto;
      const puntosDe = groups.map((g) => {
        const tomado = Math.min(aCentimos(puntosPorRepartir), aCentimos(g.totals.totalUSD)) / 100;
        puntosPorRepartir = (aCentimos(puntosPorRepartir) - aCentimos(tomado)) / 100;
        return tomado;
      });

      const orders: CreatedOrder[] = [];

      // C-147: el domicilio fiscal escrito en esta compra queda en el perfil para la próxima
      if (factura.guardarDomicilio) {
        await tx.profile.update({ where: { userId }, data: { businessFiscalAddress: factura.guardarDomicilio } });
      }

      for (const [index, group] of groups.entries()) {
        const orderNumber = orderNumbers[index];
        const { totals } = group;

        if (balanceId && puntosDe[index] > 0) {
          await tx.transaction.create({
            data: {
              balanceId,
              type: 'PURCHASE',
              status: 'COMPLETED',
              amount: montoDecimal(puntosDe[index]),
              currency: 'USD',
              description: paymentMethod === 'WALLET' ? `Compra Orden #${orderNumber}` : `Compra Orden #${orderNumber} (parte en Puntos ES)`,
              reference: orderNumber,
              paymentMethod: 'WALLET',
            },
          });
        }

        const order = await tx.order.create({
          data: {
            orderNumber,
            userId,
            deliveryMethod: group.deliveryMethod,
            ...(group.destino ?? { shippingAddress: '' }),
            shippingPaidBy: group.shippingPaidBy,
            packagingPlan: group.packagingPlan,
            dispatchCityCode: group.despacho?.codigo ?? null,
            dispatchCityName: group.despacho?.nombre ?? null,
            dispatchStateName: group.despacho?.estado || null,
            subtotalUSD: montoDecimal(totals.subtotalUSD),
            taxUSD: montoDecimal(totals.taxUSD),
            shippingUSD: montoDecimal(totals.shippingUSD),
            discountUSD: montoDecimal(totals.discountUSD),
            totalUSD: montoDecimal(totals.totalUSD),
            exchangeRate: 1,
            // C-125: los mismos céntimos que se le cotizaron (montoDecimal redondeaba 37,595 a 37,59)
            totalVES: exchangeRateVES > 0 ? montoBs(totals.totalUSD, exchangeRateVES).toFixed(2) : 0,
            exchangeRateVES: settings?.exchangeRateVES ?? null,
            exchangeRateEUR: settings?.exchangeRateEUR ?? null,
            paymentMethod,
            pointsUSD: montoDecimal(puntosDe[index]),
            paymentReference: referenciaManual,
            referralInfluencerId: promotorDelCodigo,
            // C-284: todas las órdenes de esta compra llevan la misma llave
            compraId,
            // C-147: copia de los datos de la factura (si después cambia la cuenta, la orden conserva los suyos)
            ...factura.datos,
            // WALLET y MOBILE_PAYMENT verificado (en BD y por monto) se tratan como pagados
            status: isPaymentConfirmed ? OrderStatus.PROCESSING : OrderStatus.PENDING,
            paymentStatus: isPaymentConfirmed ? PaymentStatus.PAID : PaymentStatus.PENDING,
            paidAt: isPaymentConfirmed ? new Date() : null,
            notes: notes ? `${notes} ${group.tag}` : group.tag,
            items: {
              create: group.lines.map(line => ({
                productId: line.productId,
                productName: line.name,
                productSku: line.productSku,
                productImage: line.productImage,
                priceUSD: montoDecimal(line.unitPriceUSD),
                quantity: line.quantity,
                totalUSD: montoDecimal(line.unitPriceUSD * line.quantity),
                digitalVariantId: line.digitalVariantId,
                digitalVariantLabel: line.digitalVariantLabel,
                digitalAccount: line.digitalAccount,
                // C-119: copia de cómo se vendió; la garantía del cliente no cambia si después se edita el producto
                productCondition: line.productCondition,
                conditionGrade: line.conditionGrade,
                warrantyDays: line.warrantyDays,
              })),
            },
          },
          include: {
            items: true,
            user: {
              select: {
                name: true,
                email: true,
              },
            },
          },
        });

        orders.push(order);
      }

      // STOCK SEGÚN EL PAGO (C-132: lo apartado por otras órdenes ya no se vende dos veces):
      // - Confirmado (Puntos ES o Pago Móvil verificado): se descuenta ya, solo si alcanza sin tocar lo apartado
      // - Pago manual por verificar: se aparta RESERVA_PAGO_MANUAL_HORAS para la orden física (antes eran 5 minutos
      //   que no apartaban nada)
      if (isPaymentConfirmed) {
        for (const [productId, quantity] of physicalQuantities) {
          const orderId = orders.find((o) => o.deliveryMethod !== 'DIGITAL' && o.items.some((i) => i.productId === productId))?.id;
          if (!(await descontarDisponible(tx, productId, quantity, undefined, { orderId }))) {
            throw new OrderInputError('Uno de los productos se agotó mientras procesábamos tu compra. Revisa tu carrito.');
          }
        }
      } else if (physicalQuantities.size > 0) {
        const ordenFisica = orders[groups.findIndex((g) => g.deliveryMethod !== 'DIGITAL')];
        const expiresAt = new Date(Date.now() + RESERVA_PAGO_MANUAL_HORAS * 60 * 60 * 1000);
        for (const [productId, quantity] of physicalQuantities) {
          if (!(await hayDisponible(tx, productId, quantity))) {
            throw new OrderInputError('Uno de los productos se agotó mientras procesábamos tu compra. Revisa tu carrito.');
          }
          await tx.stockReservation.create({
            data: { userId, productId, quantity, expiresAt, orderId: ordenFisica.id },
          });
        }
      }

      // Descuentos aprobados que el servidor aplicó
      if (discountRequestIds.length > 0) {
        const used = await tx.discountRequest.updateMany({
          where: {
            id: { in: discountRequestIds },
            userId,
            status: 'APPROVED',
          },
          data: {
            status: 'USED',
            usedAt: new Date(),
          },
        });
        if (used.count !== discountRequestIds.length) {
          throw new OrderInputError('Uno de tus descuentos ya fue usado. Revisa el resumen y confirma de nuevo.');
        }
      }

      // Ofertas y cupones usados (C-102): una fila por promoción y orden con lo que ahorró el cliente.
      // Los topes (total y por cliente) se revisan aquí, dentro de la transacción: dos compras a la vez no pasan del tope.
      // Primera pasada, sin tocar la base: lo que ahorró cada orden de esta compra con cada promoción.
      const ahorroPorPromocion = new Map<string, Map<number, number>>();
      for (const [index, group] of groups.entries()) {
        for (const line of group.lines) {
          if (!line.promotionId || line.promotionSavingsUSD <= 0) continue;
          const porOrden = ahorroPorPromocion.get(line.promotionId) ?? new Map<number, number>();
          porOrden.set(index, (porOrden.get(index) ?? 0) + line.promotionSavingsUSD);
          ahorroPorPromocion.set(line.promotionId, porOrden);
        }
      }
      // Cada promoción, una sola vez por compra y con los ids ordenados (dos compras con las mismas promociones las
      // toman en el mismo orden y no se traban). Primero se suman los usos: eso toma la fila de la promoción hasta el
      // commit; recién después se cuentan los canjes anteriores del cliente. Así una compra simultánea espera y ve los
      // de la primera, y los paquetes de esta misma compra no se cuentan entre sí (todavía no hay filas suyas).
      const promociones = [...ahorroPorPromocion].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      for (const [promotionId, porOrden] of promociones) {
        const promo = await tx.promotion.findUnique({
          where: { id: promotionId },
          select: { isActive: true, endsAt: true, maxUses: true, maxUsesPerUser: true },
        });
        if (!promo || !promo.isActive || (promo.endsAt && promo.endsAt <= new Date())) {
          throw new OrderInputError('Una oferta de tu carrito acaba de terminar. Revisa el resumen y confirma de nuevo.');
        }
        // Un uso por orden (la cancelación devuelve uno por fila): n órdenes de esta compra usan la promoción
        const n = porOrden.size;
        const sumado = await tx.promotion.updateMany({
          where: { id: promotionId, ...(promo.maxUses !== null ? { usesCount: { lte: promo.maxUses - n } } : {}) },
          data: { usesCount: { increment: n } },
        });
        if (sumado.count === 0) throw new OrderInputError('Una oferta de tu carrito se agotó. Revisa el resumen y confirma de nuevo.');
        if (promo.maxUsesPerUser !== null) {
          const usados = await tx.promotionRedemption.count({ where: { promotionId, userId } });
          if (usados >= promo.maxUsesPerUser) throw new OrderInputError('Ya usaste este cupón en otra compra.');
        }
      }
      // Segunda pasada: las filas (promoción, orden)
      for (const [promotionId, porOrden] of promociones) {
        for (const [index, amountUSD] of porOrden) {
          await tx.promotionRedemption.create({
            data: { promotionId, orderId: orders[index].id, userId, amountUSD: montoDecimal(amountUSD) },
          });
        }
      }

      // SEGURIDAD: Vincular los Pagos Móvil con la orden para prevenir reutilización (todos o ninguno)
      if (mobilePaymentVerificationIds.length > 0) {
        const linked = await tx.pagoMovilVerificacion.updateMany({
          where: { id: { in: mobilePaymentVerificationIds }, orderId: null, transactionId: null, archivadoEn: null },
          data: { orderId: orders[0].id },
        });
        if (linked.count !== mobilePaymentVerificationIds.length) {
          throw new OrderInputError('Este pago móvil ya fue usado en otra orden');
        }
      }

      // C-125: lo que pagó de más va a su saldo en la misma transacción (el dinero nunca sale de la empresa: decisión
      // de Andrés del 28/09 para los Pagos Móvil sin orden). Lo absorbido por redondeo queda anotado en la orden
      if (conciliacion && conciliacion.estado !== 'EXACTO') {
        const nota = conciliacion.estado === 'SOBREPAGO'
          ? `Pago Móvil: pagó ${formatVES(conciliacion.diferenciaBs)} de más (${formatVES(conciliacion.pagadoBs)} de ${formatVES(conciliacion.esperadoBs)}). ${formatUSD(sobranteUSD)} pasaron a sus Puntos ES.`
          : `Pago Móvil: diferencia de ${formatVES(conciliacion.diferenciaBs)} absorbida (menor que la comisión mínima de un Pago Móvil; ${formatVES(conciliacion.pagadoBs)} de ${formatVES(conciliacion.esperadoBs)}).`;
        await tx.order.update({ where: { id: orders[0].id }, data: { adminNotes: nota } });
      }
      if (sobranteUSD > 0) {
        const balance = await tx.userBalance.upsert({ where: { userId }, create: { userId }, update: {}, select: { id: true } });
        await tx.transaction.create({
          data: {
            balanceId: balance.id,
            type: 'REFUND',
            status: 'COMPLETED',
            amount: montoDecimal(sobranteUSD),
            currency: 'USD',
            description: `Pagaste de más en ${orders[0].orderNumber} (ref. ${refsTexto}): pasado a tus Puntos ES`,
            reference: referencia,
            paymentMethod: 'MOBILE_PAYMENT',
            metadata: JSON.stringify({ sobrepago: true, orderId: orders[0].id, orderNumber: orders[0].orderNumber, pagoMovilVerificacionIds: mobilePaymentVerificationIds, conciliacion }),
          },
        });
        await tx.userBalance.update({ where: { id: balance.id }, data: { balance: { increment: montoDecimal(sobranteUSD) } } });
      }

      return orders;
    }, { maxWait: 10000, timeout: 15000 });

    let orders: CreatedOrder[] = [];
    for (let attempt = 1; ; attempt++) {
      try {
        orders = await createOrders();
        break;
      } catch (error) {
        // C-284: la otra copia del mismo envío ya creó las órdenes (esta no hizo nada): se responde con ellas
        if (error instanceof CompraRepetida) return respuestaCompraRepetida(error.ordenes);
        // C-114: la orden falló después de un Pago Móvil ya verificado. Si se agotó un producto no hay reintento
        // posible: el pago pasa al saldo. Si cambió una oferta o un descuento, el cliente confirma de nuevo con el mismo pago.
        if (error instanceof OrderInputError && pagoLibre) {
          if (error.message.startsWith('Uno de los productos se agotó')) return rechazoDefinitivo(error.message);
          if (error.message.startsWith('Este pago móvil ya fue usado')) return NextResponse.json({ error: error.message }, { status: error.status });
          return NextResponse.json({ error: conPagoRegistrado(error.message), details: error.details }, { status: error.status });
        }
        if (!isOrderNumberConflict(error) || attempt >= ORDER_NUMBER_RETRIES) throw error;
      }
    }

    if (sobranteUSD > 0 && conciliacion) {
      void createNotification({
        userId,
        type: 'BALANCE_RECHARGED',
        title: 'Pagaste de más: lo pasamos a tus Puntos ES',
        message: `En tu pedido ${orders[0].orderNumber} transferiste ${formatVES(conciliacion.diferenciaBs)} de más. Te acreditamos ${formatPuntos(sobranteUSD)} para tu próxima compra.`,
        link: '/customer/balance',
      });
    }

    // C-127: la orden nueva aparece sola en el panel; si ya se descontó stock, la ficha muestra lo que queda
    void publicarOrdenes(orders.map((order) => order.id), { nueva: true });
    if (isPaymentConfirmed) void publicarStock([...physicalQuantities.keys()]);
    // C-284: si esta compra dejó un producto en 0, la tienda lo sabe ya (antes lo mostraba disponible hasta 60 s)
    if (isPaymentConfirmed) after(() => renovarTiendaSiSeAgoto([...physicalQuantities.keys()]));

    // ElectroStudio (C-113): la persona llegó por una historia de Instagram en los últimos 7 días
    void recordStudioOrder(request.cookies.get(STUDIO_COOKIE)?.value, orders.map((order) => order.id), userId);

    // Comisión de promotor solo si la orden ya nació pagada (saldo o pago móvil verificado).
    // Las demás la generan cuando el admin confirma el pago (C-75).
    if (isPaymentConfirmed) {
      const { recordPaidOrder } = await import('@/lib/influencer-commission');
      for (const order of orders) {
        recordPaidOrder(order.id).catch(() => {});
        // C-219: si con esta compra nace un boleto del sorteo, el correo
        void avisarBoletoPorCompra(order.id);
      }
    }

    // Nota: las reservas de pagos sin confirmar no se borran aquí; expiran solas
    // o se eliminan cuando el admin confirma el pago y se descuenta el stock.

    // Notificaciones fuera de la transacción para que un fallo no afecte la compra
    for (const order of orders) {
      await sendNewOrderNotifications(order, userId, paymentMethod);
    }
    // Pagada al crearla (saldo o Pago Móvil verificado): si trae digitales, el equipo tiene que enviarlos (C-60b)
    if (isPaymentConfirmed) {
      for (const order of orders) void avisarPedidoDigitalPorEntregar(order.id);
      // C-227: "¡Se vendió su producto!" al proveedor que despacha él mismo (solo las órdenes con dispatchCityCode)
      after(async () => {
        for (const order of orders) await avisarVentaAlProveedor(order.id);
      });
    }

    // Stock descontado ya (pago confirmado): aviso si algún producto quedó bajo o agotado
    if (isPaymentConfirmed) {
      notifyStockCrossings([...physicalQuantities].map(([productId, quantity]) => ({ productId, quantity })))
        .catch((error) => console.error('Error enviando avisos de stock:', error));
    }

    return NextResponse.json({
      // Lo mismo que ve el cliente en Mis pedidos (lista blanca), no la fila entera: la respuesta de un envío repetido
      // (respuestaCompraRepetida) trae estas mismas órdenes
      orders: await ordenesDeLaCompra(prisma, userId, compraId),
      totalUSD: calculation.totalUSD,
      ...(sobranteUSD > 0 ? { creditedUSD: sobranteUSD, sobrepago: true } : {}),
      ...(puntosMixto > 0 ? { puntosUSD: puntosMixto } : {}),
      // C-132: pago manual: el equipo lo verifica; el stock queda apartado hasta esta hora
      ...(metodoManual ? { porVerificar: true, apartadoHasta: new Date(Date.now() + RESERVA_PAGO_MANUAL_HORAS * 60 * 60 * 1000).toISOString() } : {}),
    }, { status: 201 });
  } catch (error) {
    if (error instanceof OrderInputError) {
      return NextResponse.json({ error: error.message, details: error.details }, { status: error.status });
    }
    console.error('Error creating order:', error);
    return NextResponse.json({ error: 'Error al crear la orden. Intenta de nuevo.' }, { status: 500 });
  }
}

/** Lo que queda en el historial del envío cuando el panel cambia el estado (C-100). */
function descripcionEventoPanel(
  estado: OrderStatus,
  orden: { deliveryMethod: string | null; shippingCarrier: string | null; trackingNumber: string | null }
): string | null {
  switch (estado) {
    case OrderStatus.PROCESSING:
      return 'Estamos preparando tu pedido';
    case OrderStatus.READY_FOR_PICKUP:
      return 'Listo para retirar en la tienda';
    case OrderStatus.SHIPPED: {
      if (orden.deliveryMethod === 'LOCAL_DELIVERY') return 'Salió a entregar en Guanare';
      if (!usaEmpresa(orden.deliveryMethod)) return 'Pedido enviado';
      const empresa = orden.shippingCarrier ? NOMBRE_EMPRESA[orden.shippingCarrier as EmpresaGuia] ?? orden.shippingCarrier : 'la empresa de envíos';
      return `Entregado a ${empresa}${orden.trackingNumber ? ` con la guía ${orden.trackingNumber}` : ''}`;
    }
    case OrderStatus.DELIVERED:
      return 'Pedido entregado';
    case OrderStatus.CANCELLED:
      return 'Pedido cancelado';
    default:
      return null;
  }
}

// PATCH - El panel cambia el estado de una orden (C-74)
export async function PATCH(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!isAuthorized(session, 'MANAGE_ORDERS')) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'ID requerido' }, { status: 400 });
    }

    // Lista blanca: el body ya no se copia entero a la orden (antes se podía cambiar totalUSD o userId)
    const parseado = orderPatchSchema.safeParse(await request.json());
    if (!parseado.success) {
      const problema = parseado.error.issues[0];
      const campo = problema?.path.join('.') || 'body';
      const campoConocido = ['shippingCarrier', 'trackingNumber', 'trackingUrl', 'notes', 'adminNotes', 'shippingNotes', 'estimatedDelivery'].includes(campo);
      return NextResponse.json(
        { error: campoConocido && problema?.message ? problema.message : `No se puede cambiar "${campo}" desde el panel.`, detalle: problema?.message },
        { status: 400 }
      );
    }
    const patch = parseado.data;

    const resultado = await prisma.$transaction(async (tx) => {
      // S-03: una a la vez por orden. La fila queda tomada hasta que termine la transacción: un segundo cambio de la
      // misma orden espera y lee lo que dejó el primero, no la orden como estaba antes
      await tx.$queryRaw`SELECT id FROM "orders" WHERE id = ${id} FOR UPDATE`;
      const orden = await tx.order.findUnique({
        where: { id },
        include: { items: true, user: { select: { name: true, email: true } } },
      });
      if (!orden) return { tipo: 'no-encontrada' as const };

      // S-04: una orden cancelada o reembolsada ya no cambia de estado ni de pago (venga o no un estado nuevo)
      const cerrada = problemaOrdenCerrada(orden, patch);
      if (cerrada) return { tipo: 'regla' as const, error: cerrada };

      // Máquina de estados: ni saltos hacia atrás ni cancelar dos veces
      const esTerminal = orden.status === OrderStatus.CANCELLED || orden.status === OrderStatus.REFUNDED;
      if (patch.status && (!transicionPermitida(orden.status, patch.status) || (esTerminal && patch.status === orden.status))) {
        return {
          tipo: 'transicion-invalida' as const,
          repetida: esTerminal && patch.status === orden.status,
          desde: ETIQUETA_ESTADO[orden.status],
          hasta: ETIQUETA_ESTADO[patch.status],
          permitidos: estadosSiguientes(orden.status).map((e) => ETIQUETA_ESTADO[e]),
        };
      }

      const cancelando = patch.status === OrderStatus.CANCELLED && orden.status !== OrderStatus.CANCELLED;
      const motivo = patch.notes?.trim() ?? '';
      if (cancelando && motivo.length < MOTIVO_CANCELACION_MINIMO) {
        return { tipo: 'sin-motivo' as const };
      }

      const confirmandoPago = pideConfirmarPago(patch) && orden.paymentStatus !== PaymentStatus.PAID;

      // C-100: no se envía sin pago, cada tipo de entrega con sus estados y la guía obligatoria por ZOOM o MRW
      if (patch.status && patch.status !== orden.status) {
        const problema = problemaTransicion(orden, patch.status, { pagando: confirmandoPago, guia: patch.trackingNumber });
        if (problema) return { tipo: 'regla' as const, error: problema };
      }

      const data: Prisma.OrderUncheckedUpdateInput = {};
      if (patch.shippingCarrier !== undefined) data.shippingCarrier = patch.shippingCarrier;
      if (patch.trackingNumber !== undefined) data.trackingNumber = patch.trackingNumber || null;
      // El enlace de rastreo lo arma el servidor según la empresa; solo "Otra empresa" acepta uno escrito (https)
      if (patch.shippingCarrier !== undefined || patch.trackingNumber !== undefined || patch.trackingUrl !== undefined) {
        const empresa = (patch.shippingCarrier ?? orden.shippingCarrier) as EmpresaGuia | null;
        const guia = patch.trackingNumber ?? orden.trackingNumber;
        data.trackingUrl = empresa === 'OTHER'
          ? (patch.trackingUrl ?? orden.trackingUrl) || null
          : urlRastreo(empresa, guia);
      }
      if (patch.shippingNotes !== undefined) data.shippingNotes = patch.shippingNotes;
      if (patch.adminNotes !== undefined) data.adminNotes = patch.adminNotes;
      if (patch.estimatedDelivery !== undefined) {
        data.estimatedDelivery = patch.estimatedDelivery ? new Date(patch.estimatedDelivery) : null;
      }

      if (patch.status && patch.status !== orden.status) {
        data.status = patch.status;
        switch (patch.status) {
          case OrderStatus.CONFIRMED:
            data.confirmedAt = new Date();
            break;
          case OrderStatus.PROCESSING:
            data.processingAt = new Date();
            break;
          case OrderStatus.SHIPPED:
          case OrderStatus.READY_FOR_PICKUP:
            data.shippedAt = new Date();
            break;
          case OrderStatus.DELIVERED:
            data.deliveredAt = new Date();
            break;
          case OrderStatus.CANCELLED:
            data.cancelledAt = new Date();
            data.notes = motivo;
            break;
        }
      }

      // Confirmar el pago descuenta el stock una sola vez y llena paidAt,
      // venga del botón "Marcar pagado" o del estado de pago.
      const cambiosStock: { productId: string; quantity: number }[] = [];
      if (confirmandoPago) {
        data.paymentStatus = PaymentStatus.PAID;
        data.paidAt = new Date();

        // C-132: primero se suelta lo que apartó esta orden y se descuenta sin tocar lo apartado por otras. Antes, sin
        // stock suficiente, se descontaba menos sin avisar y la orden quedaba pagada con un producto que no había
        await liberarReservas(tx, orden.userId, orden.items, orden.id);
        for (const item of orden.items) {
          const producto = await tx.product.findUnique({
            where: { id: item.productId },
            select: { stock: true, productType: true },
          });
          if (!producto || producto.productType === 'DIGITAL') continue;
          if (!(await descontarDisponible(tx, item.productId, item.quantity, orden.id, { orderId: orden.id }))) {
            throw new StockInsuficiente(item.productName || 'un producto', item.quantity, producto.stock);
          }
          cambiosStock.push({ productId: item.productId, quantity: item.quantity });
        }
      }

      // Cancelar: devolver stock solo si se había descontado, y una sola vez
      let reintegro = 0;
      if (cancelando) {
        if (stockYaDescontado(orden.paymentStatus)) {
          await devolverStock(tx, orden.items, orden.id);
        }
        await liberarReservas(tx, orden.userId, orden.items, orden.id);

        // La comisión pendiente del promotor por esta orden se rechaza (C-75)
        await rejectOrderConversions(orden.id, tx);

        // Ofertas y cupones de esta orden vuelven a estar disponibles (C-102): el cliente puede usar su cupón otra vez
        const usos = await tx.promotionRedemption.findMany({ where: { orderId: orden.id }, select: { id: true, promotionId: true } });
        for (const uso of usos) {
          await tx.promotion.updateMany({ where: { id: uso.promotionId, usesCount: { gt: 0 } }, data: { usesCount: { decrement: 1 } } });
        }
        if (usos.length > 0) await tx.promotionRedemption.deleteMany({ where: { orderId: orden.id } });

        // Lo pagado con Puntos ES vuelve a los Puntos ES (nunca sale dinero de la empresa).
        // Decisión de Andrés (2026-09-15): es crédito para comprar aquí, no un reembolso.
        // C-132: en un pago mixto vuelve la parte en Puntos ES; lo del Pago Móvil se gestiona aparte, como antes
        const todoConPuntos = orden.paymentMethod === 'WALLET';
        const puntosPagados = todoConPuntos ? Number(orden.totalUSD) : Number(orden.pointsUSD ?? 0);
        const pagoConSaldo = puntosPagados > 0 && orden.paymentStatus === PaymentStatus.PAID;
        if (pagoConSaldo && orden.userId) {
          const saldo = await tx.userBalance.findUnique({
            where: { userId: orden.userId },
            select: { id: true },
          });
          if (saldo) {
            const total = puntosPagados;
            await tx.userBalance.update({
              where: { id: saldo.id },
              data: {
                balance: { increment: montoDecimal(total) },
                totalSpent: { decrement: montoDecimal(total) },
              },
            });
            await tx.transaction.create({
              data: {
                balanceId: saldo.id,
                type: 'REFUND',
                status: 'COMPLETED',
                amount: montoDecimal(total),
                currency: 'USD',
                description: `Puntos ES devueltos por la cancelación de la orden #${orden.orderNumber}`,
                reference: orden.orderNumber,
                paymentMethod: 'WALLET',
              },
            });
            if (todoConPuntos) data.paymentStatus = PaymentStatus.REFUNDED;
            reintegro = total;
          }
        }
      }

      const actualizada = await tx.order.update({
        where: { id },
        data,
        include: { items: true, user: { select: { name: true, email: true } } },
      });

      // Historial del envío que ve el cliente (C-100)
      const eventoPanel = patch.status && patch.status !== orden.status
        ? descripcionEventoPanel(patch.status, actualizada)
        : null;
      if (eventoPanel) {
        await tx.shipmentEvent.create({
          data: { orderId: id, source: 'ADMIN', statusCode: patch.status, description: eventoPanel, occurredAt: new Date() },
        });
      }

      return {
        tipo: 'ok' as const,
        ordenPrevia: orden,
        orden: actualizada,
        confirmandoPago,
        cancelando,
        motivo,
        reintegro,
        cambiosStock,
      };
    });

    if (resultado.tipo === 'no-encontrada') {
      return NextResponse.json({ error: 'Orden no encontrada' }, { status: 404 });
    }
    if (resultado.tipo === 'transicion-invalida') {
      return NextResponse.json(
        {
          error: resultado.repetida
            ? `La orden ya está ${resultado.desde.toLowerCase()}.`
            : `Una orden ${resultado.desde.toLowerCase()} no puede pasar a ${resultado.hasta.toLowerCase()}.`,
          permitidos: resultado.permitidos,
        },
        { status: 409 }
      );
    }
    if (resultado.tipo === 'regla') {
      return NextResponse.json({ error: resultado.error }, { status: 409 });
    }
    if (resultado.tipo === 'sin-motivo') {
      return NextResponse.json(
        { error: 'Se requiere una nota de cancelación con al menos 10 caracteres para informar al cliente del motivo.' },
        { status: 400 }
      );
    }

    const { ordenPrevia: oldOrder, orden: order, confirmandoPago, cancelando, motivo, reintegro, cambiosStock } = resultado;

    // C-127: el panel, la cuenta del cliente y la ficha del producto lo ven sin recargar
    void publicarOrdenes([order.id]);
    // Confirmar descuenta stock y cancelar lo devuelve: se publica el de todos sus productos
    if (oldOrder.status !== order.status) void publicarStock(order.items.map((item) => item.productId));

    if (cambiosStock.length > 0) {
      notifyStockCrossings(cambiosStock).catch((error) => console.error('Error enviando avisos de stock:', error));
      // C-284: si al confirmar el pago un producto quedó en 0, la tienda lo sabe ya (antes lo mostraba disponible hasta 60 s)
      after(() => renovarTiendaSiSeAgoto(cambiosStock.map((cambio) => cambio.productId)));
    }

    // Pago confirmado: si el cliente llegó por un promotor, nace su comisión pendiente (C-75)
    if (confirmandoPago) {
      recordPaidOrder(order.id).catch((error) => console.error('Error registrando comisión de promotor:', error));
      void avisarBoletoPorCompra(order.id);
      void avisarPedidoDigitalPorEntregar(order.id);
      // C-227: si lo despacha un proveedor, su aviso de venta (nunca antes del pago)
      after(() => avisarVentaAlProveedor(order.id));
    }
    // C-227: cancelada antes de la guía: "Se canceló: no lo despache" al proveedor que ya tenía el aviso
    if (cancelando) after(() => avisarCancelacionAlProveedor(order.id));

    // Avisos al cliente (fuera de la transacción: correos y notificaciones no deben bloquear el cambio)
    if (confirmandoPago && oldOrder.userId) {
      await createNotification({
        userId: oldOrder.userId,
        type: 'ORDER_PAID',
        title: 'Pago Confirmado',
        message: `El pago de tu orden #${oldOrder.orderNumber} ha sido confirmado.`,
        link: `/customer/orders`,
        icon: 'payment'
      });
      // C-219: "¡Pago confirmado!" también por correo (antes solo la campanita, y el cliente había leído "te avisaremos")
      if (order.user?.email) {
        try {
          const { asunto, html } = await correoDeCompra(order);
          await sendEmail({ to: order.user.email, subject: asunto, html });
        } catch (emailError) {
          console.error('Error sending payment confirmed email:', emailError);
        }
      }
    }

    if (patch.status && patch.status !== oldOrder.status && oldOrder.userId) {
      switch (patch.status) {
        case 'CONFIRMED':
          await createNotification({
            userId: oldOrder.userId,
            type: 'ORDER_CONFIRMED',
            title: 'Pedido Confirmado',
            message: `Tu pedido #${oldOrder.orderNumber} ha sido confirmado y está siendo procesado.`,
            link: `/customer/orders`,
            icon: 'confirm'
          });
          break;

        case 'PROCESSING':
          await createNotification({
            userId: oldOrder.userId,
            type: 'ORDER_CONFIRMED',
            title: 'Preparando tu Pedido',
            message: `Tu pedido #${oldOrder.orderNumber} está siendo preparado.`,
            link: `/customer/orders`,
            icon: 'package'
          });
          break;

        case 'READY_FOR_PICKUP':
          await createNotification({
            userId: oldOrder.userId,
            type: 'ORDER_CONFIRMED',
            title: 'Listo para Recoger',
            message: `Tu pedido #${oldOrder.orderNumber} está listo para recoger en tienda.`,
            link: `/customer/orders`,
            icon: 'store'
          });
          // C-219: con la dirección, el horario y lo que hay que llevar
          if (order.user?.email) {
            try {
              const { asunto, html } = await correoListoParaRetirar({ numero: oldOrder.orderNumber, nombre: order.user.name });
              await sendEmail({ to: order.user.email, subject: asunto, html });
            } catch (emailError) {
              console.error('Error sending ready for pickup email:', emailError);
            }
          }
          break;

        case 'SHIPPED':
          // C-227: la campana y el correo con la guía, en lib/order-enviada (también los usa la guía que anota el proveedor)
          await avisarClienteEnvio({ ...order, userId: oldOrder.userId, orderNumber: oldOrder.orderNumber });
          break;

        case 'DELIVERED':
          await notifyOrderDelivered(oldOrder.userId, oldOrder.orderNumber, order.id);

          if (order.user?.email) {
            try {
              await sendOrderDeliveredEmail(order.user.email, {
                orderNumber: oldOrder.orderNumber,
                customerName: order.user.name || 'Cliente',
              });
            } catch (emailError) {
              console.error('Error sending delivered email:', emailError);
            }
          }

          // La reseña se pide unos días después, por correo (C-157, /api/cron/resenas)
          break;

        case 'CANCELLED': {
          const avisoSaldo = reintegro > 0
            ? ` Te devolvimos ${formatPuntos(reintegro)} para tu próxima compra.`
            : '';
          await createNotification({
            userId: oldOrder.userId,
            type: 'ORDER_CANCELLED',
            title: 'Orden Cancelada',
            message: `Tu orden #${oldOrder.orderNumber} ha sido cancelada. ${motivo}${avisoSaldo}`,
            link: `/customer/orders`,
            icon: 'cancel'
          });

          try {
            // C-219: la plantilla está en lib/email-templates/pedidos (antes, escrita aquí). Todo lo que escribe el equipo va escapado
            if (order.user?.email) {
              const { asunto, html } = await correoOrdenCancelada({
                numero: oldOrder.orderNumber,
                nombre: order.user.name,
                motivo,
                total: Number(oldOrder.totalUSD),
                reintegro,
              });
              await sendEmail({ to: order.user.email, subject: asunto, html });
            }
          } catch (emailError) {
            console.error('Error sending cancellation email:', emailError);
            // Don't fail the cancellation if email fails
          }
          break;
        }
      }
    }

    // Bitácora (C-104): quién confirmó el pago, canceló o movió la orden
    if (confirmandoPago || cancelando || oldOrder.status !== order.status) {
      await registrarAccionAdmin(
        session,
        cancelando ? 'ORDER_CANCELLED' : confirmandoPago ? 'ORDER_PAYMENT_UPDATED' : 'ORDER_STATUS_CHANGED',
        { type: 'ORDER', id: order.id },
        {
          orden: oldOrder.orderNumber,
          total: Number(oldOrder.totalUSD),
          estadoAntes: oldOrder.status,
          estadoDespues: order.status,
          ...(cancelando ? { motivo: motivo.slice(0, 300), saldoDevuelto: reintegro } : {}),
        },
        request
      );
    }

    // Avisos al equipo (C-73): quién confirmó el pago o canceló, para que el resto lo sepa
    const actor = session?.user?.name || session?.user?.email || 'Un administrador';
    if (confirmandoPago) {
      emitAdminEvent({
        type: 'ORDER_PAID',
        title: `Pago confirmado · ${oldOrder.orderNumber}`,
        summary: `${actor} marcó la orden como pagada`,
        fields: [
          ['Total', formatUSD(Number(oldOrder.totalUSD))],
          ['Pago', formatPaymentMethod(oldOrder.paymentMethod)],
          ['Cliente', order.user?.name || order.user?.email],
        ],
        link: '/admin/orders',
      });
    }
    if (cancelando) {
      emitAdminEvent({
        type: 'ORDER_CANCELLED',
        title: `Orden cancelada · ${oldOrder.orderNumber}`,
        summary: `${actor} canceló la orden`,
        fields: [
          ['Total', formatUSD(Number(oldOrder.totalUSD))],
          ['Motivo', motivo.slice(0, 300)],
          ['Cliente', order.user?.name || order.user?.email],
          ['Puntos ES devueltos', reintegro > 0 ? formatUSD(reintegro) : null],
        ],
        link: '/admin/orders',
      });
    }

    return NextResponse.json(order);
  } catch (error) {
    if (error instanceof StockInsuficiente) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error('Error updating order:', error);
    return NextResponse.json({ error: 'Error al actualizar orden' }, { status: 500 });
  }
}
