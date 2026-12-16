import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "../../../components/user/AuthContext";
import listStyles from "./barberAppointments.module.css";
import AvailabilityForm from "../../../components/Barber/AvailabilityForm";
import type { AvailabilityFormValues } from "../../../components/Barber/AvailabilityForm";
import type { AppointmentFull } from "../../../components/shared/appointments";
import {
  formatDate,
  formatTime,
  getDateParts,
  isAvailabilityEnded,
  normalizeDateInput,
} from "../../../utils/availabilityDateUtils";
import {
  isAbortError,
  useAbortController,
} from "../../../components/shared/useAbortController";
import { apiFetch } from "../../../lib/apiFetch";
import logger from "../../../lib/logger";
import { getResponseMessage, readJsonSafely, unwrapArray } from "../../../lib/apiResponse";
import type { Availability } from "../../../../types/availability";

const getAppointmentTime = (value: string | Date): string => {
  const time = value instanceof Date ? value.toISOString() : value;
  return time.includes("T") ? time.slice(11, 19) : time.slice(0, 8);
};

const isLegacyCancellationForAbsence = (
  turno: AppointmentFull,
  absence: Availability,
): boolean => {
  if (turno.canceladoPor !== "ausencia") return false;

  const date = turno.fechaTurno.split("T")[0];
  const appointmentStart = Date.parse(
    `${date}T${getAppointmentTime(turno.horaDesde)}Z`,
  );
  const appointmentEnd = Date.parse(
    `${date}T${getAppointmentTime(turno.horaHasta)}Z`,
  );
  const absenceStart = normalizeDateInput(absence.fechaHoraDesde).getTime();
  const absenceEnd = normalizeDateInput(absence.fechaHoraHasta).getTime();

  return (
    Number.isFinite(appointmentStart) &&
    Number.isFinite(appointmentEnd) &&
    appointmentStart < absenceEnd &&
    appointmentEnd > absenceStart
  );
};

interface MyAvailabilityProps {
  refreshKey?: number;
}

const MyAvailability: React.FC<MyAvailabilityProps> = ({ refreshKey = 0 }) => {
  const { user, isAuthenticated } = useAuth();
  const [availability, setAvailability] = useState<Availability[]>([]);
  const [canceledAppointments, setCanceledAppointments] = useState<
    AppointmentFull[]
  >([]);
  const [canceledAppointmentsError, setCanceledAppointmentsError] =
    useState("");
  const [isLoadingCanceledAppointments, setIsLoadingCanceledAppointments] =
    useState(false);
  const [expandedAvailabilityId, setExpandedAvailabilityId] = useState<
    string | null
  >(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { renew: renewFetchAbort, abort: abortFetchAbort } =
    useAbortController();
  const {
    renew: renewCanceledFetchAbort,
    abort: abortCanceledFetchAbort,
  } = useAbortController();
  const { renew: renewSubmitAbort } = useAbortController();

  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [availabilityToUpdate, setAvailabilityToUpdate] =
    useState<Availability | null>(null);
  const [editValues, setEditValues] = useState<AvailabilityFormValues | null>(
    null,
  );

  useEffect(() => {
    if (!isAuthenticated || !user?.codUsuario) return;

    const loadAvailability = async () => {
      const controller = renewFetchAbort();
      setIsLoading(true);

      try {
        const res = await apiFetch("/availability", {
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }

        const data = await readJsonSafely<
          Availability[] | { data?: Availability[]; availability?: Availability[] }
        >(res);

        const list = unwrapArray<Availability>(data, ["data", "availability"]);

        const filtered = list
          .filter((item) => item.codBarbero === user.codUsuario)
          .sort(
            (a, b) =>
              normalizeDateInput(b.fechaHoraDesde).getTime() -
              normalizeDateInput(a.fechaHoraDesde).getTime(),
          );

        setAvailability(filtered);
      } catch (error: unknown) {
        if (isAbortError(error)) return;
        logger.error("Error fetching availability:", error);
        setAvailability([]);
      } finally {
        setIsLoading(false);
      }
    };

    void loadAvailability();
    return abortFetchAbort;
  }, [isAuthenticated, user, refreshKey, renewFetchAbort, abortFetchAbort]);

  useEffect(() => {
    if (!isAuthenticated || !user?.codUsuario) return;

    const loadCanceledAppointments = async () => {
      const controller = renewCanceledFetchAbort();
      setIsLoadingCanceledAppointments(true);
      setCanceledAppointmentsError("");

      try {
        const response = await apiFetch(`/turnos/user/${user.codUsuario}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          const errorData = await readJsonSafely(response);
          throw new Error(
            getResponseMessage(
              errorData,
              "No se pudieron cargar los turnos cancelados",
            ) ?? "No se pudieron cargar los turnos cancelados",
          );
        }

        const data = await readJsonSafely(response);
        const canceled = unwrapArray<AppointmentFull>(data).filter(
          (turno) =>
            turno.codBarbero === user.codUsuario &&
            turno.estado === "Cancelado" &&
            (turno.canceladoPor === "ausencia" ||
              turno.canceladoPor?.startsWith("ausencia:")),
        );

        setCanceledAppointments(canceled);
      } catch (error: unknown) {
        if (isAbortError(error)) return;
        logger.error("Error fetching absence-canceled appointments:", error);
        setCanceledAppointments([]);
        setCanceledAppointmentsError(
          error instanceof Error
            ? error.message
            : "No se pudieron cargar los turnos cancelados",
        );
      } finally {
        setIsLoadingCanceledAppointments(false);
      }
    };

    void loadCanceledAppointments();
    return abortCanceledFetchAbort;
  }, [
    isAuthenticated,
    user?.codUsuario,
    renewCanceledFetchAbort,
    abortCanceledFetchAbort,
  ]);

  const handleDelete = (item: Availability) => {
    if (isAvailabilityEnded(item)) {
      toast.error("No se puede cancelar una ausencia finalizada");
      return;
    }

    toast(
      (t) => (
        <div className={listStyles.modalContainer}>
          <p className={listStyles.modalTitle}>
            Estas seguro de que deseas cancelar esta ausencia?
          </p>
          <div className={listStyles.modalButtons}>
            <button
              onClick={() => toast.dismiss(t.id)}
              className={listStyles.buttonCancel}
            >
              Atras
            </button>
            <button
              onClick={() => {
                toast.dismiss(t.id);
                void confirmedDelete(item);
              }}
              className={listStyles.buttonConfirm}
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

  const confirmedDelete = async (item: Availability) => {
    if (isAvailabilityEnded(item)) {
      toast.error("No se puede cancelar una ausencia finalizada");
      return;
    }

    if (isSubmitting) return;
    setIsSubmitting(true);
    const toastId = toast.loading("Cancelando ausencia...");

    const controller = renewSubmitAbort();

    try {
      const response = await apiFetch(`/availability/${item.codBloqueo}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        signal: controller.signal,
      });

      if (response.ok) {
        await readJsonSafely(response);
        toast.success("Ausencia cancelada correctamente", { id: toastId });
        setAvailability((prev) =>
          prev.filter((current) => current.codBloqueo !== item.codBloqueo),
        );
      } else {
        const data = await readJsonSafely(response);
        toast.error(getResponseMessage(data, "Error al cancelar ausencia") ?? "Error al cancelar ausencia", {
          id: toastId,
        });
      }
    } catch (error: unknown) {
      if (isAbortError(error)) {
        toast.dismiss(toastId);
        return;
      }

      logger.error("Error canceling availability:", error);
      toast.error("Error de conexion", { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdate = (item: Availability) => {
    if (isAvailabilityEnded(item)) {
      toast.error("No se puede modificar una ausencia finalizada");
      return;
    }

    const desde = getDateParts(item.fechaHoraDesde);
    const hasta = getDateParts(item.fechaHoraHasta);

    setAvailabilityToUpdate(item);
    setEditValues({
      desdeFecha: desde.date,
      desdeHora: desde.time,
      hastaFecha: hasta.date,
      hastaHora: hasta.time,
      motivo: item.motivo || "",
    });
    setIsUpdateModalOpen(true);
  };

  const handleUpdateSubmit = async (values: AvailabilityFormValues) => {
    if (!availabilityToUpdate) {
      toast.error("No hay ausencia seleccionada para modificar");
      return;
    }

    if (isAvailabilityEnded(availabilityToUpdate)) {
      toast.error("No se puede modificar una ausencia finalizada");
      return;
    }

    if (!user?.codUsuario) {
      toast.error("Debes iniciar sesion para modificar ausencias");
      return;
    }

    const payload = {
      codBarbero: user.codUsuario,
      fechaHoraDesde: `${values.desdeFecha} ${values.desdeHora}:00`,
      fechaHoraHasta: `${values.hastaFecha} ${values.hastaHora}:00`,
      motivo: values.motivo,
    };

    const toastId = toast.loading("Modificando ausencia...");
    setIsSubmitting(true);

    const controller = renewSubmitAbort();

    try {
      const response = await apiFetch(
        `/availability/${availabilityToUpdate.codBloqueo}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        },
      );

      if (response.ok) {
        const data = await readJsonSafely<{
          availability?: { turnosCancelados?: AppointmentFull[] };
        }>(response);
        const nuevosTurnosCancelados =
          data?.availability?.turnosCancelados ?? [];
        setCanceledAppointments((prev) => {
          const codigosExistentes = new Set(
            prev.map((turno) => turno.codTurno),
          );
          return [
            ...prev,
            ...nuevosTurnosCancelados.filter(
              (turno) => !codigosExistentes.has(turno.codTurno),
            ),
          ];
        });
        toast.success("Ausencia modificada correctamente", { id: toastId });
        setAvailability((prev) =>
          prev
            .map((item) =>
              item.codBloqueo === availabilityToUpdate.codBloqueo
                ? {
                    ...item,
                    fechaHoraDesde: payload.fechaHoraDesde,
                    fechaHoraHasta: payload.fechaHoraHasta,
                    motivo: payload.motivo,
                  }
                : item,
            )
            .sort(
              (a, b) =>
                normalizeDateInput(b.fechaHoraDesde).getTime() -
                normalizeDateInput(a.fechaHoraDesde).getTime(),
            ),
        );

        setIsUpdateModalOpen(false);
        setAvailabilityToUpdate(null);
        setEditValues(null);
      } else {
        const data = await readJsonSafely(response);
        toast.error(getResponseMessage(data, "Error al modificar ausencia") ?? "Error al modificar ausencia", {
          id: toastId,
        });
      }
    } catch (error: unknown) {
      if (isAbortError(error)) {
        toast.dismiss(toastId);
        return;
      }

      logger.error("Error updating availability:", error);
      toast.error("Error de conexion", { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={listStyles.appointmentsContainer}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          marginBottom: 12,
          flexWrap: "wrap",
        }}
      >
        <h2>Mis ausencias</h2>
      </div>
      <ul className={listStyles.appointmentList}>
        {isLoading ? (
          <li className={listStyles.loadingState}>Cargando ausencias...</li>
        ) : availability.length === 0 ? (
          <li className={listStyles.emptyState}>
            No tienes ausencias registradas.
          </li>
        ) : (
          availability.map((item) => {
            const ended = isAvailabilityEnded(item);
            const canceledForThisAbsence = canceledAppointments.filter(
              (turno) =>
                turno.canceladoPor === `ausencia:${item.codBloqueo}` ||
                // Older records use a generic marker, so match their time range.
                isLegacyCancellationForAbsence(turno, item),
            );
            const isExpanded = expandedAvailabilityId === item.codBloqueo;
            const canceledAppointmentsId = `canceled-${item.codBloqueo}`;

            return (
              <li key={item.codBloqueo} className={listStyles.appointmentItem}>
                <div className={listStyles.appointmentDetails}>
                  <div className={listStyles.detailRow}>
                    <span className={listStyles.detailLabel}>Desde:</span>
                    <span className={listStyles.detailValue}>
                      {formatDate(item.fechaHoraDesde)}{" "}
                      {formatTime(item.fechaHoraDesde)}
                    </span>
                  </div>
                  <div className={listStyles.detailRow}>
                    <span className={listStyles.detailLabel}>Hasta:</span>
                    <span className={listStyles.detailValue}>
                      {formatDate(item.fechaHoraHasta)}{" "}
                      {formatTime(item.fechaHoraHasta)}
                    </span>
                  </div>
                  <div className={listStyles.detailRow}>
                    <span className={listStyles.detailLabel}>Motivo:</span>
                    <span className={listStyles.detailValue}>
                      {item.motivo}
                    </span>
                  </div>
                  <div className={listStyles.detailRow}>
                    <span className={listStyles.detailLabel}>Estado:</span>
                    <span className={listStyles.detailValue}>
                      {ended ? "Finalizado" : "Activo"}
                    </span>
                  </div>
                </div>
                <div className={listStyles.appointmentActions}>
                  <button
                    className={listStyles.deleteButton}
                    onClick={() => handleDelete(item)}
                    disabled={isSubmitting || ended}
                  >
                    Cancelar ausencia
                  </button>
                  <button
                    className={listStyles.updateButton}
                    onClick={() => handleUpdate(item)}
                    disabled={isSubmitting || ended}
                  >
                    Modificar ausencia
                  </button>
                  <button
                    className={listStyles.receiptButton}
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={canceledAppointmentsId}
                    onClick={() =>
                      setExpandedAvailabilityId((current) =>
                        current === item.codBloqueo
                          ? null
                          : item.codBloqueo,
                      )
                    }
                  >
                    Turnos cancelados
                  </button>
                </div>
                {isExpanded && (
                  <div
                    className={listStyles.currentAppointmentInfo}
                    id={canceledAppointmentsId}
                  >
                    <strong>Turnos cancelados por esta ausencia</strong>
                    {isLoadingCanceledAppointments ? (
                      <p>Cargando turnos cancelados...</p>
                    ) : canceledAppointmentsError ? (
                      <p role="alert">{canceledAppointmentsError}</p>
                    ) : canceledForThisAbsence.length === 0 ? (
                      <p>Esta ausencia no canceló turnos.</p>
                    ) : (
                      <ul className={listStyles.appointmentList}>
                        {canceledForThisAbsence.map((turno) => {
                          const cliente =
                            turno.usuarios_turnos_codClienteTousuarios;

                          return (
                            <li
                              className={listStyles.appointmentItem}
                              key={turno.codTurno}
                            >
                              <div className={listStyles.appointmentDetails}>
                                <div className={listStyles.detailRow}>
                                  <span className={listStyles.detailLabel}>
                                    Fecha:
                                  </span>
                                  <span className={listStyles.detailValue}>
                                    {formatDate(turno.fechaTurno)}
                                  </span>
                                </div>
                                <div className={listStyles.detailRow}>
                                  <span className={listStyles.detailLabel}>
                                    Horario:
                                  </span>
                                  <span className={listStyles.detailValue}>
                                    {formatTime(turno.horaDesde)} -{" "}
                                    {formatTime(turno.horaHasta)}
                                  </span>
                                </div>
                                <div className={listStyles.detailRow}>
                                  <span className={listStyles.detailLabel}>
                                    Cliente:
                                  </span>
                                  <span className={listStyles.detailValue}>
                                    {cliente
                                      ? `${cliente.nombre} ${cliente.apellido}`
                                      : "Cliente"}
                                  </span>
                                </div>
                                {cliente?.telefono && (
                                  <div className={listStyles.detailRow}>
                                    <span className={listStyles.detailLabel}>
                                      Teléfono:
                                    </span>
                                    <a
                                      className={listStyles.detailValue}
                                      href={`tel:${cliente.telefono}`}
                                    >
                                      {cliente.telefono}
                                    </a>
                                  </div>
                                )}
                                {cliente?.email && (
                                  <div className={listStyles.detailRow}>
                                    <span className={listStyles.detailLabel}>
                                      Email:
                                    </span>
                                    <a
                                      className={listStyles.detailValue}
                                      href={`mailto:${cliente.email}`}
                                    >
                                      {cliente.email}
                                    </a>
                                  </div>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            );
          })
        )}
      </ul>

      {isUpdateModalOpen && availabilityToUpdate && (
        <div className={listStyles.modalOverlay}>
          <div className={listStyles.modalContent}>
            <div className={listStyles.modalHeader}>
              <h3>Modificar ausencia</h3>
              <button
                className={listStyles.closeButton}
                onClick={() => setIsUpdateModalOpen(false)}
              >
                x
              </button>
            </div>
            <div className={listStyles.modalBody}>
              <p className={listStyles.currentAppointmentInfo}>
                <strong>Ausencia actual:</strong>
                <br />
                Desde: {formatDate(availabilityToUpdate.fechaHoraDesde)}{" "}
                {formatTime(availabilityToUpdate.fechaHoraDesde)}
                <br />
                Hasta: {formatDate(availabilityToUpdate.fechaHoraHasta)}{" "}
                {formatTime(availabilityToUpdate.fechaHoraHasta)}
                <br />
                Motivo: {availabilityToUpdate.motivo}
              </p>
              <AvailabilityForm
                initialValues={editValues || undefined}
                onSubmit={handleUpdateSubmit}
                submitLabel={
                  isSubmitting ? "Modificando..." : "Confirmar cambios"
                }
                submitClassName={listStyles.updateButton}
                disabled={isSubmitting}
                idPrefix="update"
                confirmTitle="Modificar ausencia"
                confirmConfirmLabel="Modificar"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyAvailability;
