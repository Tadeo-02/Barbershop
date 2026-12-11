import { Router } from "express";
import * as controller from "./orders.controller";
import { authMiddleware } from "../middleware/authMiddleware";
import { csrfProtection } from "../middleware/csrf";
import { requireRole } from "../middleware/roleMiddleware";
import { userLimiter, userModificationLimiter } from "../middleware/rateLimiter";
import {
  standardDeduplication,
  strictDeduplication,
} from "../middleware/deduplication";
import { validateRequest } from "../middleware/zodValidation";
import {
  CobroPedidoInputSchema,
  OrderNroOrdenParamSchema,
  OrderRegistroQuerySchema,
  OrderResumenInputSchema,
} from "../Schemas/ordersSchema";

const router: Router = Router();

// CUU2.1 - rutas fijas antes de /:nroOrden
// CUU2.1 paso 3 - resumen (no persiste)
router.post(
  "/resumen",
  authMiddleware,
  requireRole("client"),
  userLimiter,
  validateRequest({ body: OrderResumenInputSchema }),
  controller.resumen,
);

// CUU2.1 paso 4 - confirmar compra
router.post(
  "/",
  authMiddleware,
  csrfProtection,
  requireRole("client"),
  userModificationLimiter,
  strictDeduplication,
  validateRequest({ body: OrderResumenInputSchema }),
  controller.confirmarCompra,
);

// CUU2.4 paso 1 - listado de pedidos del cliente (ruta fija antes de /:nroOrden)
router.get(
  "/mis-pedidos",
  authMiddleware,
  requireRole("client"),
  userLimiter,
  controller.misPedidos,
);

// Soporte administrativo - registro de pedidos (ruta fija antes de /:nroOrden)
router.get(
  "/registro",
  authMiddleware,
  requireRole("admin"),
  userLimiter,
  validateRequest({ query: OrderRegistroQuerySchema }),
  controller.registro,
);

// CUR02 CA 6.a.1 / RN29 - cancelar pedidos no retirados a tiempo (ruta fija)
router.post(
  "/vencidos/cancelar",
  authMiddleware,
  csrfProtection,
  requireRole("admin"),
  userModificationLimiter,
  standardDeduplication,
  controller.cancelarPedidosVencidos,
);

// CUU2.3 paso 1 - buscar pedido para retiro (ruta fija antes de /:nroOrden)
router.get(
  "/retiro/:nroOrden",
  authMiddleware,
  requireRole("barber"),
  userLimiter,
  validateRequest({ params: OrderNroOrdenParamSchema }),
  controller.obtenerPedidoRetiro,
);

// CUU2.2 paso 3 - la billetera simula el pago (antes de /:nroOrden)
router.post(
  "/:nroOrden/billetera/pagar",
  authMiddleware,
  csrfProtection,
  requireRole("client"),
  userModificationLimiter,
  standardDeduplication,
  validateRequest({ params: OrderNroOrdenParamSchema }),
  controller.pagarBilletera,
);

// CUU2.2 - obtener el pedido para el checkout
router.get(
  "/:nroOrden",
  authMiddleware,
  requireRole("client"),
  userLimiter,
  validateRequest({ params: OrderNroOrdenParamSchema }),
  controller.obtenerPedido,
);

// CUU2.2 paso 2 - cobrar pedido (efectivo o solicitar cobro a la billetera)
router.put(
  "/:nroOrden/cobro",
  authMiddleware,
  csrfProtection,
  requireRole("client"),
  userModificationLimiter,
  standardDeduplication,
  validateRequest({
    params: OrderNroOrdenParamSchema,
    body: CobroPedidoInputSchema,
  }),
  controller.cobrarPedido,
);

// CUU2.3 CA 1.a.1 - cobrar en efectivo un pedido de la sucursal
router.put(
  "/:nroOrden/cobro-efectivo",
  authMiddleware,
  csrfProtection,
  requireRole("barber"),
  userModificationLimiter,
  standardDeduplication,
  validateRequest({ params: OrderNroOrdenParamSchema }),
  controller.cobrarPedidoEfectivo,
);

// CUU2.3 paso 2 - registrar la entrega de un pedido Pagado
router.put(
  "/:nroOrden/retirar",
  authMiddleware,
  csrfProtection,
  requireRole("barber"),
  userModificationLimiter,
  standardDeduplication,
  validateRequest({ params: OrderNroOrdenParamSchema }),
  controller.retirarPedido,
);

// CUU2.4 paso 3 - cancelar pedido
router.put(
  "/:nroOrden/cancelar",
  authMiddleware,
  csrfProtection,
  requireRole("client", "barber"),
  userModificationLimiter,
  standardDeduplication,
  validateRequest({ params: OrderNroOrdenParamSchema }),
  controller.cancelarPedido,
);

export default router;
