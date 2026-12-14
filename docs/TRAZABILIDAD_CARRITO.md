# Trazabilidad — Carrito de compras (CUU2.1 a CUU2.4)

Documento de verificación entre el análisis (casos de uso, diccionarios, reglas de
negocio y GUI) y la implementación del carrito de productos con retiro en sucursal.

- **Alcance funcional:** CUU2.1 Seleccionar productos, CUU2.2 Cobrar pedido,
  CUU2.3 Entregar pedido, CUU2.4 Cancelar pedido.
- **Soporte relacionado:** CUR02 CA 6.a.1 / RN29 (cancelación automática de pedidos
  no retirados) y panel de administración de productos/pedidos.
- **Convención:** las referencias `archivo:línea` apuntan al código actual. El
  prefijo `src/BACK` es backend Express/Prisma y `src/FRONT` es React.

Leyenda: ✅ implementado y verificado en código · ⚠️ implementado con una
observación · ➖ no aplica / fuera de alcance.

## Resumen

| Caso de uso | Actor | Estado | Pantalla principal |
|:-|:-|:-:|:-|
| CUU2.1 Seleccionar productos | Cliente | ✅ | `Products.tsx`, `Cart.tsx` |
| CUU2.2 Cobrar pedido | Cliente | ✅ | `Checkout.tsx`, `WalletPayment.tsx` |
| CUU2.3 Entregar pedido | Barbero | ✅ | `PickupOrders.tsx` |
| CUU2.4 Cancelar pedido | Cliente (y barbero) | ✅ | `Orders.tsx` |
| CUR02 6.a.1 / RN29 | Sistema / Admin | ✅ | Scheduler + `OrdersRegistry.tsx` |

---

## CUU2.1 — Seleccionar productos

Actor: cliente. Pantallas: `src/FRONT/views/pages/Client/Products.tsx`,
`Cart.tsx` (GUI2.1.1, GUI2.1.2, GUI2.1.3).

| Requisito | Implementación | Estado |
|:-|:-|:-:|
| Paso 1: ver productos (nombre, descripción, precio, stock) | `GET /productos` (`src/BACK/Admin/products/products.router.ts:16`); listado y filtro de stock en `Products.tsx:18-22` | ✅ |
| Paso 2: elegir producto y cantidad (repetible) | `Products.tsx:35-48` + `addItem` en `CartContext.tsx:42-54` | ✅ |
| Paso 3: finalizar selección y ver `mostrarCompra` (líneas + total sin/con descuento) | `POST /pedidos/resumen` (`orders.router.ts:23`, `Orders.ts:45-91`); render en `Cart.tsx:166-232` | ✅ |
| Paso 4: confirmar compra → pedido `Pendiente` con `nroOrden` | `POST /pedidos` (`orders.router.ts:33`, `Orders.ts:94-208`); `Cart.tsx:129-155` navega al checkout | ✅ |
| CA modificar cantidad | `Cart.tsx:87-126` (input, +/−, Enter/blur) y `CartContext.tsx:57-67`; mensaje exacto `Cambio realizado con éxito` (`Cart.tsx:111,124`) | ✅ |
| CA cliente con descuento ve total con y sin descuento | `calcularTotales` (`src/BACK/lib/pedidos.ts:86-105`) y render condicional `Cart.tsx:223-230` | ✅ |
| CA 1.a (CUR02): sin stock → informar y terminar | `Orders.ts:65-68` y `:116-119` devuelven `No hay productos disponibles`; carrito vacío muestra el mismo texto (`Products.tsx:55-56`) | ✅ |
| Integridad de stock (sin carreras) | Descuento atómico `updateMany` con `stockProducto >= cantidad` en `Orders.ts:179-193` | ✅ |

Observaciones:

- El stock real se valida de nuevo al confirmar; el carrito guarda una copia del
  stock al agregar (`CartItem.stockProducto`) solo para limitar la UI.
- El resumen no persiste (`resumen`), tal como pide el paso 3.

---

## CUU2.2 — Cobrar pedido

Actor: cliente. Pantallas: `src/FRONT/views/pages/Client/Checkout.tsx`
(GUI2.2.1, GUI2.2.2) y `WalletPayment.tsx` (GUI2.2.4); la pantalla de éxito
GUI2.2.3 vive en `src/FRONT/views/components/orders/OrderPaidSuccess.tsx`. Rutas
`/client/checkout/:nroOrden` y `/client/checkout/:nroOrden/billetera`
(`src/FRONT/views/App.tsx:121-139`).

| Requisito | Implementación | Estado |
|:-|:-|:-:|
| Paso 1: ver sucursales (código, calle, altura) | `GET /sucursales` público y solo activas (`Branches.ts:52-67`); render `Checkout.tsx:225-239,341-360` | ✅ |
| Paso 2: elegir sucursal, método de pago y datos del encargado | Formulario react-hook-form `Checkout.tsx:54-73,334-441`; `PUT /pedidos/:nroOrden/cobro` (`Orders.ts:487-584`) | ✅ |
| Paso 2: billetera virtual solicita el cobro con el monto | `Orders.ts:560-581` invoca `solicitarCobro` (`src/BACK/lib/billeteraVirtual.ts:31-46`), que solo genera la referencia; `Checkout.tsx:280-284` navega a `WalletPayment.tsx` | ✅ |
| Paso 2/CA 2.a: efectivo registra el método y queda `Pendiente` | `Orders.ts:551-559`; leyenda `Pagás al retirar` en `OrderPaidSuccess.tsx:70-75` | ✅ |
| Paso 3: la billetera (mock) procesa el pago y comunica el resultado | `POST /pedidos/:nroOrden/billetera/pagar` (`orders.router.ts:85-97`, `orders.controller.ts:162-179`) y `pagarBilletera` (`Orders.ts:589-665`) con `confirmarCobro` (`billeteraVirtual.ts:48-64`) | ✅ |
| Paso 3: billetera aprueba → `Pagado` y se muestra `nroOrden` | `updateMany` condicional a `Pagado` (`Orders.ts:634-649`); pantalla GUI2.2.3 (`OrderPaidSuccess.tsx:38-84`) | ✅ |
| Paso 3/CA 3.a: rechazo de la billetera → el pedido sigue `Pendiente` | `Orders.ts:626-633` devuelve el mensaje exacto (HTTP 402); pantalla de rechazo con reintento, efectivo o Mis Pedidos (`WalletPayment.tsx:197-237`) | ✅ |
| Datos del encargado del retiro | Persistidos en `Pedido` (`Orders.ts:526-545`), validados en `ordersSchema.ts:52-72` | ✅ |
| Sucursal existente y activa | `Orders.ts:514-524` (`BRANCH_INVALID`, HTTP 400) | ✅ |
| Mensaje de pago aprobado | `Pedido pagado con Éxito` (`orders.controller.ts:153,176`) | ✅ |
| Billetera mock | `BILLETERA_MOCK_RECHAZAR=true` hace que `confirmarCobro` rechace (`billeteraVirtual.ts:55`); `WalletPayment.tsx:121-159` solo inicia el pago | ✅ |

Observaciones:

- El cobro en efectivo no cambia el estado: sigue `Pendiente` hasta que el barbero
  lo cobra (CUU2.3 CA 1.a).
- La pantalla de éxito se titula `Pedido Cobrado` también para efectivo; el texto
  de la leyenda aclara que se paga al retirar. Se deja por fidelidad a GUI2.2.3.
- Al rechazarse el pago, el pedido conserva `metodoPago` "Billetera virtual" y
  sigue `Pendiente`: se puede reintentar o elegir efectivo desde el checkout.
- El resultado del pago lo decide el mock de la billetera (`BILLETERA_MOCK_RECHAZAR`),
  no el cliente desde la pantalla `MechaPay`.

---

## CUU2.3 — Entregar pedido

Actor: barbero de la sucursal del pedido. Pantalla:
`src/FRONT/views/pages/Barber/orders/PickupOrders.tsx`
(GUI2.3.1 a GUI2.3.4). Ruta `/Barber/Orders` (`App.tsx:220-227`) y acceso desde
`HomePageBarber.tsx:97-100,182-184`.

| Requisito | Implementación | Estado |
|:-|:-|:-:|
| Precondición: barbero con sucursal asignada | `PickupOrders.tsx:132-139`; backend `Orders.ts:284-290` (`BRANCH_REQUIRED`, 403) | ✅ |
| Paso 1: ingresar `nroOrden` y validarlo | `GET /pedidos/retiro/:nroOrden` (`orders.router.ts:75-82`); normalización RN7 en `PickupOrders.tsx:196-207` | ✅ |
| Paso 1: mostrar nroOrden, estado, fecha, hora, precios, método de pago, productos, cantidades, DNI, nombre y apellido | `Orders.ts:330-360`; render `PickupOrders.tsx:365-466` | ✅ |
| Restricción a pedidos de la propia sucursal | `obtenerPedidoDeSucursal` (`Orders.ts:277-316`); no revela pedidos de otras sucursales | ✅ |
| CA 1.a.1: cobrar en efectivo un pedido `Pendiente` | Botón en `PickupOrders.tsx:481-492`; `PUT /:nroOrden/cobro-efectivo` (`orders.router.ts:110-119`, `Orders.ts:364-405`) | ✅ |
| Paso 2: indicar entrega → `Retirado` | Confirmación GUI2.3.3 (`PickupOrders.tsx:272-316`); `PUT /:nroOrden/retirar` (`Orders.ts:408-444`) | ✅ |
| CA 1.b: cancelación por barbero | Botón/confirmación en `PickupOrders.tsx:507-518`; `PUT /:nroOrden/cancelar` con rol barbero (`orders.controller.ts:260-275`) | ✅ |
| CA 1.c: `nroOrden` inexistente / de otra sucursal | 404 con `Nro. de orden no coincide con ningún pedido` (`Orders.ts:303-313`); toast `PickupOrders.tsx:161-167` | ✅ |
| Solo `Pagado` puede retirarse | `puedeRetirar` (`src/BACK/lib/pedidos.ts:111-112`); validación `Orders.ts:418-425` | ✅ |
| Mensajes exactos | `Retiro registrado con Éxito` y `Pedido cobrado con éxito` (`orders.controller.ts:216-240`) | ✅ |
| Pedido cancelado no se muestra | `Orders.ts:325-328` (`El pedido está cancelado`) | ✅ |

---

## CUU2.4 — Cancelar pedido

Actor: cliente dueño del pedido (y barbero para su sucursal). Pantallas:
`src/FRONT/views/pages/Client/Orders.tsx` (GUI2.4.1 a GUI2.4.4). Rutas
`/client/orders` y `/client/orders/:nroOrden` (`App.tsx:129-145`).

| Requisito | Implementación | Estado |
|:-|:-|:-:|
| Paso 1: ver pedidos realizados | `GET /pedidos/mis-pedidos` (`orders.router.ts:45-51`, `Orders.ts:569-596`); listado `Orders.tsx:130-267` | ✅ |
| Paso 2: ver detalle (fecha, hora, productos, cantidades, total, método de pago, estado) | `GET /pedidos/:nroOrden` (`Orders.ts:211-274`); render `Orders.tsx:269-565` | ✅ |
| Paso 3: cancelar → `Cancelado` | Confirmación GUI2.4.3 (`Orders.tsx:335-371`); `PUT /:nroOrden/cancelar` (`orders.router.ts:134-143`) | ✅ |
| CA 1.a: sin pedidos | Texto `No tiene pedidos realizados` (`Orders.tsx:192-194`) | ✅ |
| CA 2.a: pedido `Retirado` o `Cancelado` | Backend `puedeCancelar` exclusivo de `Pendiente/Pagado` (`Orders.ts:684-690`) y mensaje `El pedido ya fue cancelado o retirado`; la UI oculta el botón (`Orders.tsx:448-449,552`) | ✅ |
| CA 3.a: avisar a la billetera virtual al cancelar un pedido pagado con billetera | `informarCancelacion` (`Orders.ts:727-744`, `billeteraVirtual.ts:46-55`) | ✅ |
| Devolver stock al cancelar | Transacción `Orders.ts:697-725` (incrementa `stockProducto`) | ✅ |
| Seguridad: el cliente solo cancela sus pedidos | `Orders.ts:679-682` (404 si no es dueño) | ✅ |
| Mensaje exacto | `Pedido cancelado con Éxito` (`orders.controller.ts:283-286`) | ✅ |

Observaciones:

- Un pedido `Pendiente` con billetera (o sin método) se puede retomar desde
  `Mis Pedidos` con `Completar pago` (`Orders.tsx:81-86,247-254`).
- El barbero también puede cancelar (CUU2.3 CA 1.b) y recibe
  `Pedido cancelado con éxito` (`orders.controller.ts:270-273`).

---

## Reglas de negocio

| Regla | Implementación | Estado |
|:-|:-|:-:|
| RN7 — `nroOrden` identifica el pedido | Código corto de 6 caracteres (alfabeto sin caracteres ambiguos) en `src/BACK/lib/pedidos.ts:4-41`; se normaliza en schemas (`ordersSchema.ts:40-47`) | ✅ |
| RN12 — turnos y pedidos independientes | No hay relación entre `Turno` y `Pedido` en `prisma/schema.prisma`; routers separados | ✅ |
| RN15 — estados y transiciones | `ESTADOS`, `puedeCancelar`, `puedeRetirar` (`pedidos.ts:43-48,107-112`); transiciones validadas en `Orders.ts` | ✅ |
| RN16 — un pedido tiene uno o más productos | `OrderResumenInputSchema.lineas.min(1)` (`ordersSchema.ts:16-18`); líneas creadas en `Orders.ts:168-177` | ✅ |
| RN17 — total = suma de productos (− descuento) | `calcularSubtotal`/`calcularTotales` (`pedidos.ts:80-105`) | ✅ |
| RN23 — un cliente Vetado puede comprar | No se bloquea por categoría; solo se usa `descuentoProducto` (`Orders.ts:50-52,99-101`) | ✅ |
| RN25 — Premium 10% en productos | Se aplica el porcentaje de `categoriaActual.descuentoProducto` (`Orders.ts:52,83`; `pedidos.ts:95-104`) | ✅ |
| RN29 — plazo de retiro 7 días hábiles | `fechaLimiteRetiro`/`estaVencido` (`pedidos.ts:114-146`) | ✅ |

Notas:

- Las fechas se guardan como "reloj local de Argentina expresado en UTC" mediante
  `ahoraArgentina()` (`pedidos.ts:57-77`), igual que la convención de turnos.
- RN7 en esta implementación es un **código aleatorio corto**, no un UUID ni un
  código que codifique atributos del pedido (ver Supuestos).

---

## CUR02 CA 6.a.1 / RN29 — Cancelación automática de vencidos

| Requisito | Implementación | Estado |
|:-|:-|:-:|
| Cancelar pedidos no retirados en 7 días hábiles | `cancelarPedidosVencidos` (`Orders.ts:767-815`); `fechaLimiteRetiro`/`estaVencido` | ✅ |
| Ejecución periódica | Al iniciar el backend y cada 60 minutos (`index.ts:144-166`) | ✅ |
| Disparo manual para administración | `POST /pedidos/vencidos/cancelar` (`orders.router.ts:63-72`); botón en `OrdersRegistry.tsx:218-278,336-346` | ✅ |
| Devolver stock e informar a la billetera | Reutiliza `cancelarPedido` (`Orders.ts:662-763`) | ✅ |
| Pedidos `Cancelado` no se muestran al barbero | `Orders.ts:325-328` | ✅ |

La consulta de candidatos usa un corte conservador de 9 días calendario
(`Orders.ts:771-774`) y luego confirma con `estaVencido`; 7 días hábiles siempre
implican al menos 9 días calendario, por lo que ningún pedido vencido queda afuera.

---

## Interfaz (GUI)

| GUI | Descripción | Implementación | Estado |
|:-|:-|:-|:-:|
| GUI2.1.1 | Seleccionar Productos | `Products.tsx` | ✅ |
| GUI2.1.2 | Listado Pedido | `Cart.tsx` | ✅ |
| GUI2.1.3 | Pedido Realizado | Pantalla de éxito del checkout (`Checkout.tsx:312-371`) | ✅ |
| GUI2.2.1 | Seleccionar sucursal de retiro | `Checkout.tsx:389-416` | ✅ |
| GUI2.2.2 | Ingresar método de pago | `Checkout.tsx:418-446` | ✅ |
| GUI2.2.3 | Pedido Cobrado | `Checkout.tsx:325-371` | ✅ |
| GUI2.3.1 | Buscar Pedido | `PickupOrders.tsx:122-207,332-359` | ✅ |
| GUI2.3.2 | Acciones Pedido | `PickupOrders.tsx:468-520` | ✅ |
| GUI2.3.3 | Confirmar Entrega | `PickupOrders.tsx:272-316` | ✅ |
| GUI2.3.4 | Entrega Realizada | Toasts y refresco `PickupOrders.tsx:241-256` | ✅ |
| GUI2.4.1 | Pedidos Reservados | `Orders.tsx:129-267` | ✅ |
| GUI2.4.2 | Detalles Pedido | `Orders.tsx:269-565` | ✅ |
| GUI2.4.3 | Confirmar Cancelación Pedido | `Orders.tsx:334-371` | ✅ |
| GUI2.4.4 | Cancelación Pedido Registrada | Toast en `Orders.tsx:387-398` | ✅ |

Navegación:

- Cliente: botón `Comprar productos` en `Home.tsx:326-332`; ícono de carrito con
  contador en `Header.tsx:126-131`; `Mis Pedidos` en el menú (`Header.tsx:250-263`).
- Barbero: tarjeta `Retiro de pedidos` (`HomePageBarber.tsx:182-184`).
- Admin: tarjeta `Pedidos` (`HomePageAdmin.tsx:125-139`) y ABM `Productos`.

---

## Mensajes exactos

| Mensaje | Dónde se muestra | Implementación | Estado |
|:-|:-|:-|:-:|
| `Cambio realizado con éxito` | Carrito al cambiar cantidad | `Cart.tsx:111,124` | ✅ |
| `No hay productos disponibles` | Sin stock / carrito de productos vacío | `Orders.ts:67,118,191`; `Products.tsx:56` | ✅ |
| `Pedido pagado con Éxito` | Pago con billetera aprobado | `orders.controller.ts:153,176`; `WalletPayment.tsx:157` | ✅ |
| `El pago fue rechazado por la billetera virtual. Tu pedido fue guardado: podés completar el pago más tarde desde Mis Pedidos o pagar en efectivo.` | Rechazo de billetera (HTTP 402) | `Orders.ts:626-633` | ✅ |
| `Tu pedido fue guardado. Si no podés realizar tu pago en este momento, volvé más tarde y completalo desde Mis Pedidos. También podés pagar en efectivo.` | Pantalla de pago rechazado | `WalletPayment.tsx:35-36,205` | ✅ |
| `Retiro registrado con Éxito` | Entrega registrada | `orders.controller.ts:273` | ✅ |
| `Pedido cobrado con éxito` | Cobro en efectivo | `orders.controller.ts:251` | ✅ |
| `Pedido cancelado con éxito` | Cancelación por barbero | `orders.controller.ts:306` | ✅ |
| `Nro. de orden no coincide con ningún pedido` | Búsqueda de retiro | `Orders.ts:309-312` | ✅ |
| `No tiene pedidos realizados` | Cliente sin pedidos | `Orders.tsx:194` | ✅ |
| `El pedido ya fue cancelado o retirado` | Cancelar un pedido final | `Orders.ts:686-689` | ✅ |
| `Pedido cancelado con Éxito` | Cancelación por cliente | `orders.controller.ts:286` | ✅ |

---

## API

Todas las rutas se montan en `/pedidos` (`index.ts:114`) salvo productos
(`index.ts:113`). El router está en `src/BACK/Orders/orders.router.ts`.

| Método | Ruta | Rol | Persiste | Handler |
|:-|:-|:-|:-:|:-|
| POST | `/pedidos/resumen` | client | No | `orders.controller.ts:66` |
| POST | `/pedidos` | client | Sí (Pendiente) | `orders.controller.ts:90` |
| GET | `/pedidos/:nroOrden` | client (dueño) | No | `orders.controller.ts:114` |
| PUT | `/pedidos/:nroOrden/cobro` | client (dueño) | Sí | `orders.controller.ts:132` |
| POST | `/pedidos/:nroOrden/billetera/pagar` | client (dueño) | Sí | `orders.controller.ts:162` |
| GET | `/pedidos/mis-pedidos` | client | No | `orders.controller.ts:184` |
| GET | `/pedidos/retiro/:nroOrden` | barber (sucursal) | No | `orders.controller.ts:219` |
| PUT | `/pedidos/:nroOrden/cobro-efectivo` | barber (sucursal) | Sí | `orders.controller.ts:236` |
| PUT | `/pedidos/:nroOrden/retirar` | barber (sucursal) | Sí | `orders.controller.ts:258` |
| PUT | `/pedidos/:nroOrden/cancelar` | client / barber | Sí | `orders.controller.ts:280` |
| GET | `/pedidos/registro` | admin | No | `orders.controller.ts:202` |
| POST | `/pedidos/vencidos/cancelar` | admin | Sí | `orders.controller.ts:326` |
| GET | `/productos` | autenticado | No | `base.controller.ts:51` |
| POST/PUT/DELETE | `/productos/...` | admin | Sí | `products.router.ts:16-45` |
| PUT | `/productos/:codProducto/imagen` | admin | Sí (multipart, campo `imagen`) | `productImages.controller.ts` |
| DELETE | `/productos/:codProducto/imagen` | admin | Sí | `productImages.controller.ts` |

Detalles de middlewares: `/pedidos/resumen` usa `requireRole("client")` y
`userLimiter`; las escrituras agregan `csrfProtection`, `userModificationLimiter` y
deduplicación. Las rutas fijas (`/resumen`, `/mis-pedidos`, `/registro`,
`/vencidos/cancelar`, `/retiro/...`) y `/billetera/pagar` están declaradas antes
de `/:nroOrden` (`orders.router.ts:24-101`).

### Regla de `sanitizeOutput`

`sanitizeOutput(schema, data)` envuelve automáticamente los arrays con `z.array`
(`src/BACK/middleware/zodValidation.ts:84-94`). Por eso los controllers le pasan
siempre el schema de **un elemento**:

```ts
const safeResult = sanitizeOutput(OrderMisPedidosItemSchema, result);
```

Pasar `z.array(...)` produce el error `expected array, received object` al validar
una lista de listas. Esta regla ya está aplicada en todos los handlers de pedidos
(por ejemplo `orders.controller.ts:193`).

---

## Modelo de datos

`prisma/schema.prisma` (no versionado; se obtiene con `prisma db pull`):

| Modelo | Tabla | Campos usados por el carrito |
|:-|:-|:-|
| `Producto` | `productos` | `codProducto`, `nombreProducto`, `descProducto`, `precioProducto`, `stockProducto`, `imagenProducto` (ruta relativa opcional) |
| `Pedido` | `pedidos` | `nroOrden`, `fechaPedido`, `horaPedido`, `estadoPedido`, `metodoPago`, totales, `codCliente`, `codSucursal`, datos del encargado |
| `LineaPedido` | `lineas_pedido` | `codLineaPedido`, `nroOrden`, `codProducto`, `cantidadProd`, `precioUnitario`, `subtotal` |

`LineaPedido` tiene `@@unique([nroOrden, codProducto])`, lo que respalda la
normalización de líneas duplicadas en `Orders.ts:31-42`.

---

## Soporte fuera de los CUU2.x

- **ABM de productos (admin):** `src/BACK/Admin/products/*`,
  `src/FRONT/views/pages/Admin/products/*`. Un producto usado en pedidos no se puede
  eliminar (`Products.ts:192-202`).
- **Imagen de producto (soporte administrativo):** rutas aparte que no cambian el
  JSON del CRUD: `PUT /productos/:codProducto/imagen` (multipart, campo `imagen`,
  JPG/PNG/WEBP hasta 2 MB, nombre aleatorio `<uuid>`) y
  `DELETE /productos/:codProducto/imagen`. Archivos en `public/images/productos/`
  (se sirven directo desde `public/`); se borran al reemplazar la imagen o eliminar
  el producto. Placeholder en `public/images/productos/placeholder.svg`.
- **Registro de pedidos (admin, solo lectura):** `OrdersRegistry.tsx` +
  `GET /pedidos/registro`. Filtra por estado, sucursal y número; no edita pedidos.
- **Cancelación de vencidos:** botón en el registro admin y scheduler del backend.

---

## Supuestos

1. **RN7:** el análisis pide que `nroOrden` "codifique el pedido"; se interpretó
   como un identificador corto único de 6 caracteres (base32 sin `0/1/I/L/O`),
   mostrado como `ABC-123`, en lugar de un UUID.
2. El descuento de categoría (`RN25`) se aplica sobre el total de productos; si no
   hay descuento (`<= 0`) el total con descuento se guarda como `null` y la UI
   muestra un único total.
3. El pago con billetera es un mock local; no hay integración real. La pantalla
   `MechaPay` llama a `POST /pedidos/:nroOrden/billetera/pagar` y `confirmarCobro`
   decide el resultado según `BILLETERA_MOCK_RECHAZAR`.
4. El efectivo deja el pedido `Pendiente`; se cobra recién cuando el barbero lo
   entrega (CUU2.3 CA 1.a).
5. El barbero puede cancelar pedidos `Pendiente` o `Pagado` de su sucursal, igual
   que el cliente.
6. La fecha/hora del pedido se guarda con la convención "hora local de Argentina
   como UTC" (`ahoraArgentina`), consistente con los turnos.
7. Los pedidos cancelados no se muestran en la búsqueda de retiro del barbero.
8. Un pedido de cliente solo es visible para su dueño; el barbero solo ve pedidos
   de su sucursal.

## Discrepancias y observaciones

1. **`prisma/schema.prisma`:** `Pedido.nroOrden` sigue declarado como
   `@db.VarChar(36)` con `@default(dbgenerated("(uuid())"))`, aunque la aplicación
   genere códigos de 6 caracteres. Funciona porque el valor siempre se envía, pero
   el esquema de la base no refleja el cambio. Ver Pendientes.
2. **Etiqueta de comentario:** `ordersSchema.ts:88` decía `CUU2.4 CA 6.a`; en el
   resumen de CUU2.4 no existe un CA 6.a (6.a pertenece a CUR02). Se corrigió el
   comentario a "paso 2 - sucursal de retiro".
3. **Pantalla GUI2.2.3:** el título `Pedido Cobrado` se muestra también para pagos
   en efectivo (que todavía están `Pendiente`). Se mantiene por fidelidad al nombre
   de la GUI; la leyenda aclara que se paga al retirar.
4. **`.agents/AGENTS.md`:** la lista de rutas del proxy de Vite no incluía
   `/productos` ni `/pedidos` (sí están en `vite.config.ts:38-39`). Se actualizó la
   documentación.
5. **`OrderMisPedidosResponseSchema`:** era un `z.array(...)` exportado y sin uso;
   representaba el mismo riesgo que el bug de listas de `sanitizeOutput`. Se
   eliminó.
6. **`.agents/CARRITO.md`:** describía `nroOrden` como UUID. Se actualizó al código
   corto y se documentó la regla de `sanitizeOutput`.

## Pendientes

1. Alinear la base de datos y `prisma/schema.prisma` con el `nroOrden` corto:
   cambiar la columna a `VARCHAR(6)` (o el largo elegido), quitar el default UUID y
   regenerar el cliente Prisma. Requiere migración/`ALTER TABLE`; no se ejecutó.
2. Definir en el análisis si el pago en efectivo debe mostrar "Pedido Cobrado" o
   "Pedido Registrado" en GUI2.2.3.
3. (General del curso, fuera de este cambio) crear `docs/README.md` como índice y
   linkearlo desde el README principal, según `docs.md`.
4. No hay seed de productos ni de usuarios para el carrito en el repositorio; para
   probar hay que cargar productos desde el ABM admin o la base.

## Cómo verificar

```bash
pnpm run lint
pnpm run build
pnpm run build:backend
pnpm test:run
```

Prueba manual sugerida (backend en `:3001`, frontend en `:5173`):

1. Cliente (`cp3@gmail.com` / `Cp3!123456`) → `Comprar productos` → agregar,
   cambiar cantidad, confirmar.
2. Checkout → elegir sucursal, método de pago y encargado.
3. Barbero (`king@gmail.com` / `123456`) → `Retiro de pedidos` → buscar el código
   con o sin guion → cobrar (si es efectivo) y retirar.
4. Cliente → `Mis Pedidos` → ver detalle y cancelar (si sigue `Pendiente/Pagado`).
5. Admin (`admin@gmail.com` / `123456`) → `Pedidos` → filtrar y, si aplica,
   `Cancelar pedidos vencidos`.
