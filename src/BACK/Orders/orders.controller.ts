import * as model from "./Orders";
import { Request, Response } from "express";
import { DatabaseError } from "../base/Base";
import { sanitizeOutput } from "../middleware/zodValidation";
import {
  OrderConfirmResponseSchema,
  OrderResumenResponseSchema,
} from "../Schemas/ordersSchema";
import { createDataResponse, createErrorResponse, getErrorMessage } from "../lib/backendResponse";

const serverError = (message: string) => createErrorResponse(message, "server_error");

// CUU2.1 paso 3 - POST /pedidos/resumen
export const resumen = async (req: Request, res: Response): Promise<void> => {
  try {
    const codCliente = req.user?.codUsuario;
    if (!codCliente) {
      res.status(401).json(createErrorResponse("No autenticado", "unauthorized"));
      return;
    }
    const { lineas } = req.body as { lineas: Array<{ codProducto: string; cantidad: number }> };
    // CUU2.1 paso 3 / DD 3.S - mostrarCompra sin persistir
    const result = await model.resumen(codCliente, lineas || []);
    const safeResult = sanitizeOutput(OrderResumenResponseSchema, result);
    res.status(200).json(createDataResponse(safeResult));
  } catch (error: unknown) {
    if (error instanceof DatabaseError) {
      const status = error.code === "NO_STOCK" ? 409 : 400;
      // CUU2.1 CA 1.a (CUR02) - mensaje exacto sin stock
      res.status(status).json(createErrorResponse(error.message, status === 409 ? "validation_error" : "validation_error"));
      return;
    }
    res.status(500).json(serverError(getErrorMessage(error, "Error al obtener resumen del pedido")));
  }
};

// CUU2.1 paso 4 - POST /pedidos
export const confirmarCompra = async (req: Request, res: Response): Promise<void> => {
  try {
    const codCliente = req.user?.codUsuario;
    if (!codCliente) {
      res.status(401).json(createErrorResponse("No autenticado", "unauthorized"));
      return;
    }
    const { lineas } = req.body as { lineas: Array<{ codProducto: string; cantidad: number }> };
    // CUU2.1 paso 4 - confirmar compra, crea pedido Pendiente y descuenta stock
    const result = await model.confirmarCompra(codCliente, lineas || []);
    const safeResult = sanitizeOutput(OrderConfirmResponseSchema, result);
    res.status(201).json(createDataResponse(safeResult, "Pedido creado exitosamente"));
  } catch (error: unknown) {
    if (error instanceof DatabaseError) {
      // CUU2.1 CA 1.a (CUR02) - "No hay productos disponibles"
      const status = error.code === "NO_STOCK" ? 409 : 400;
      res.status(status).json(createErrorResponse(error.message, "validation_error"));
      return;
    }
    res.status(500).json(serverError(getErrorMessage(error, "Error al confirmar la compra")));
  }
};
