import { Router } from "express";
import * as controller from "./orders.controller";
import { authMiddleware } from "../middleware/authMiddleware";
import { csrfProtection } from "../middleware/csrf";
import { requireRole } from "../middleware/roleMiddleware";
import { userLimiter, userModificationLimiter } from "../middleware/rateLimiter";
import { strictDeduplication } from "../middleware/deduplication";
import { validateRequest } from "../middleware/zodValidation";
import { OrderResumenInputSchema } from "../Schemas/ordersSchema";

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

export default router;
