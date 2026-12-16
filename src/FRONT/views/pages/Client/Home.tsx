import { useEffect, useState } from "react";
import {
  FaCreditCard,
  FaCut,
  FaExclamationTriangle,
  FaMoneyBillWave,
  FaMapMarkerAlt,
  FaRegCalendarAlt,
  FaRegClock,
  FaShoppingBag,
} from "react-icons/fa";
import toast from "react-hot-toast";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../components/user/AuthContext";
import styles from "./home.module.css";
import { isAbortError, useAbortController } from "../../components/shared/useAbortController";
import { apiFetch } from "../../lib/apiFetch";
import { getResponseMessage, readJsonSafely, unwrapArray } from "../../lib/apiResponse";
import { handleAbortOrConnectionError } from "../../lib/toastUtils";
import logger from "../../lib/logger";
import { getTurnoDateTime } from "../../components/shared/appointments";
import type { AppointmentSummary } from "../../../types/appointment";
import type { LoyaltyProgress, SancionesProgress } from "../../../types/user";
import { formatDate, formatTime, getDateBadge } from "../../utils/dateUtils";
import { formatMoney } from "../../utils/moneyUtils";
import { getCategoryDowngradeToastMessage } from "../../utils/appointmentMessages";
// CUU2.4 paso 1
import { fechaLimiteRetiro, formatearNroOrden } from "../../../../BACK/lib/pedidos";

type PedidoResumen = {
  nroOrden: string;
  fechaPedido: string;
  horaPedido: string;
  estadoPedido: string;
  metodoPago: string | null;
  precioTotalSinDesc: number;
  precioTotalConDesc: number | null;
  sucursal?: {
    codSucursal: string;
    nombre: string;
    calle: string;
    altura: number;
  } | null;
};

const getPedidoDateTime = (pedido: PedidoResumen): number => {
  const fecha = pedido.fechaPedido.slice(0, 10);
  const hora = pedido.horaPedido.includes("T")
    ? pedido.horaPedido.slice(11, 19)
    : pedido.horaPedido.slice(0, 8);
  return new Date(`${fecha}T${hora || "00:00:00"}Z`).getTime();
};

const formatSemestreDate = (fecha: string): string =>
  new Date(`${fecha}T00:00:00Z`).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });

const Home = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { renew: renewNextTurnoAbort, abort: abortNextTurnoAbort } =
    useAbortController();
  const { renew: renewNextPedidoAbort, abort: abortNextPedidoAbort } =
    useAbortController();
  const { renew: renewLoyaltyAbort, abort: abortLoyaltyAbort } =
    useAbortController();

  const [nextTurno, setNextTurno] = useState<AppointmentSummary | null>(null);
  const [loadingNextTurno, setLoadingNextTurno] = useState(false);
  const [hasCheckedNextTurno, setHasCheckedNextTurno] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [nextPedido, setNextPedido] = useState<PedidoResumen | null>(null);
  const [loadingNextPedido, setLoadingNextPedido] = useState(false);
  const [hasCheckedNextPedido, setHasCheckedNextPedido] = useState(false);
  const [loyaltyProgress, setLoyaltyProgress] =
    useState<LoyaltyProgress | null>(null);
  const [sanciones, setSanciones] = useState<SancionesProgress | null>(null);
  const [sancionesRefreshKey, setSancionesRefreshKey] = useState(0);
  const [loadingLoyalty, setLoadingLoyalty] = useState(false);

  const greetingName = user?.nombre?.trim();
  const greeting = greetingName ? `Hola, ${greetingName}!` : "Hola!";

  const handleSolicitarTurno = () => {
    navigate("/branches");
  };

  const handleCancelarTurno = (codTurno: string) => {
    if (isCancelling) return;
    const hoy = new Date().toLocaleDateString("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires",
    });
    const cancelarHoy =
      nextTurno?.codTurno === codTurno &&
      nextTurno.fechaTurno.slice(0, 10) === hoy;

    toast(
      (t) => (
        <div className={styles.modalContainer}>
          <p className={styles.modalTitle}>
            ¿Estás seguro de que deseas cancelar esta reserva?
          </p>
          {cancelarHoy && (
            <p>
              Cancelar el turno el mismo día puede sancionarte con un descenso
              de categoría.
            </p>
          )}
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
                void confirmedCancelarTurno(codTurno);
              }}
              className={styles.buttonConfirm}
            >
              Cancelar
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

  const confirmedCancelarTurno = async (codTurno: string) => {
    if (isCancelling) return;
    setIsCancelling(true);
    const toastId = toast.loading("Cancelando turno...");

    try {
      const response = await apiFetch(`/turnos/${codTurno}/cancel`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (response.ok) {
        const responseData = await readJsonSafely<{
          categoriaDescendida?: {
            nueva: string;
            descCategoria?: string | null;
          } | null;
        }>(response);
        toast.success("Turno cancelado correctamente", {
          id: toastId,
          duration: 2000,
        });
        if (responseData?.categoriaDescendida) {
          toast(getCategoryDowngradeToastMessage(responseData.categoriaDescendida), {
            duration: 6000,
          });
        }
        setNextTurno(null);
        setSancionesRefreshKey((current) => current + 1);
      } else if (response.status === 404) {
        toast.error("Turno no encontrado", { id: toastId, duration: 2000 });
      } else {
        const errorData = await readJsonSafely(response);
        toast.error(
          getResponseMessage(errorData, "Error al cancelar el turno") ??
            "Error al cancelar el turno",
          { id: toastId, duration: 2000 },
        );
      }
    } catch (error) {
      if (handleAbortOrConnectionError(error, toastId, "Error de conexión con el servidor")) {
        return;
      }
      logger.error("Error en la solicitud:", error);
    } finally {
      setIsCancelling(false);
    }
  };


useEffect(() => {
    const loadNextTurno = async () => {
      if (!user?.codUsuario) {
        setNextTurno(null);
        setLoadingNextTurno(false);
        setHasCheckedNextTurno(true);
        return;
      }

      const controller = renewNextTurnoAbort();
      setHasCheckedNextTurno(false);
      setLoadingNextTurno(true);

      try {
        const res = await apiFetch(`/turnos/user/${user.codUsuario}`, {
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }

        const data = await res.json();
        const turnosArray = unwrapArray<AppointmentSummary>(data);

        const now = new Date();
        const upcoming = turnosArray
          .map((turno) => {
            const dateTime = getTurnoDateTime(turno);
            return dateTime ? { turno, dateTime } : null;
          })
          .filter(
            (item): item is { turno: AppointmentSummary; dateTime: Date } =>
              !!item &&
              item.turno.estado === "Programado" &&
              item.dateTime >= now,
          )
          .sort((a, b) => a.dateTime.getTime() - b.dateTime.getTime());

        setNextTurno(upcoming[0]?.turno ?? null);
      } catch (error) {
        if (isAbortError(error)) return;
        logger.error("Error fetching next appointment:", error);
        setNextTurno(null);
      } finally {
        setLoadingNextTurno(false);
        setHasCheckedNextTurno(true);
      }
    };

    void loadNextTurno();
    return abortNextTurnoAbort;
  }, [user?.codUsuario, renewNextTurnoAbort, abortNextTurnoAbort]);


  useEffect(() => {
    const loadNextPedido = async () => {
      if (!user?.codUsuario) {
        setNextPedido(null);
        setLoadingNextPedido(false);
        setHasCheckedNextPedido(true);
        return;
      }

      const controller = renewNextPedidoAbort();
      setHasCheckedNextPedido(false);
      setLoadingNextPedido(true);

      try {
        // CUU2.4 paso 1 - pedidos del cliente para elegir el próximo a retirar
        const res = await apiFetch("/pedidos/mis-pedidos", {
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }

        const data = await res.json();
        const pedidos = unwrapArray<PedidoResumen>(data, ["data", "pedidos"]);

        const proximo = pedidos
          .filter(
            (pedido) =>
              pedido.estadoPedido === "Pendiente" ||
              pedido.estadoPedido === "Pagado",
          )
          .map((pedido) => ({
            pedido,
            dateTime: getPedidoDateTime(pedido),
          }))
          .sort((a, b) => a.dateTime - b.dateTime);

        setNextPedido(proximo[0]?.pedido ?? null);
      } catch (error) {
        if (isAbortError(error)) return;
        logger.error("Error fetching next pedido:", error);
        setNextPedido(null);
      } finally {
        setLoadingNextPedido(false);
        setHasCheckedNextPedido(true);
      }
    };

    void loadNextPedido();
    return abortNextPedidoAbort;
  }, [user?.codUsuario, renewNextPedidoAbort, abortNextPedidoAbort]);


  useEffect(() => {
    const loadLoyaltyProgress = async () => {
      if (!user?.codUsuario) {
        setLoyaltyProgress(null);
        setSanciones(null);
        setLoadingLoyalty(false);
        return;
      }

      const controller = renewLoyaltyAbort();
      setLoadingLoyalty(true);

      try {
        const res = await apiFetch(`/usuarios/profiles/${user.codUsuario}`, {
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }

        const data = await res.json();
        const profile = data?.success && data.data ? data.data : data;
        setLoyaltyProgress(profile?.loyaltyProgress ?? null);
        setSanciones(profile?.sanciones ?? null);
      } catch (error) {
        if (isAbortError(error)) return;
        logger.error("Error fetching loyalty progress:", error);
        setLoyaltyProgress(null);
        setSanciones(null);
      } finally {
        setLoadingLoyalty(false);
      }
    };

    void loadLoyaltyProgress();
    return abortLoyaltyAbort;
  }, [
    user?.codUsuario,
    renewLoyaltyAbort,
    abortLoyaltyAbort,
    sancionesRefreshKey,
  ]);

  const barber = nextTurno?.usuarios_turnos_codBarberoTousuarios;
  const branch = barber?.sucursales;
  const branchAddress = branch?.calle
    ? `${branch.calle}${branch.altura ? `, ${branch.altura}` : ""}`
    : null;
  const showNextTurnoLoading = loadingNextTurno || !hasCheckedNextTurno;
  const dateBadge = nextTurno ? getDateBadge(nextTurno.fechaTurno) : null;
  const showNextPedidoLoading = loadingNextPedido || !hasCheckedNextPedido;
  const pedidoTotal = nextPedido
    ? (nextPedido.precioTotalConDesc ?? nextPedido.precioTotalSinDesc)
    : 0;
  // RN29 - fecha límite de retiro (7 días hábiles) a partir de fechaPedido
  const fechaLimite = (() => {
    if (!nextPedido?.fechaPedido) return null;
    try {
      const fechaPedido = new Date(nextPedido.fechaPedido);
      if (Number.isNaN(fechaPedido.getTime())) return null;
      const limite = fechaLimiteRetiro(fechaPedido);
      if (Number.isNaN(limite.getTime())) return null;
      return limite;
    } catch {
      return null;
    }
  })();
  const pedidoDateBadge = fechaLimite
    ? getDateBadge(fechaLimite.toISOString())
    : null;
  const fechaLimiteTexto = fechaLimite
    ? formatDate(fechaLimite.toISOString())
    : null;
  const PedidoPagoIcon =
    nextPedido?.metodoPago === "Efectivo" ? FaMoneyBillWave : FaCreditCard;
  const currentDiscount = loyaltyProgress?.currentDiscount ?? null;
  const inasistenciasProgress =
    sanciones && sanciones.maxInasistencias > 0
      ? Math.min(
          (sanciones.inasistencias / sanciones.maxInasistencias) * 100,
          100,
        )
      : 0;
  const cancelacionesProgress =
    sanciones && sanciones.maxCancelaciones > 0
      ? ((sanciones.cancelacionesMismoDia % sanciones.maxCancelaciones) /
          sanciones.maxCancelaciones) *
        100
      : 0;
  const proximoDescenso =
    sanciones &&
    (Math.floor(
      sanciones.cancelacionesMismoDia / sanciones.maxCancelaciones,
    ) +
      1) *
      sanciones.maxCancelaciones;

  const remainingTurns = loyaltyProgress?.turnsUntilNextDiscount ?? null;
  const discountTurnsRequired = loyaltyProgress?.discountTurnsRequired ?? null;
  const discountTurnsCompleted = loyaltyProgress?.discountTurnsCompleted ?? null;
  const discountProgressPercent = loyaltyProgress?.discountProgress != null
    ? Math.round(loyaltyProgress.discountProgress * 100)
    : null;

  const isInitialCategory =
    loyaltyProgress?.currentCategory?.trim().toLowerCase() === "inicial";

  return (
    <div className={styles.homeContainer}>
      <section className={styles.welcomeSection}>
        <div className={styles.welcomeHeader}>
          <div className={styles.welcomeText}>
            <h2 className={styles.welcomeTitle}>{greeting}</h2>
            <p className={styles.welcomeSubtitle}>
              Bienvenido a tu barbería de confianza
            </p>
          </div>
          <div className={styles.welcomeActions}>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={handleSolicitarTurno}
            >
              <FaRegCalendarAlt className={styles.buttonIcon} aria-hidden="true" />
              Solicitar Turno
            </button>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => navigate("/client/products")}
            >
              <FaShoppingBag className={styles.buttonIcon} aria-hidden="true" />
              Comprar productos
            </button>
          </div>
        </div>
      </section>

      <section className={styles.nextTurnoSection}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitleLight}>Próximo Turno</h3>
        </div>

        <div className={styles.turnoCard}>
          {showNextTurnoLoading ? (
            <p className={styles.cardEmpty}>Cargando próximo turno...</p>
          ) : nextTurno ? (
            <div className={styles.turnoCardContent}>
              <div className={styles.turnoDateBadge}>
                <span className={styles.turnoDateMonth}>
                  {dateBadge?.monthLabel}
                </span>
                <span className={styles.turnoDateDay}>
                  {dateBadge?.dayLabel}
                </span>
              </div>
              <div className={styles.turnoInfo}>
                <div className={styles.turnoInfoRow}>
                  <span className={styles.turnoInfoText}>
                    {branch?.nombre || "Sucursal por confirmar"}
                  </span>
                </div>
                <div className={styles.turnoInfoRow}>
                  <FaRegCalendarAlt
                    className={styles.turnoInfoIcon}
                    aria-hidden="true"
                  />
                  <span className={styles.turnoInfoText}>
                    {dateBadge?.fullDate || "Fecha por confirmar"}
                  </span>
                </div>
                <div className={styles.turnoInfoRow}>
                  <FaMapMarkerAlt
                    className={styles.turnoInfoIcon}
                    aria-hidden="true"
                  />
                  <span className={styles.turnoInfoText}>
                    {branchAddress || "Dirección no disponible"}
                  </span>
                </div>
                <div className={styles.turnoInfoRow}>
                  <FaRegClock
                    className={styles.turnoInfoIcon}
                    aria-hidden="true"
                  />
                  <span className={styles.turnoInfoText}>
                    {formatTime(nextTurno.horaDesde)} -{" "}
                    {formatTime(nextTurno.horaHasta)}
                  </span>
                </div>
                <div className={styles.turnoInfoRow}>
                  <FaCut className={styles.turnoInfoIcon} aria-hidden="true" />
                  <span className={styles.turnoInfoText}>
                    {barber
                      ? `${barber.nombre} ${barber.apellido}`
                      : "Barbero por confirmar"}
                  </span>
                </div>
                <div className={styles.turnoActions}>
                  <button
                    type="button"
                    className={`${styles.turnoButton} ${styles.turnoButtonSubtle}`}
                    onClick={() => handleCancelarTurno(nextTurno.codTurno)}
                    disabled={isCancelling}
                  >
                    Cancelar Turno
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p className={styles.cardEmpty}>No tenés turnos programados.</p>
          )}
        </div>
      </section>

      <section className={styles.nextTurnoSection}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitleLight}>Próximo Pedido</h3>
        </div>

        <div className={styles.turnoCard}>
          {showNextPedidoLoading ? (
            <p className={styles.cardEmpty}>Cargando próximo pedido...</p>
          ) : nextPedido ? (
            <div className={styles.turnoCardContent}>
              <div className={styles.turnoDateBadge}>
                <span className={styles.turnoDateMonth}>
                  {pedidoDateBadge?.monthLabel}
                </span>
                <span className={styles.turnoDateDay}>
                  {pedidoDateBadge?.dayLabel}
                </span>
              </div>
              <div className={styles.turnoInfo}>
                {/* CUU2.4 paso 1 - nro de pedido y sucursal */}
                <div className={styles.turnoInfoRow}>
                  <span className={styles.turnoInfoLabel}>
                    Pedido #{formatearNroOrden(nextPedido.nroOrden)}
                  </span>
                </div>
                <div className={styles.turnoInfoRow}>
                  <span className={styles.turnoInfoText}>
                    {nextPedido.sucursal?.nombre || "Sucursal sin elegir"}
                  </span>
                </div>
                <div className={styles.turnoInfoRow}>
                  <PedidoPagoIcon
                    className={styles.turnoInfoIcon}
                    aria-hidden="true"
                  />
                  <span className={styles.turnoInfoText}>
                    {nextPedido.metodoPago ?? "Sin elegir"} ·{" "}
                    {formatMoney(pedidoTotal)}
                  </span>
                </div>
                {fechaLimiteTexto && (
                  <div className={styles.turnoInfoRow}>
                    {/* RN29 - fecha límite de retiro */}
                    <FaRegClock
                      className={styles.turnoInfoIcon}
                      aria-hidden="true"
                    />
                    <span className={styles.turnoInfoText}>
                      Retirar antes del {fechaLimiteTexto}
                    </span>
                  </div>
                )}
                <div className={styles.turnoActions}>
                  <Link
                    to={`/client/orders/${nextPedido.nroOrden}`}
                    className={`${styles.primaryButton} ${styles.turnoButtonFull}`}
                  >
                    Ver detalles
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <p className={styles.cardEmpty}>
              No tenés pedidos pendientes de retiro.
            </p>
          )}
        </div>
      </section>

      <section className={styles.loyaltySection}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>Tu próximo descuento</h3>
        </div>

        <div className={styles.loyaltyCard}>
          {loadingLoyalty ? (
            <p className={styles.cardEmpty}>Cargando descuento...</p>
          ) : isInitialCategory ? (
            <div className={styles.discountContent}>
              <p className={styles.loyaltyMessage}>
                ¡Seguí solicitando turnos y sumando actividad para subir de
                categoría y desbloquear nuevos beneficios exclusivos!
              </p>
            </div>
          ) : remainingTurns === null ? (
            <p className={styles.cardEmpty}>Sin información disponible.</p>
          ) : (
            <>
              <div className={styles.discountContent}>
                <p className={styles.discountTurns}>
                  <span className={styles.discountTurnsCount}>
                    {discountTurnsRequired !== null &&
                    discountTurnsCompleted !== null
                      ? `${discountTurnsCompleted} de ${discountTurnsRequired}`
                      : "-"}
                  </span>
                </p>
                <p className={styles.discountDescription}>
                  Para tu próximo {currentDiscount}% de descuento
                </p>
                {remainingTurns === 0 && (
                  <p className={styles.progressPercentage}>
                    ¡Listo! En tu próximo turno se aplicará el descuento.
                  </p>
                )}
              </div>

              <div
                className={styles.progressBar}
                role="progressbar"
                aria-label="Progreso hacia el próximo descuento"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={discountProgressPercent ?? 0}
              >
                <div
                  className={styles.progressFill}
                  style={{ width: `${discountProgressPercent ?? 0}%` }}
                />
              </div>
              {typeof discountProgressPercent === "number" && (
                <p className={styles.progressPercentage}>
                  {discountProgressPercent}% completado
                </p>
              )}
            </>
          )}
        </div>

        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>
            Tus inasistencias y cancelaciones del semestre
          </h3>
        </div>
        <div className={styles.loyaltyCard}>
          {sanciones ? (
            <div className={styles.sanctionsSummary}>
              <div className={styles.semesterPeriod}>
                <span className={styles.semesterIcon} aria-hidden="true">
                  <FaRegCalendarAlt />
                </span>
                <div>
                  <span className={styles.semesterLabel}>
                    Período evaluado
                  </span>
                  <p className={styles.semesterDates}>
                    {formatSemestreDate(sanciones.semestreDesde)} -{" "}
                    {formatSemestreDate(sanciones.semestreHasta)}
                  </p>
                </div>
              </div>

              <div className={styles.sanctionMetrics}>
                <article
                  className={`${styles.sanctionMetric} ${styles.absenceMetric}`}
                >
                  <div className={styles.sanctionMetricHeading}>
                    <span
                      className={`${styles.sanctionMetricIcon} ${styles.absenceIcon}`}
                      aria-hidden="true"
                    >
                      <FaExclamationTriangle />
                    </span>
                    <span className={styles.sanctionMetricLabel}>
                      Inasistencias
                    </span>
                  </div>
                  <p className={styles.sanctionMetricCount}>
                    {sanciones.inasistencias}
                    <span> / {sanciones.maxInasistencias}</span>
                  </p>
                  <div
                    className={styles.sanctionProgressTrack}
                    role="progressbar"
                    aria-label="Progreso de inasistencias"
                    aria-valuemin={0}
                    aria-valuemax={sanciones.maxInasistencias}
                    aria-valuenow={Math.min(
                      sanciones.inasistencias,
                      sanciones.maxInasistencias,
                    )}
                  >
                    <span
                      className={`${styles.sanctionProgressFill} ${styles.absenceProgressFill}`}
                      style={{ width: `${inasistenciasProgress}%` }}
                    />
                  </div>
                  <p className={styles.sanctionMetricHint}>
                    Al llegar a {sanciones.maxInasistencias}, pasarás a
                    categoría Vetado.
                  </p>
                </article>

                <article
                  className={`${styles.sanctionMetric} ${styles.cancellationMetric}`}
                >
                  <div className={styles.sanctionMetricHeading}>
                    <span
                      className={`${styles.sanctionMetricIcon} ${styles.cancellationIcon}`}
                      aria-hidden="true"
                    >
                      <FaRegCalendarAlt />
                    </span>
                    <span className={styles.sanctionMetricLabel}>
                      Cancelaciones el mismo día
                    </span>
                  </div>
                  <p className={styles.sanctionMetricCount}>
                    {sanciones.cancelacionesMismoDia}
                    <span> registradas</span>
                  </p>
                  <div
                    className={styles.sanctionProgressTrack}
                    role="progressbar"
                    aria-label="Progreso de cancelaciones el mismo día"
                    aria-valuemin={0}
                    aria-valuemax={sanciones.maxCancelaciones}
                    aria-valuenow={
                      sanciones.maxCancelaciones > 0
                        ? sanciones.cancelacionesMismoDia %
                          sanciones.maxCancelaciones
                        : 0
                    }
                  >
                    <span
                      className={`${styles.sanctionProgressFill} ${styles.cancellationProgressFill}`}
                      style={{ width: `${cancelacionesProgress}%` }}
                    />
                  </div>
                  <p className={styles.sanctionMetricHint}>
                    Próximo descenso al llegar a {proximoDescenso}.
                  </p>
                </article>
              </div>
            </div>
          ) : (
            <p className={styles.cardEmpty}>
              {loadingLoyalty
                ? "Cargando recuento de sanciones..."
                : "Sin información disponible."}
            </p>
          )}
        </div>
      </section>
    </div>
  );
};

export default Home;
