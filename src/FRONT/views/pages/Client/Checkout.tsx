// GUI2.2.1 / GUI2.2.2 / GUI2.2.3 - Checkout de pedido
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import toast from "react-hot-toast";
import { apiFetch } from "../../lib/apiFetch";
import { getResponseMessage, readJsonSafely } from "../../lib/apiResponse";
import { createResolver } from "../../lib/zodFormResolver";
import { useAuth } from "../../components/user/AuthContext";
import {
  isAbortError,
  useAbortController,
} from "../../components/shared/useAbortController";
import {
  esNroOrdenValido,
  fechaLimiteRetiro,
  formatearNroOrden,
  normalizarNroOrden,
} from "../../../../BACK/lib/pedidos";
import type { Sucursal } from "../../../types/branch";
import styles from "./Checkout.module.css";

type PedidoLinea = {
  codProducto: string;
  nombreProducto: string;
  descProducto: string;
  cantidadProd: number;
  precioUnitario: number;
  subtotal: number;
};

type PedidoDetalle = {
  nroOrden: string;
  fechaPedido: string;
  horaPedido?: string;
  estadoPedido: string;
  metodoPago: string | null;
  precioTotalSinDesc: number;
  precioTotalConDesc: number | null;
  codSucursal?: string | null;
  nombreEncargado?: string | null;
  apellidoEncargado?: string | null;
  telefonoEncargado?: string | null;
  lineas: PedidoLinea[];
};

type CobroResultado = {
  nroOrden: string;
  estadoPedido: string;
  metodoPago: string;
};

// CUU2.2 - validación del formulario de cobro
const CheckoutSchema = z.object({
  codSucursal: z.string().min(1, "Seleccioná una sucursal de retiro"),
  metodoPago: z.enum(["Billetera virtual", "Efectivo"]),
  nombreEncargado: z
    .string()
    .trim()
    .min(1, "Nombre del encargado es requerido")
    .max(50, "Nombre no puede tener más de 50 caracteres"),
  apellidoEncargado: z
    .string()
    .trim()
    .min(1, "Apellido del encargado es requerido")
    .max(50, "Apellido no puede tener más de 50 caracteres"),
  telefonoEncargado: z
    .string()
    .trim()
    .min(1, "Teléfono del encargado es requerido")
    .max(20, "Teléfono no puede tener más de 20 caracteres"),
});

type CheckoutForm = z.infer<typeof CheckoutSchema>;

const extractData = <T,>(data: unknown): T | null => {
  if (data && typeof data === "object" && "data" in data) {
    return (data as { data?: T }).data ?? null;
  }
  return (data as T) ?? null;
};

const formatMoney = (value: number) => `$${Number(value).toFixed(2)}`;

const OrderSummary = ({ pedido }: { pedido: PedidoDetalle }) => (
  <section className={styles.summary}>
    <h3 className={styles.sectionTitle}>Resumen del pedido</h3>
    <ul className={styles.summaryList}>
      {pedido.lineas.map((linea) => (
        <li key={linea.codProducto} className={styles.summaryLine}>
          <div className={styles.summaryInfo}>
            <span className={styles.productName}>{linea.nombreProducto}</span>
            <span className={styles.productMeta}>
              {linea.cantidadProd} x {formatMoney(linea.precioUnitario)}
            </span>
          </div>
          <span className={styles.subtotal}>{formatMoney(linea.subtotal)}</span>
        </li>
      ))}
    </ul>
    <div className={styles.totals}>
      {pedido.precioTotalConDesc != null ? (
        <>
          <div className={styles.totalLine}>
            <span>Total sin descuento:</span>
            <span>{formatMoney(pedido.precioTotalSinDesc)}</span>
          </div>
          <div className={styles.totalLineStrong}>
            <span>Total con descuento:</span>
            <span>{formatMoney(pedido.precioTotalConDesc)}</span>
          </div>
        </>
      ) : (
        <div className={styles.totalLineStrong}>
          <span>Total:</span>
          <span>{formatMoney(pedido.precioTotalSinDesc)}</span>
        </div>
      )}
    </div>
  </section>
);

const Checkout = () => {
  const { nroOrden } = useParams<{ nroOrden: string }>();
  const nroOrdenNormalizado = nroOrden ? normalizarNroOrden(nroOrden) : "";
  const nroOrdenValido = esNroOrdenValido(nroOrdenNormalizado);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { renew, abort } = useAbortController();
  const [pedido, setPedido] = useState<PedidoDetalle | null>(null);
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [loading, setLoading] = useState(true);
  const [resultado, setResultado] = useState<CobroResultado | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutForm>({
    resolver: createResolver(CheckoutSchema),
    defaultValues: {
      codSucursal: "",
      metodoPago: "Billetera virtual",
      nombreEncargado: user?.nombre ?? "",
      apellidoEncargado: user?.apellido ?? "",
      telefonoEncargado: user?.telefono ?? "",
    },
  });

  useEffect(() => {
    if (!nroOrdenValido) {
      toast.error("Número de orden inválido");
      navigate("/client/orders", { replace: true });
      return;
    }

    const controller = renew();

    const cargar = async () => {
      try {
        // CUU2.2 - cargar el pedido a cobrar
        const pedidoRes = await apiFetch(
          `/pedidos/${nroOrdenNormalizado}`,
          {
            signal: controller.signal,
          },
        );
        const pedidoData = await readJsonSafely(pedidoRes);

        if (!pedidoRes.ok) {
          toast.error(
            getResponseMessage(
              pedidoData,
              "El pedido ya no está disponible para cobrar",
            ) || "El pedido ya no está disponible para cobrar",
          );
          navigate("/client/orders", { replace: true });
          return;
        }

        const detalle = extractData<PedidoDetalle>(pedidoData);
        if (!detalle) {
          toast.error("No se pudo cargar el pedido");
          navigate("/client/orders", { replace: true });
          return;
        }

        // CUU2.2 precondición - el pedido debe seguir Pendiente
        if (detalle.estadoPedido !== "Pendiente") {
          toast.error("El pedido ya no está disponible para cobrar");
          navigate("/client/orders", { replace: true });
          return;
        }

        // CUU2.2 CA 3.a.1 - el pago en efectivo ya quedó registrado
        if (detalle.metodoPago === "Efectivo") {
          toast.error(
            "El pedido ya tiene registrado el pago en efectivo. Pagás al retirar en la sucursal.",
          );
          navigate("/client/orders", { replace: true });
          return;
        }

        // CUU2.4 - retomar un pedido Pendiente con datos ya elegidos
        const valoresActuales = getValues();
        reset({
          codSucursal: detalle.codSucursal ?? valoresActuales.codSucursal,
          metodoPago:
            detalle.metodoPago === "Billetera virtual"
              ? "Billetera virtual"
              : valoresActuales.metodoPago,
          nombreEncargado:
            detalle.nombreEncargado ?? valoresActuales.nombreEncargado,
          apellidoEncargado:
            detalle.apellidoEncargado ?? valoresActuales.apellidoEncargado,
          telefonoEncargado:
            detalle.telefonoEncargado ?? valoresActuales.telefonoEncargado,
        });

        setPedido(detalle);

        // CUU2.2 paso 1 - ver sucursales activas
        const sucursalesRes = await apiFetch("/sucursales", {
          signal: controller.signal,
        });
        const sucursalesData = await readJsonSafely(sucursalesRes);

        if (!sucursalesRes.ok) {
          toast.error("Error al cargar las sucursales");
          return;
        }

        const listaSucursales = Array.isArray(sucursalesData)
          ? (sucursalesData as Sucursal[])
          : extractData<Sucursal[]>(sucursalesData) ?? [];
        setSucursales(listaSucursales);
      } catch (error) {
        if (isAbortError(error)) return;
        toast.error("Error al cargar el pedido");
        navigate("/client/orders", { replace: true });
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void cargar();

    return abort;
  }, [nroOrdenNormalizado, nroOrdenValido, navigate, renew, abort, reset, getValues]);

  const onSubmit = async (values: CheckoutForm) => {
    if (!nroOrdenValido) return;

    try {
      // CUU2.2 pasos 2-4 - confirmar el cobro del pedido
      const res = await apiFetch(`/pedidos/${nroOrdenNormalizado}/cobro`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await readJsonSafely(res);

      if (!res.ok) {
        // CUU2.2 paso 4 - "El pago fue rechazado por la billetera virtual"
        toast.error(
          getResponseMessage(data, "Error al cobrar el pedido") ||
            "Error al cobrar el pedido",
        );
        return;
      }

      const cobro = extractData<CobroResultado>(data);
      if (!cobro) {
        toast.error("Error al cobrar el pedido");
        return;
      }

      setResultado(cobro);

      // CUU2.2 paso 4 - mensaje exacto del análisis
      if (cobro.estadoPedido === "Pagado") {
        toast.success("Pedido pagado con Éxito");
      }
    } catch {
      toast.error("Error al cobrar el pedido");
    }
  };

  const copiarNroOrden = async () => {
    if (!resultado) return;
    try {
      await navigator.clipboard.writeText(
        formatearNroOrden(resultado.nroOrden),
      );
      toast.success("Número de orden copiado");
    } catch {
      toast.error("No se pudo copiar el número de orden");
    }
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <p className={styles.loading}>Cargando checkout...</p>
      </div>
    );
  }

  if (resultado) {
    const fechaLimite = pedido
      ? fechaLimiteRetiro(new Date(pedido.fechaPedido))
      : null;
    const fechaLimiteTexto = fechaLimite
      ? fechaLimite.toLocaleDateString("es-AR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          timeZone: "UTC",
        })
      : "";

    // GUI2.2.3 - Pedido Cobrado
    return (
      <div className={styles.container}>
        <div className={styles.successCard}>
          <h2 className={styles.title}>Pedido Cobrado</h2>

          <div className={styles.orderNumberBox}>
            <span className={styles.orderNumberLabel}>Nro. de orden</span>
            <strong className={styles.orderNumber}>
              {formatearNroOrden(resultado.nroOrden)}
            </strong>
            <button
              type="button"
              className={styles.copyButton}
              onClick={copiarNroOrden}
            >
              Copiar número
            </button>
          </div>

          <div className={styles.successRow}>
            <span className={styles.successLabel}>Estado del pedido</span>
            <span className={styles.successValue}>
              {resultado.estadoPedido}
            </span>
          </div>

          {fechaLimiteTexto && (
            <div className={styles.successRow}>
              <span className={styles.successLabel}>Fecha límite de retiro</span>
              <span className={styles.successValue}>{fechaLimiteTexto}</span>
            </div>
          )}

          {/* CUU2.2 CA 3.a.1 - leyenda según método de pago */}
          <p className={styles.legend}>
            {resultado.metodoPago === "Efectivo"
              ? "Pagás al retirar"
              : "Presentá este número en la sucursal"}
          </p>

          <Link to="/client/orders" className={styles.ordersLink}>
            Ir a Mis Pedidos
          </Link>
        </div>
      </div>
    );
  }

  if (!pedido) {
    return (
      <div className={styles.container}>
        <p className={styles.loading}>Cargando checkout...</p>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <h2 className={styles.title}>Cobrar pedido</h2>

      <OrderSummary pedido={pedido} />

      <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* GUI2.2.1 - Seleccionar sucursal retiro */}
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Sucursal de retiro</h3>
          {sucursales.length === 0 ? (
            <p className={styles.empty}>No hay sucursales disponibles.</p>
          ) : (
            <div className={styles.branchList}>
              {sucursales.map((sucursal) => (
                <label key={sucursal.codSucursal} className={styles.branchItem}>
                  <input
                    type="radio"
                    value={sucursal.codSucursal}
                    {...register("codSucursal")}
                  />
                  <span className={styles.branchInfo}>
                    <span className={styles.branchName}>{sucursal.nombre}</span>
                    <span className={styles.branchAddress}>
                      {sucursal.calle} {sucursal.altura}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
          {errors.codSucursal && (
            <p className={styles.error}>{errors.codSucursal.message}</p>
          )}
        </section>

        {/* GUI2.2.2 - Ingresar método de pago */}
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Método de pago</h3>
          <div className={styles.paymentOptions}>
            <label className={styles.paymentOption}>
              <input
                type="radio"
                value="Billetera virtual"
                {...register("metodoPago")}
              />
              <span>
                <span className={styles.paymentName}>Billetera virtual</span>
                <span className={styles.paymentHint}>
                  El cobro se confirma al instante.
                </span>
              </span>
            </label>
            <label className={styles.paymentOption}>
              <input type="radio" value="Efectivo" {...register("metodoPago")} />
              <span>
                <span className={styles.paymentName}>Efectivo</span>
                <span className={styles.paymentHint}>Pagás al retirar.</span>
              </span>
            </label>
          </div>
          {errors.metodoPago && (
            <p className={styles.error}>{errors.metodoPago.message}</p>
          )}
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Datos del encargado del retiro</h3>
          <div className={styles.fieldGrid}>
            <div className={styles.field}>
              <label htmlFor="nombreEncargado">Nombre</label>
              <input
                id="nombreEncargado"
                type="text"
                maxLength={50}
                {...register("nombreEncargado")}
              />
              {errors.nombreEncargado && (
                <p className={styles.error}>{errors.nombreEncargado.message}</p>
              )}
            </div>
            <div className={styles.field}>
              <label htmlFor="apellidoEncargado">Apellido</label>
              <input
                id="apellidoEncargado"
                type="text"
                maxLength={50}
                {...register("apellidoEncargado")}
              />
              {errors.apellidoEncargado && (
                <p className={styles.error}>
                  {errors.apellidoEncargado.message}
                </p>
              )}
            </div>
            <div className={styles.field}>
              <label htmlFor="telefonoEncargado">Teléfono</label>
              <input
                id="telefonoEncargado"
                type="tel"
                maxLength={20}
                {...register("telefonoEncargado")}
              />
              {errors.telefonoEncargado && (
                <p className={styles.error}>
                  {errors.telefonoEncargado.message}
                </p>
              )}
            </div>
          </div>
        </section>

        <button
          type="submit"
          className={styles.confirmButton}
          disabled={isSubmitting}
        >
          {isSubmitting ? "Confirmando..." : "Confirmar compra"}
        </button>
      </form>
    </div>
  );
};

export default Checkout;
