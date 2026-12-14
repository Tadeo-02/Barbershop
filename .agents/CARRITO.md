# Carrito de compras: contexto del proyecto

## Objetivo y prioridades
Estamos agregando al sistema de turnos de Mecha's Barbershop un carrito de compras de productos con retiro en sucursal. Su objetivo principal es DEMOSTRAR QUE SE USO EL ANALISIS (casos de uso CUU2.1 a CUU2.4, diccionarios de datos, reglas de negocio y GUI). Prioridades:
1. Trazabilidad con el análisis (nombres, mensajes, pasos).
2. Cohesión con el sistema de turnos: mismas convenciones, estructura, estilos y UX.
3. Que funcione de punta a punta. No hace falta pulir ni sobre-ingeniería.

## Reglas de trabajo
- Antes de escribir código leé `.agents/AGENTS.md`, el módulo `src/BACK/Appointments` y una página de `src/FRONT/views/pages/Client`. Imitá su estructura: backend con Modelo.ts / controller / router / schema zod en `src/BACK/Schemas`; frontend con apiFetch, react-hook-form + zod, react-hot-toast, CSS Modules, tokens.css y useAbortController. Mostrá primero un plan breve (archivos a crear y modificar).
- No refactorices ni cambies lo existente. Solo tocá archivos existentes para: registrar routers (`index.ts`), rutas (`App.tsx`), proxy de `vite.config.ts`, navegación (Header, Home cliente, HomePageBarber, HomePageAdmin) y `prisma/schema.prisma` (modelos nuevos y back-relations).
- Naming: carpetas y archivos en inglés como el resto (`Orders`, `products`), campos de datos en español exactamente como el análisis, rutas HTTP en español (`/productos`, `/pedidos`).
- Trazabilidad: en cada función de modelo, handler y componente que implemente un paso del análisis dejá un comentario corto, por ejemplo `// CUU2.4 paso 3` o `// CUU2.2 CA 2.a`. En componentes de pantalla agregá también la GUI, por ejemplo `// GUI2.4.2 - Detalles Pedido`.
- Usá los mensajes EXACTOS de la sección Mensajes.
- No ejecutes SQL ni migraciones contra la base sin preguntarme. Generá el SQL y decime qué comandos correr.
- Al terminar cada tarea corré `pnpm run lint` y `pnpm run build` y corregí lo que falle. No hagas commits.
- Si algo no está definido, elegí la opción más simple y listala al final bajo "Supuestos".
- sanitizeOutput(schema, data) envuelve automáticamente los arrays con z.array: pasale siempre el schema de UN elemento, nunca z.array(...). Si no, la validación falla con "expected array, received object".

## Modelo de datos (Prisma, MySQL, PK UUID como el resto)
Imitá el estilo de `Turno`/`Categoria` (`@id @default(dbgenerated("(uuid())")) @db.VarChar(36)`, `@@map`, índices de FK). Los clientes y barberos son `usuarios` (no hay tablas Cliente/Barbero). Excepción: `Pedido.nroOrden` NO es UUID; es un código corto único de 6 caracteres (RN7).

- Producto (tabla `productos`): codProducto, nombreProducto, descProducto, precioProducto (Float), stockProducto (Int), imagenProducto (String 255, opcional, ruta relativa `/images/productos/<uuid>.(jpg|png|webp)`).
- Pedido (tabla `pedidos`): nroOrden (código corto de 6 caracteres, alfabeto sin 0/1/I/L/O, se muestra `ABC-123`), fechaPedido (Date), horaPedido (Time), estadoPedido (String 20), metodoPago (String 20, opcional hasta el checkout), precioTotalSinDesc (Float), precioTotalConDesc (Float, opcional), codCliente (FK usuarios), codSucursal (FK sucursales, opcional hasta el checkout), nombreEncargado, apellidoEncargado, telefonoEncargado (opcionales hasta el checkout).
- LineaPedido (tabla `lineas_pedido`): codLineaPedido (UUID), nroOrden (FK), codProducto (FK), cantidadProd (Int), precioUnitario (Float, precio al momento de la compra), subtotal (Float). Unique(nroOrden, codProducto).

## Estados y transiciones del pedido
Estados: "Pendiente", "Pagado", "Cancelado", "Retirado".
- Pendiente -> Pagado: billetera virtual aprueba el cobro (CUU2.2) o el barbero cobra en efectivo (CUU2.3 CA 1.a).
- Pendiente o Pagado -> Cancelado: cliente (CUU2.4), barbero (CUU2.3 CA 1.b) o vencimiento a 7 días hábiles (CUR02 6.a). La cancelación automática corre al iniciar el backend y cada 60 minutos; la consulta usa un corte conservador de 9 días calendario y luego confirma con `estaVencido`.
- Pagado -> Retirado: barbero (CUU2.3 paso 2). Un pedido solo se retira si está Pagado.
- Cancelado y Retirado son finales.
Efectivo: el pedido queda Pendiente con metodoPago "Efectivo" hasta que el barbero cobra.
Al confirmar la compra se descuenta el stock; al cancelar se devuelve.

## Reglas de negocio aplicables
RN7 (nroOrden codifica el pedido: se implementó como código corto único de 6 caracteres, no UUID), RN12 (turnos y pedidos son independientes), RN15 (estados), RN16 (un pedido tiene uno o más productos), RN17 (total = suma de productos menos descuento de categoría), RN23 (un cliente Vetado SI puede comprar), RN25 (Premium: 10% en productos), RN29 (plazo de retiro: 7 días hábiles).

## Mensajes exactos (de los diccionarios de datos)
- CUU2.1: "Cambio realizado con éxito" (al modificar cantidad). Sin stock: "No hay productos disponibles".
- CUU2.2: "Pedido pagado con Éxito" (+ nroOrden). Pago rechazado (backend 402): "El pago fue rechazado por la billetera virtual. Tu pedido fue guardado: podés completar el pago más tarde desde Mis Pedidos o pagar en efectivo." Pantalla de rechazo: "Tu pedido fue guardado. Si no podés realizar tu pago en este momento, volvé más tarde y completalo desde Mis Pedidos. También podés pagar en efectivo."
- CUU2.3: "Retiro registrado con Éxito", "Pedido cobrado con éxito", "Pedido cancelado con éxito", "Nro. de orden no coincide con ningún pedido".
- CUU2.4: "No tiene pedidos realizados", "El pedido ya fue cancelado o retirado", "Pedido cancelado con Éxito".

## Casos de uso (resumen del análisis)
CUU2.1 Seleccionar productos (cliente): 1 ver productos (nombreProducto, descProducto, precioProducto, stockProducto). 2 elegir producto y cantidad (se repite). 3 finalizar selección: mostrarCompra = líneas (nombre, desc, precio, cantidad, subtotal) + precioTotalSinDesc + (precioTotalConDesc). 4 confirmar compra: pedido Pendiente, genera nroOrden. CA: modificar cantidad; cliente con descuento ve total con y sin descuento. CA 1.a (CUR02): no hay productos disponibles -> informar y terminar.
CUU2.2 Cobrar pedido (cliente): 1 ver sucursales (codSucursal, calle, altura). 2 elegir sucursal, método de pago y datos del encargado: con Billetera virtual el sistema registra los datos y solicita el cobro con el monto. 3 la billetera (mock) procesa el pago y comunica el resultado: Aprobado -> pedido Pagado, se muestra nroOrden; Rechazado -> el pedido sigue Pendiente. El mock decide el resultado según `BILLETERA_MOCK_RECHAZAR`. CA 2.a Efectivo: se registra método, queda Pendiente, se muestra nroOrden. CA 3.a rechazo de la billetera: el pedido queda guardado y se puede reintentar, pagar en efectivo o completar más tarde desde Mis Pedidos.
CUU2.3 Entregar pedido (barbero, de su sucursal): 1 ingresa nroOrden -> se valida y se muestra nroOrden, estado, fecha, hora, precios, medio de pago, productos y cantidades, DNI, nombre y apellido del cliente. 2 indica entrega -> Retirado. CA 1.a efectivo: barbero cobra -> Pagado. CA 1.b cancelación por barbero. CA 1.c nroOrden inexistente.
CUU2.4 Cancelar pedido (cliente): 1 ver pedidos realizados. 2 elegir pedido -> ver fecha, hora, productos, cantidades, total, método de pago, estado. 3 cancelar -> Cancelado. CA 1.a sin pedidos. CA 2.a pedido Retirado o Cancelado. CA 3.a método billetera virtual -> informar la cancelación a la billetera.

## GUI del análisis (para los comentarios)
CUU2.1: GUI2.1.1 Seleccionar Productos, GUI2.1.2 Listado Pedido, GUI2.1.3 Pedido Realizado. CUU2.2: GUI2.2.1 Seleccionar sucursal retiro, GUI2.2.2 Ingresar método de pago, GUI2.2.3 Pedido Cobrado, GUI2.2.4 Pago con Billetera Virtual. CUU2.3: GUI2.3.1 Buscar Pedido, GUI2.3.2 Acciones Pedido, GUI2.3.3 Confirmar Entrega, GUI2.3.4 Entrega Realizada. CUU2.4: GUI2.4.1 Pedidos Reservados, GUI2.4.2 Detalles Pedido, GUI2.4.3 Confirmar Cancelación Pedido, GUI2.4.4 Cancelación Pedido Registrada.

## API (todas con authMiddleware + csrfProtection en escrituras + requireRole + limiters, igual que los routers existentes)
- Admin: CRUD /productos (rol admin). GET /productos para cualquier usuario autenticado.
- Soporte administrativo - imagen de producto: `PUT /productos/:codProducto/imagen` (multipart, campo `imagen`) y `DELETE /productos/:codProducto/imagen`, ambos con rol admin y los mismos middlewares de escritura.
- Cliente: POST /pedidos/resumen (paso 3, no persiste), POST /pedidos (confirmar compra), PUT /pedidos/:nroOrden/cobro (paso 2), POST /pedidos/:nroOrden/billetera/pagar (paso 3), GET /pedidos/mis-pedidos, GET /pedidos/:nroOrden, PUT /pedidos/:nroOrden/cancelar.
- Barbero: GET /pedidos/retiro/:nroOrden, PUT /pedidos/:nroOrden/cobro-efectivo, PUT /pedidos/:nroOrden/retirar, PUT /pedidos/:nroOrden/cancelar.
- Admin: GET /pedidos/registro (registro de solo lectura, filtros `estado` y `codSucursal`), POST /pedidos/vencidos/cancelar (disparo manual de la cancelación automática).
Declará en el router las rutas fijas (`/mis-pedidos`, `/resumen`, `/retiro/...`, `/vencidos/...`) ANTES que las rutas con `/:nroOrden`.
Respuestas con los helpers de `src/BACK/lib/backendResponse.ts`.

## Rutas del frontend
- Cliente: /client/products, /client/cart, /client/checkout/:nroOrden, /client/orders, /client/orders/:nroOrden.
- Barbero: /Barber/Orders. Admin: /Admin/ProductsPage (+ create y update como las otras páginas de Admin).
- Navegación: botón "Comprar productos" en el Home del cliente junto a "Solicitar turno"; ícono de carrito con contador en el Header (solo cliente); "Mis Pedidos" en el menú del Header (cliente); tarjeta "Retiro de pedidos" en HomePageBarber; tarjeta "Productos" en HomePageAdmin; tarjeta "Pedidos" en HomePageAdmin (registro de solo lectura + botón de vencidos).
- Documentación: `docs/TRAZABILIDAD_CARRITO.md` contiene la matriz pasos/CA/RN/mensajes/API.