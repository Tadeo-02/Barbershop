import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AppointmentBookingConfirmation from "../../src/FRONT/views/components/shared/AppointmentBookingConfirmation";

describe("Appointment booking confirmation", () => {
  it("shows the date, time, barber, and branch address", () => {
    render(
      <AppointmentBookingConfirmation
        date="20/12/2026"
        time="10:00"
        barberName="Ana Gómez"
        branchName="Centro"
        branchAddress="Belgrano, 123"
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Turno reservado exitosamente",
    );
    expect(screen.getByText("Fecha: 20/12/2026")).toBeInTheDocument();
    expect(screen.getByText("Hora: 10:00")).toBeInTheDocument();
    expect(screen.getByText("Barbero: Ana Gómez")).toBeInTheDocument();
    expect(
      screen.getByText("Sucursal: Centro — Belgrano, 123"),
    ).toBeInTheDocument();
  });
});
