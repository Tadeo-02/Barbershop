import { describe, expect, it } from "vitest";
import {
  ahoraArgentina,
  ALFABETO_NRO_ORDEN,
  calcularTotales,
  esNroOrdenValido,
  estaVencido,
  fechaLimiteRetiro,
  formatearNroOrden,
  generarNroOrden,
  normalizarNroOrden,
  puedeCancelar,
  puedeRetirar,
} from "../../src/BACK/lib/pedidos";

describe("pedidos helper", () => {
  // RN7 - nroOrden codifica el pedido
  describe("nroOrden", () => {
    it("genera 6 caracteres del alfabeto permitido", () => {
      for (let i = 0; i < 200; i += 1) {
        const nroOrden = generarNroOrden();
        expect(nroOrden).toHaveLength(6);
        for (const caracter of nroOrden) {
          expect(ALFABETO_NRO_ORDEN).toContain(caracter);
        }
      }
    });

    it("normaliza minúsculas, espacios y guiones", () => {
      expect(normalizarNroOrden("k7m-4qx ")).toBe("K7M4QX");
    });

    it("formatea con guion después del tercer carácter", () => {
      expect(formatearNroOrden("K7M4QX")).toBe("K7M-4QX");
    });

    it("valida solo códigos de 6 caracteres del alfabeto", () => {
      expect(esNroOrdenValido("K7M4QX")).toBe(true);
      expect(esNroOrdenValido("K7M4Q0")).toBe(false);
      expect(esNroOrdenValido("K7M4Q")).toBe(false);
      expect(
        esNroOrdenValido("550e8400-e29b-41d4-a716-446655440000"),
      ).toBe(false);
    });
  });
  // CUU2.1 paso 4 - convención Argentina-como-UTC
  describe("ahoraArgentina", () => {
    it("resta 3 horas y evita que la fecha caiga en el día siguiente", () => {
      const { fecha, hora } = ahoraArgentina(
        new Date("2026-03-10T00:30:00Z"),
      );

      expect(fecha.toISOString().slice(0, 10)).toBe("2026-03-09");
      expect(hora.toISOString().slice(11, 19)).toBe("21:30:00");
    });

    it("mantiene la fecha en un caso del mediodía UTC", () => {
      const { fecha, hora } = ahoraArgentina(
        new Date("2026-03-10T12:00:00Z"),
      );

      expect(fecha.toISOString().slice(0, 10)).toBe("2026-03-10");
      expect(hora.toISOString().slice(11, 19)).toBe("09:00:00");
    });
  });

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
