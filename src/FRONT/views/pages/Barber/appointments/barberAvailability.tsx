import React, { useState } from "react";
import { useAuth } from "../../../components/user/AuthContext";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import styles from "./barberAvailability.module.css";
import AvailabilityForm from "../../../components/Barber/AvailabilityForm";
import type { AvailabilityFormValues } from "../../../components/Barber/AvailabilityForm";
import { useAbortController } from "../../../components/shared/useAbortController";
import { apiFetch } from "../../../lib/apiFetch.ts";
import { handleAbortOrConnectionError } from "../../../lib/toastUtils";
import logger from "../../../lib/logger";
import {
  getResponseMessage,
  readJsonSafely,
  unwrapArray,
} from "../../../lib/apiResponse";
import type { AppointmentFull } from "../../../../types/appointment";

const BarberAvailability: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { renew: renewSubmitAbort } = useAbortController();
  const navigate = useNavigate();

  const getConfirmationMessage = async (values: AvailabilityFormValues) => {
    if (!isAuthenticated || !user?.codUsuario) {
      toast.error("Debes iniciar sesion como barbero");
      return null;
    }

    try {
      const response = await apiFetch(`/turnos/user/${user.codUsuario}`);
      const data = await readJsonSafely(response);

      if (!response.ok) {
        toast.error(
          getResponseMessage(data, "No se pudieron verificar los turnos") ??
            "No se pudieron verificar los turnos",
        );
        return null;
      }

      const hasTurnosArray =
        Array.isArray(data) ||
        (data !== null &&
          typeof data === "object" &&
          "data" in data &&
          Array.isArray(data.data));
      if (!hasTurnosArray) {
        throw new Error("Respuesta inválida al verificar turnos");
      }

      const fechaDesde = new Date(
        `${values.desdeFecha}T${values.desdeHora}:00Z`,
      ).getTime();
      const fechaHasta = new Date(
        `${values.hastaFecha}T${values.hastaHora}:00Z`,
      ).getTime();
      const turnosProgramados = unwrapArray<AppointmentFull>(data).filter(
        (turno) => {
          if (
            turno.codBarbero !== user.codUsuario ||
            turno.estado !== "Programado"
          ) {
            return false;
          }

          const datePart = turno.fechaTurno.split("T")[0];
          const desdeTime = turno.horaDesde.includes("T")
            ? turno.horaDesde.slice(11, 19)
            : turno.horaDesde;
          const hastaTime = turno.horaHasta.includes("T")
            ? turno.horaHasta.slice(11, 19)
            : turno.horaHasta;
          const turnoDesde = new Date(`${datePart}T${desdeTime}Z`).getTime();
          const turnoHasta = new Date(`${datePart}T${hastaTime}Z`).getTime();

          return (
            Number.isFinite(turnoDesde) &&
            Number.isFinite(turnoHasta) &&
            turnoDesde < fechaHasta &&
            turnoHasta > fechaDesde
          );
        },
      );

      if (turnosProgramados.length > 0) {
        return `Hay ${turnosProgramados.length} turno${turnosProgramados.length === 1 ? "" : "s"} Programado${turnosProgramados.length === 1 ? "" : "s"} en el período. Si confirmás, se cancelarán sin penalizar a los clientes.`;
      }

      return "No hay turnos Programados en el período. ¿Confirmás el registro de la ausencia?";
    } catch (error: unknown) {
      if (error instanceof Error) {
        logger.error("Error verificando turnos de la ausencia:", error.message);
      } else {
        logger.error("Error verificando turnos de la ausencia:", error);
      }
      toast.error("No se pudieron verificar los turnos. Intentá nuevamente.");
      return null;
    }
  };

  const handleCreateSubmit = async (values: AvailabilityFormValues) => {
    if (!isAuthenticated || !user || !user.codUsuario) {
      toast.error("Debes iniciar sesion como barbero");
      return;
    }

    const payload = {
      codBarbero: user.codUsuario,
      // Backend waits 'YYYY-MM-DD HH:MM:SS'
      fechaHoraDesde: `${values.desdeFecha} ${values.desdeHora}:00`,
      fechaHoraHasta: `${values.hastaFecha} ${values.hastaHora}:00`,
      motivo: values.motivo,
    };

    const controller = renewSubmitAbort();

    const toastId = toast.loading("Registrando ausencia...");
    setIsSubmitting(true);

    try {
      const res = await apiFetch("/availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const contentType = res.headers.get("content-type") || "";
      const data: {
        message?: string;
        error?: string;
      } | null = contentType.includes("application/json")
        ? await res.json()
        : null;

      if (res.ok) {
        toast.success("Ausencia registrada", { id: toastId });
        navigate("/Barber/myAvailability");
      } else {
        const message =
          data?.message || data?.error || "Error al registrar ausencia";
        toast.error(message, { id: toastId });
      }
    } catch (err: unknown) {
      if (handleAbortOrConnectionError(err, toastId, "Error de conexión")) {
        return;
      }

      if (err instanceof Error) {
        logger.error("Error registrando ausencia:", err.message);
      } else {
        logger.error("Error registrando ausencia:", err);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.pageTitle}>Registrar Ausencia</h1>
      </div>

      <p className={styles.subtitle}>
        Registra una ausencia en tu agenda para descansos o imprevistos.
      </p>

      <AvailabilityForm
        onSubmit={handleCreateSubmit}
        getConfirmMessage={getConfirmationMessage}
        disabled={isSubmitting}
        confirmTitle="Registrar ausencia"
        confirmConfirmLabel="Registrar"
      />
    </div>
  );
};

export default BarberAvailability;
