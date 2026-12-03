// CUU2.1 - Tipos frontend de pedidos/carrito
export interface CartItem {
  codProducto: string;
  nombreProducto: string;
  descProducto: string;
  precioProducto: number;
  cantidad: number;
  stockProducto: number;
}

export interface OrderResumenLinea {
  codProducto: string;
  nombreProducto: string;
  descProducto: string;
  precioProducto: number;
  cantidadProd: number;
  subtotal: number;
}

export interface OrderResumen {
  lineas: OrderResumenLinea[];
  precioTotalSinDesc: number;
  precioTotalConDesc: number | null;
}

export interface OrderConfirmResponse {
  nroOrden: string;
}
