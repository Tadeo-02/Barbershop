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




## Datos de distintos Tipos de Usuarios:
Client:
cp3@gmail.com
Cp3!123456 
Barber:
king@gmail.com
123456
Admin:
admin@gmail.com
123456
