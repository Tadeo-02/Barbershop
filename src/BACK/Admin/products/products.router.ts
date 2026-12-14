import * as controller from "./products.controller";
import * as imageController from "./productImages.controller";
import { uploadProductImage } from "./productImageUpload";
import createRouter from "../../base/base.router";
import { Router } from "express";
import {
  userModificationLimiter,
  userLimiter,
} from "../../middleware/rateLimiter";
import {
  strictDeduplication,
  standardDeduplication,
} from "../../middleware/deduplication";
import { authMiddleware } from "../../middleware/authMiddleware";
import { csrfProtection } from "../../middleware/csrf";
import { requireRole } from "../../middleware/roleMiddleware";

const router: Router = createRouter(controller, {
  create: "/create",
  idParam: "codProducto",
  updatePath: "/update",
  middleware: {
    // GET /productos para cualquier usuario autenticado; el resto solo admin
    read: [authMiddleware, userLimiter],
    create: [
      authMiddleware,
      csrfProtection,
      requireRole("admin"),
      userModificationLimiter,
      strictDeduplication,
    ],
    update: [
      authMiddleware,
      csrfProtection,
      requireRole("admin"),
      userModificationLimiter,
      standardDeduplication,
    ],
    delete: [
      authMiddleware,
      csrfProtection,
      requireRole("admin"),
      userModificationLimiter,
      standardDeduplication,
    ],
  },
});

// Soporte administrativo - imagen de producto (rutas aparte, JSON intacto)
router.put(
  "/:codProducto/imagen",
  authMiddleware,
  csrfProtection,
  requireRole("admin"),
  userModificationLimiter,
  standardDeduplication,
  uploadProductImage,
  imageController.updateImagen,
);

router.delete(
  "/:codProducto/imagen",
  authMiddleware,
  csrfProtection,
  requireRole("admin"),
  userModificationLimiter,
  standardDeduplication,
  imageController.destroyImagen,
);

export default router;
