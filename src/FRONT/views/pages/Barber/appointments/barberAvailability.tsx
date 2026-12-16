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

const BarberAvailability: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { renew: renewSubmitAbort } = useAbortController();
  const navigate = useNavigate();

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
        disabled={isSubmitting}
        confirmTitle="Registrar ausencia"
        confirmConfirmLabel="Registrar"
      />
    </div>
  );
};

export default BarberAvailability;
