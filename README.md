# Mecha's Barbershop

Aplicación de Gestión de Turnos y Usuarios de Mecha's Barbershop

Instruccions de uso: <br>
1 - Clonar repositorio (borrar viejo node_modules si da problemas) <br>
2 - Ejecutar en consola: 'pnpm install' <br>
3 - Ejecutar en consola: 'pnpm prisma db pull' -> 'pnpm exec prisma generate'<br>
4 - Iniciar Frontend: 'pnpm dev' -> Abrir Enlace <br>
5 - Iniciar Backend: 'pnpm dev:backend' 

## Antes de hacer push

**Siempre correr `pnpm run build` antes de hacer push.** Vercel ejecuta `tsc -b && vite build` en Linux (case-sensitive), y `pnpm dev` NO chequea tipos. Un error de tipos o de casing en imports puede pasar desapercibido en dev pero romper el deploy.

```bash
pnpm run lint    # verificar errores de lint
pnpm run build   # verificar que tsc y vite build pasan sin errores
```

 <br>

## Carrito de compras

El sistema incluye un carrito de productos con retiro en sucursal (CUU2.1 a
CUU2.4). La matriz completa de trazabilidad (pasos, cursos alternativos, reglas de
negocio, mensajes y API) está en
[`docs/TRAZABILIDAD_CARRITO.md`](docs/TRAZABILIDAD_CARRITO.md).

Flujo:

1. **Cliente:** `Comprar productos` → carrito (modificar cantidades) → confirmar
   compra. Se genera un código de pedido corto (por ejemplo `K7M-4QX`).
2. **Cliente:** checkout → elegir sucursal de retiro, método de pago (billetera
   virtual o efectivo) y datos del encargado. La billetera virtual es un mock: la
   pantalla simulada (MechaPay) inicia el pago y el mock decide el resultado; el
   efectivo deja el pedido `Pendiente`.
3. **Barbero:** `Retiro de pedidos` → buscar por código → cobrar en efectivo (si
   corresponde) y registrar el retiro.
4. **Cliente:** `Mis Pedidos` → ver detalle y cancelar pedidos `Pendiente` o
   `Pagado`.
5. **Admin:** `Productos` (ABM) y `Pedidos` (registro de solo lectura + cancelación
   de vencidos).

Endpoints principales (todos bajo el backend Express en `:3001`):

| Método | Ruta | Rol |
|:-|:-|:-|
| POST | `/pedidos/resumen` | cliente |
| POST | `/pedidos` | cliente |
| GET | `/pedidos/:nroOrden` | cliente |
| PUT | `/pedidos/:nroOrden/cobro` | cliente |
| POST | `/pedidos/:nroOrden/billetera/pagar` | cliente |
| GET | `/pedidos/mis-pedidos` | cliente |
| GET | `/pedidos/retiro/:nroOrden` | barbero |
| PUT | `/pedidos/:nroOrden/cobro-efectivo` | barbero |
| PUT | `/pedidos/:nroOrden/retirar` | barbero |
| PUT | `/pedidos/:nroOrden/cancelar` | cliente / barbero |
| GET | `/pedidos/registro` | admin |
| POST | `/pedidos/vencidos/cancelar` | admin |

Las fotos de productos se guardan en `public/images/productos/` (se sirven directo
desde `public/`, con placeholder en `public/images/productos/placeholder.svg`).

Variables de entorno relevantes: `BILLETERA_MOCK_RECHAZAR=true` fuerza el rechazo
de la billetera virtual (ver `.env.example`). Los pedidos no retirados se cancelan
automáticamente a los 7 días hábiles (CUR02 CA 6.a.1 / RN29).

Para verificar: `pnpm run lint`, `pnpm run build`, `pnpm run build:backend` y
`pnpm test:run`.

 <br>




## Usuarios de prueba (demo)

> Contraseña de todas las cuentas (menos admin): `Contrasena.1`

### Administrador
| Email | Contraseña | Qué puede hacer |
|---|---|---|
| `admin@gmail.com` | 123456 | ABM de sucursales, barberos, productos, categorías y tipos de corte; Rentabilidad por sucursal; Listado de clientes; Registro de pedidos y cancelación de pedidos vencidos |

### Barberos
| Email | Sucursal | Uso sugerido en la demo |
|---|---|---|
| `barbero1@mechas.com` | Sucursal 1 | **Barbero principal de la demo.** Cobra turnos de hoy, atiende pedidos para retirar y tiene una ausencia futura cargada (28 al 29/12) |
| `barbero5@mechas.com` | Sucursal 1 | Segundo barbero de la misma sucursal (agenda compartida) |
| `barbero2@mechas.com` | Sucursal 2 | Sirve para mostrar que un pedido de otra sucursal no se puede entregar |
| `barbero3@mechas.com`, `barbero4@mechas.com` | Sucursales 3 y 4 | Agenda libre |

*Sucursal 1 y 2 son las primeras dos sucursales activas por orden alfabético de nombre.*

### Clientes (uno por categoría)
| Email | Categoría | Situación cargada | Qué muestra |
|---|---|---|---|
| `cliente.inicial@mechas.com` | Inicial | 3 cortes cobrados, 2 cancelaciones (1 el mismo día), 3 turnos programados, pedidos pendientes y pagados | Reserva, modificación y cancelación de turnos; compra completa de productos; pedido pendiente sin pago para completar desde Mis Pedidos |
| `cliente.medium@mechas.com` | Medium | 7 cortes cobrados | El próximo corte se cobra con **40 % de descuento** (el 8.º); descuento en productos |
| `cliente.premium@mechas.com` | Premium | 5 cortes cobrados | El próximo corte es el **gratis** (el 6.º); descuento en productos |
| `cliente.vetado@mechas.com` | Vetado | 3 inasistencias en el semestre | **No puede iniciar sesión**: "Usuario vetado. No puede acceder al sistema. Contacte al administrador." |

### Datos cargados para los casos de uso
| CU | Dato preparado |
|---|---|
| CUU1.1 Reservar turno | Agenda libre desde mañana (no se reserva para el mismo día) |
| CUU1.2 Cobrar corte | Hoy hay turnos programados a las 08:00 (Medium), 08:30 (Premium) y 09:00 (Inicial), ya comenzados; y uno a las 17:00 que **todavía no se puede cobrar** |
| CUU1.3 / 1.4 Cancelar y modificar turno | Turnos futuros de los clientes Inicial, Medium y Premium |
| CUU1.5 / 1.6 Ausencias | Ausencia futura de `barbero1` para modificar; ausencia pasada que canceló un turno sin penalizar |
| CUU2.1 Seleccionar productos | "Polvo texturizador" tiene stock 2 (para mostrar "sin stock suficiente") |
| CUU2.2 Cobrar pedido | Pedidos pendientes sin sucursal ni método de pago (clientes Inicial y Medium) |
| CUU2.3 Entregar pedido | Pedidos pagados con billetera y uno pendiente en efectivo, en la Sucursal 1; uno pagado en la Sucursal 2 |
| CUU2.4 Cancelar pedido | Pedidos pendientes y pagados en cada cliente |
| Reportes del admin | Turnos cobrados y pedidos retirados en varias sucursales |

### Cómo recrear los datos
Ejecutar `seed-demo.sql` completo en la pestaña SQL de phpMyAdmin. Borra turnos, pedidos, ausencias y todos los usuarios salvo el administrador, y conserva categorías, tipos de corte, sucursales y productos. Está generado para el 18/12/2026; si se usa otro día hay que regenerarlo para que los turnos "de hoy" y los pedidos queden con fechas coherentes. Después de correrlo, reiniciar el backend.
