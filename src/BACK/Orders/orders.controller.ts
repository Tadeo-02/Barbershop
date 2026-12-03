import * as model from "./Orders";
import { Request, Response } from "express";
import { DatabaseError } from "../base/Base";
import { sanitizeOutput } from "../middleware/zodValidation";
import {
  OrderCancelResponseSchema,
  OrderCobroResponseSchema,
  OrderConfirmResponseSchema,
  OrderDetailResponseSchema,
  OrderMisPedidosItemSchema,
  OrderResumenResponseSchema,
} from "../Schemas/ordersSchema";
import {
  createDataResponse,
  createErrorResponse,
  getErrorMessage,
  type BackendErrorType,
} from "../lib/backendResponse";

const serverError = (message: string) => createErrorResponse(message, "server_error");

// CUU2.2 - traducir errores de dominio de pedidos a respuestas HTTP
const handleOrderError = (error: unknown, res: Response, fallback: string) => {
  if (error instanceof DatabaseError) {
    const statusByCode: Record<string, number> = {
      NOT_FOUND: 404,
      FORBIDDEN: 403,
      NOT_PENDING: 409,
      ALREADY_FINAL: 409,
      BRANCH_INVALID: 400,
      PAYMENT_REJECTED: 402,
    };
    const typeByCode: Record<string, BackendErrorType> = {
      NOT_FOUND: "not_found",
      FORBIDDEN: "forbidden",
    };
    const status = error.code ? statusByCode[error.code] ?? 400 : 400;

    // CUU2.2 paso 4 - pago rechazado por la billetera virtual
    res
      .status(status)
      .json(
        createErrorResponse(
          error.message,
          error.code ? typeByCode[error.code] ?? "validation_error" : "validation_error",
        ),
      );
    return;
  }

  res.status(500).json(serverError(getErrorMessage(error, fallback)));
};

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

// CUU2.2 - GET /pedidos/:nroOrden
export const obtenerPedido = async (req: Request, res: Response): Promise<void> => {
  try {
    const codCliente = req.user?.codUsuario;
    if (!codCliente) {
      res.status(401).json(createErrorResponse("No autenticado", "unauthorized"));
      return;
    }

    const { nroOrden } = req.params;
    const result = await model.obtenerPedido(nroOrden, codCliente);
    const safeResult = sanitizeOutput(OrderDetailResponseSchema, result);
    res.status(200).json(createDataResponse(safeResult));
  } catch (error: unknown) {
    handleOrderError(error, res, "Error al obtener el pedido");
  }
};

// CUU2.2 pasos 2-4 - PUT /pedidos/:nroOrden/cobro
export const cobrarPedido = async (req: Request, res: Response): Promise<void> => {
  try {
    const codCliente = req.user?.codUsuario;
    if (!codCliente) {
      res.status(401).json(createErrorResponse("No autenticado", "unauthorized"));
      return;
    }

    const { nroOrden } = req.params;
    const result = await model.cobrarPedido(nroOrden, codCliente, req.body);
    const safeResult = sanitizeOutput(OrderCobroResponseSchema, result);
    const message =
      result.estadoPedido === "Pagado" ? "Pedido pagado con Éxito" : undefined;

    res.status(200).json(createDataResponse(safeResult, message));
  } catch (error: unknown) {
    handleOrderError(error, res, "Error al cobrar el pedido");
  }
};

// CUU2.4 paso 1 - GET /pedidos/mis-pedidos
export const misPedidos = async (req: Request, res: Response): Promise<void> => {
  try {
    const codCliente = req.user?.codUsuario;
    if (!codCliente) {
      res.status(401).json(createErrorResponse("No autenticado", "unauthorized"));
      return;
    }

    const result = await model.misPedidos(codCliente);
    const safeResult = sanitizeOutput(OrderMisPedidosItemSchema, result);
    // CUU2.4 CA 1.a - sin pedidos se devuelve un listado vacío con 200
    res.status(200).json(createDataResponse(safeResult));
  } catch (error: unknown) {
    handleOrderError(error, res, "Error al obtener los pedidos");
  }
};

// CUU2.4 paso 3 - PUT /pedidos/:nroOrden/cancelar
export const cancelarPedido = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const codCliente = req.user?.codUsuario;
    if (!codCliente) {
      res.status(401).json(createErrorResponse("No autenticado", "unauthorized"));
      return;
    }

    const { nroOrden } = req.params;
    const result = await model.cancelarPedido(nroOrden, {
      tipo: "client",
      codUsuario: codCliente,
    });
    const safeResult = sanitizeOutput(OrderCancelResponseSchema, result);
    // CUU2.4 paso 4 - mensaje exacto del análisis
    res
      .status(200)
      .json(createDataResponse(safeResult, "Pedido cancelado con Éxito"));
  } catch (error: unknown) {
    handleOrderError(error, res, "Error al cancelar el pedido");
  }
};
