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
  // Soporte administrativo - imagen de producto
  imagenProducto: string | null;
}

export interface OrderResumen {
  lineas: OrderResumenLinea[];
  precioTotalSinDesc: number;
  precioTotalConDesc: number | null;
  // CUU2.1 CA 3.a - categoría vigente y porcentaje de descuento en productos
  nombreCategoria: string | null;
  descuentoProducto: number;
}

export interface OrderConfirmResponse {
  nroOrden: string;
}
