import { describe, expect, it } from "vitest";
import {
  calcularTotales,
  estaVencido,
  fechaLimiteRetiro,
  puedeCancelar,
  puedeRetirar,
} from "../../src/BACK/lib/pedidos";

describe("pedidos helper", () => {
  // CUU2.1 paso 3 / RN17 / RN25
  describe("calcularTotales", () => {
    it("calcula total sin descuento cuando descuento es 0", () => {
      const res = calcularTotales(
        [
          { precioUnitario: 1000, cantidad: 2 },
          { precioUnitario: 500, cantidad: 1 },
        ],
        0,
      );

      expect(res.precioTotalSinDesc).toBe(2500);
      expect(res.precioTotalConDesc).toBeNull();
    });

    it("calcula total con descuento de categoria", () => {
      const res = calcularTotales([{ precioUnitario: 1000, cantidad: 2 }], 10);

      expect(res.precioTotalSinDesc).toBe(2000);
      expect(res.precioTotalConDesc).toBeCloseTo(1800);
    });
  });

  // CUU2.3 / CUU2.4 / RN15
  describe("transiciones permitidas", () => {
    it("permite cancelar solo Pendiente o Pagado", () => {
      expect(puedeCancelar("Pendiente")).toBe(true);
      expect(puedeCancelar("Pagado")).toBe(true);
      expect(puedeCancelar("Retirado")).toBe(false);
      expect(puedeCancelar("Cancelado")).toBe(false);
    });

    it("permite retirar solo Pagado", () => {
      expect(puedeRetirar("Pagado")).toBe(true);
      expect(puedeRetirar("Pendiente")).toBe(false);
      expect(puedeRetirar("Cancelado")).toBe(false);
    });
  });

  // CUR02 6.a / RN29
  describe("fechaLimiteRetiro y estaVencido", () => {
    it("cuenta 7 dias habiles cruzando fin de semana", () => {
      const fechaPedido = new Date("2026-12-04T10:00:00.000Z"); // viernes
      const limite = fechaLimiteRetiro(fechaPedido);

      expect(limite.toISOString().slice(0, 10)).toBe("2026-12-15"); // martes siguiente
    });

    it("detecta vencimiento despues del plazo", () => {
      const fechaPedido = new Date("2026-12-04T10:00:00.000Z");
      expect(estaVencido(fechaPedido, new Date("2026-12-15T23:59:59.000Z"))).toBe(
        false,
      );
      expect(estaVencido(fechaPedido, new Date("2026-12-16T00:00:00.000Z"))).toBe(
        true,
      );
    });
  });
});
