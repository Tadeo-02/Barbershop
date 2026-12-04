// GUI2.3.1 - Buscar Pedido / GUI2.3.2 - Acciones Pedido
// GUI2.3.3 - Confirmar Entrega / GUI2.3.4 - Entrega Realizada
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "../../../components/user/AuthContext";
import {
  isAbortError,
  useAbortController,
} from "../../../components/shared/useAbortController";
import { apiFetch } from "../../../lib/apiFetch";
import {
  getResponseMessage,
  readJsonSafely,
} from "../../../lib/apiResponse";
import { handleAbortOrConnectionError } from "../../../lib/toastUtils";
import { ensureAuthenticatedUser } from "../../../lib/authUtils";
import { formatDate, formatTime } from "../../../utils/dateUtils";
import {
  formatearNroOrden,
  normalizarNroOrden,
} from "../../../../../BACK/lib/pedidos";
import styles from "./PickupOrders.module.css";

type PickupLinea = {
  nombreProducto: string;
  cantidadProd: number;
};

type PickupPedido = {
  nroOrden: string;
  estadoPedido: string;
  fechaPedido: string;
  horaPedido: string;
  precioTotalSinDesc: number;
  precioTotalConDesc: number | null;
  metodoPago: string | null;
  cliente: {
    dni: string;
    nombre: string;
    apellido: string;
  };
  encargado: {
    nombreEncargado: string | null;
    apellidoEncargado: string | null;
    telefonoEncargado: string | null;
  };
  sucursal: {
    codSucursal: string;
    nombre: string;
    calle: string;
    altura: number;
  } | null;
  lineas: PickupLinea[];
};

type AccionPedido = "cobro-efectivo" | "retirar" | "cancelar";

const BUSCAR_TOAST_ID = "buscar-pedido";
const ACCION_TOAST_ID = "accion-pedido";

const formatMoney = (value: number) => `$${Number(value).toFixed(2)}`;

const extractData = <T,>(data: unknown): T | null => {
  if (data && typeof data === "object" && "data" in data) {
    return (data as { data?: T }).data ?? null;
  }
  return (data as T) ?? null;
};

const getStatusClass = (estado: string): string => {
  switch (estado) {
    case "Pendiente":
      return styles.statusPendiente;
    case "Pagado":
      return styles.statusPagado;
    case "Cancelado":
      return styles.statusCancelado;
    case "Retirado":
      return styles.statusRetirado;
    default:
      return styles.statusPendiente;
  }
};

const nombreCompleto = (
  nombre: string | null,
  apellido: string | null,
): string => {
  const texto = [nombre, apellido].filter(Boolean).join(" ").trim();
  return texto || "Sin datos";
};

const Totales = ({
  sinDesc,
  conDesc,
}: {
  sinDesc: number;
  conDesc: number | null;
}) => (
  <>
    {conDesc != null ? (
      <>
        <div className={styles.row}>
          <span className={styles.label}>Total sin descuento</span>
          <span>{formatMoney(sinDesc)}</span>
        </div>
        <div className={styles.row}>
          <span className={styles.label}>Total con descuento</span>
          <span className={styles.totalStrong}>{formatMoney(conDesc)}</span>
        </div>
      </>
    ) : (
      <div className={styles.row}>
        <span className={styles.label}>Total</span>
        <span className={styles.totalStrong}>{formatMoney(sinDesc)}</span>
      </div>
    )}
  </>
);

// GUI2.3.1 - Buscar Pedido
const PickupOrders = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [nroOrdenInput, setNroOrdenInput] = useState("");
  const [pedido, setPedido] = useState<PickupPedido | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [accionEnCurso, setAccionEnCurso] = useState<AccionPedido | null>(null);
  const { renew, abort } = useAbortController();

  useEffect(() => {
    // CUU2.3 - el barbero debe tener una sucursal asignada
    ensureAuthenticatedUser(isAuthenticated, user, navigate, {
      message: "Tu cuenta de barbero no tiene una sucursal asignada",
      redirectTo: "/login",
      requireSucursal: true,
    });
  }, [isAuthenticated, user, navigate]);

  // CUU2.3 paso 1 - buscar el pedido de la sucursal por nroOrden
  const cargarPedido = async (
    nroOrden: string,
    opciones: { silencioso?: boolean } = {},
  ) => {
    const controller = renew();
    if (!opciones.silencioso) {
      setBuscando(true);
    }

    try {
      const res = await apiFetch(
        `/pedidos/retiro/${encodeURIComponent(nroOrden)}`,
        { signal: controller.signal },
      );
      const data = await readJsonSafely(res);

      if (!res.ok) {
        setPedido(null);

        const mensaje =
          res.status === 404
            ? "Nro. de orden no coincide con ningún pedido"
            : getResponseMessage(data, "No se pudo buscar el pedido") ??
              "No se pudo buscar el pedido";

        toast.error(mensaje, { id: BUSCAR_TOAST_ID, duration: 2500 });
        return;
      }

      const detalle = extractData<PickupPedido>(data);
      if (!detalle) {
        setPedido(null);
        toast.error("No se pudo buscar el pedido", {
          id: BUSCAR_TOAST_ID,
          duration: 2500,
        });
        return;
      }

      setPedido(detalle);
    } catch (error: unknown) {
      if (isAbortError(error)) return;
      handleAbortOrConnectionError(
        error,
        BUSCAR_TOAST_ID,
        "Error de conexión al buscar el pedido",
      );
    } finally {
      if (!controller.signal.aborted && !opciones.silencioso) {
        setBuscando(false);
      }
    }
  };

  const buscarPedido = () => {
    // RN7 - el barbero puede tipear el código con o sin guion, en minúsculas
    const nroOrden = normalizarNroOrden(nroOrdenInput);
    if (!nroOrden) {
      toast.error("Ingresá un número de orden", {
        id: BUSCAR_TOAST_ID,
        duration: 2000,
      });
      return;
    }
    void cargarPedido(nroOrden);
  };

  // CUU2.3 CA 1.a.1 / paso 2 - ejecutar la acción elegida
  const ejecutarAccion = async (accion: AccionPedido) => {
    if (!pedido || accionEnCurso) return;

    setAccionEnCurso(accion);
    toast.loading("Procesando pedido...", { id: ACCION_TOAST_ID });

    try {
      const res = await apiFetch(`/pedidos/${pedido.nroOrden}/${accion}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
      });
      const data = await readJsonSafely(res);

      if (!res.ok) {
        // CUU2.3 - mostrar el mensaje del backend ante errores 409
        toast.error(
          getResponseMessage(data, "Error al procesar el pedido") ??
            "Error al procesar el pedido",
          { id: ACCION_TOAST_ID, duration: 2500 },
        );
        return;
      }

      const fallback =
        accion === "retirar"
          ? "Retiro registrado con Éxito"
          : accion === "cobro-efectivo"
            ? "Pedido cobrado con éxito"
            : "Pedido cancelado con éxito";
      const mensaje = getResponseMessage(data, fallback) ?? fallback;

      // GUI2.3.4 - Entrega Realizada
      toast.success(mensaje, {
        id: ACCION_TOAST_ID,
        duration: 2500,
      });

      // GUI2.3.4 - tras cancelar, actualizar el estado local sin volver a buscar
      // (el backend responde 409 para pedidos cancelados)
      if (accion === "cancelar") {
        setPedido((prev) =>
          prev ? { ...prev, estadoPedido: "Cancelado" } : prev,
        );
      } else {
        // GUI2.3.4 - refrescar la tarjeta tras cobrar o retirar
        await cargarPedido(pedido.nroOrden, { silencioso: true });
      }
    } catch (error: unknown) {
      if (
        handleAbortOrConnectionError(
          error,
          ACCION_TOAST_ID,
          "Error de conexión al procesar el pedido",
        )
      ) {
        return;
      }
    } finally {
      setAccionEnCurso(null);
    }
  };

  // GUI2.3.3 - Confirmar Entrega (y confirmación de cancelación)
  const confirmarAccion = (accion: AccionPedido) => {
    if (!pedido || accionEnCurso) return;

    const esRetiro = accion === "retirar";
    toast(
      (t) => (
        <div className={styles.modalContainer}>
          <p className={styles.modalTitle}>
            {esRetiro
              ? "¿Confirmar la entrega del pedido?"
              : "¿Estás seguro de que deseas cancelar este pedido?"}
          </p>
          <div className={styles.modalButtons}>
            <button
              onClick={() => toast.dismiss(t.id)}
              className={styles.buttonCancel}
            >
              Atrás
            </button>
            <button
              onClick={() => {
                toast.dismiss(t.id);
                void ejecutarAccion(accion);
              }}
              className={
                esRetiro
                  ? styles.buttonConfirm
                  : styles.buttonConfirmDanger
              }
            >
              {esRetiro ? "Confirmar entrega" : "Cancelar pedido"}
            </button>
          </div>
        </div>
      ),
      {
        duration: Infinity,
        style: {
          minWidth: "350px",
          padding: "24px",
        },
      },
    );
  };

  useEffect(() => abort, [abort]);

  const estaPendiente = pedido?.estadoPedido === "Pendiente";
  const estaPagado = pedido?.estadoPedido === "Pagado";
  const puedeCobrarEfectivo =
    estaPendiente && pedido?.metodoPago === "Efectivo";
  const puedeCancelar = estaPendiente || estaPagado;
  const avisoNoPagado =
    estaPendiente && pedido?.metodoPago !== "Efectivo";

  return (
    <div className={styles.container}>
      <h2 className={styles.title}>Retiro de pedidos</h2>

      {/* GUI2.3.1 - Buscar Pedido */}
      <form
        className={styles.searchForm}
        onSubmit={(event) => {
          event.preventDefault();
          buscarPedido();
        }}
      >
        <label className={styles.searchLabel} htmlFor="nroOrden">
          Número de orden
        </label>
        <input
          id="nroOrden"
          type="text"
          className={styles.searchInput}
          value={nroOrdenInput}
          onChange={(event) => setNroOrdenInput(event.target.value)}
          placeholder="Ej: K7M-4QX"
          autoComplete="off"
        />
        <button
          type="submit"
          className={styles.primaryButton}
          disabled={buscando}
        >
          {buscando ? "Buscando..." : "Buscar"}
        </button>
      </form>

      {buscando && !pedido ? (
        <p className={styles.loading}>Buscando pedido...</p>
      ) : null}

      {pedido ? (
        <section className={styles.detailCard}>
          <div className={styles.cardHeader}>
            <span className={styles.orderNumber}>
              {formatearNroOrden(pedido.nroOrden)}
            </span>
          </div>

          <div className={styles.row}>
            <span className={styles.label}>Estado</span>
            <span
              className={`${styles.statusBadge} ${getStatusClass(
                pedido.estadoPedido,
              )}`}
            >
              {pedido.estadoPedido}
            </span>
          </div>

          <div className={styles.row}>
            <span className={styles.label}>Fecha</span>
            <span>{formatDate(pedido.fechaPedido)}</span>
          </div>

          <div className={styles.row}>
            <span className={styles.label}>Hora</span>
            <span>{formatTime(pedido.horaPedido)}</span>
          </div>

          <div className={styles.row}>
            <span className={styles.label}>Método de pago</span>
            <span>{pedido.metodoPago ?? "Sin elegir"}</span>
          </div>

          <div className={styles.divider} />

          <h3 className={styles.sectionTitle}>Cliente</h3>
          <div className={styles.row}>
            <span className={styles.label}>DNI</span>
            <span>{pedido.cliente.dni}</span>
          </div>
          <div className={styles.row}>
            <span className={styles.label}>Nombre</span>
            <span>
              {pedido.cliente.nombre} {pedido.cliente.apellido}
            </span>
          </div>

          <div className={styles.divider} />

          <h3 className={styles.sectionTitle}>Encargado del retiro</h3>
          <div className={styles.row}>
            <span className={styles.label}>Nombre</span>
            <span>
              {nombreCompleto(
                pedido.encargado.nombreEncargado,
                pedido.encargado.apellidoEncargado,
              )}
            </span>
          </div>
          <div className={styles.row}>
            <span className={styles.label}>Teléfono</span>
            <span>{pedido.encargado.telefonoEncargado ?? "Sin datos"}</span>
          </div>

          <div className={styles.divider} />

          <h3 className={styles.sectionTitle}>Sucursal de retiro</h3>
          <div className={styles.row}>
            <span className={styles.label}>Sucursal</span>
            <span>
              {pedido.sucursal
                ? `${pedido.sucursal.nombre} - ${pedido.sucursal.calle} ${pedido.sucursal.altura}`
                : "Sin datos"}
            </span>
          </div>

          <div className={styles.divider} />

          <h3 className={styles.sectionTitle}>Productos</h3>
          <ul className={styles.productList}>
            {pedido.lineas.map((linea, index) => (
              <li
                key={`${linea.nombreProducto}-${index}`}
                className={styles.productLine}
              >
                <span className={styles.productName}>
                  {linea.nombreProducto}
                </span>
                <span className={styles.productQuantity}>
                  x{linea.cantidadProd}
                </span>
              </li>
            ))}
          </ul>

          <div className={styles.totals}>
            <Totales
              sinDesc={pedido.precioTotalSinDesc}
              conDesc={pedido.precioTotalConDesc}
            />
          </div>

          {/* GUI2.3.2 - Acciones Pedido */}
          {avisoNoPagado ? (
            <p className={styles.warning}>
              El pedido todavía no fue pagado, no se puede entregar
            </p>
          ) : null}

          {pedido.estadoPedido === "Retirado" ? (
            <p className={styles.legend}>Pedido entregado</p>
          ) : null}

          {puedeCobrarEfectivo || estaPagado || puedeCancelar ? (
            <div className={styles.actions}>
              {puedeCobrarEfectivo ? (
                <button
                  type="button"
                  className={styles.successButton}
                  onClick={() => void ejecutarAccion("cobro-efectivo")}
                  disabled={accionEnCurso !== null}
                >
                  {accionEnCurso === "cobro-efectivo"
                    ? "Cobrando..."
                    : "Cobrar en efectivo"}
                </button>
              ) : null}

              {estaPagado ? (
                <button
                  type="button"
                  className={styles.primaryActionButton}
                  onClick={() => confirmarAccion("retirar")}
                  disabled={accionEnCurso !== null}
                >
                  {accionEnCurso === "retirar"
                    ? "Registrando..."
                    : "Retirar pedido"}
                </button>
              ) : null}

              {puedeCancelar ? (
                <button
                  type="button"
                  className={styles.cancelButton}
                  onClick={() => confirmarAccion("cancelar")}
                  disabled={accionEnCurso !== null}
                >
                  {accionEnCurso === "cancelar"
                    ? "Cancelando..."
                    : "Cancelar pedido"}
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
};

export default PickupOrders;
