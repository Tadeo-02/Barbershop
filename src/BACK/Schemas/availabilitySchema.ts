import { z } from "zod";

export const AvailabilitySchema = z.object({
  codBloqueo: z.string(),
  codBarbero: z.string().min(1, "Código de barbero es requerido"),
  fechaHoraDesde: z
    .string()
    .min(1, "Fecha y hora son requerida")
    .regex(
      /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]) (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/,
      "Fecha o hora inválida. Formato YYYY-MM-DD HH:MM:SS",
    ),
  fechaHoraHasta: z
    .string()
    .min(1, "Fecha y hora son requerida")
    .regex(
      /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]) (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/,
      "Fecha o hora inválida. Formato YYYY-MM-DD HH:MM:SS",
    ),
  motivo: z.string()
    .min(1, "Motivo es requerido")
    .max(250, "Motivo no puede tener más de 250 caracteres"),
});

const AvailabilityResponseBaseSchema = z.object({
  codBloqueo: z.string(),
  codBarbero: z.string(),
  fechaHoraDesde: z.union([z.string(), z.date()]),
  fechaHoraHasta: z.union([z.string(), z.date()]),
  motivo: z.string(),
});

export const AvailabilityResponseSchema = AvailabilityResponseBaseSchema.pick({
  codBloqueo: true,
  codBarbero: true,
  fechaHoraDesde: true,
  fechaHoraHasta: true,
  motivo: true,
}).extend({
  turnosCancelados: z
    .array(
      z.object({
        codTurno: z.string(),
        fechaTurno: z.union([z.string(), z.date()]),
        horaDesde: z.union([z.string(), z.date()]),
        horaHasta: z.union([z.string(), z.date()]),
        usuarios_turnos_codClienteTousuarios: z
          .object({
            nombre: z.string().nullable().optional(),
            apellido: z.string().nullable().optional(),
            telefono: z.string().nullable().optional(),
            email: z.string().nullable().optional(),
          })
          .nullable(),
      }),
    )
    .optional(),
});
