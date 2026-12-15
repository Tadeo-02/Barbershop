import { describe, expect, it } from "vitest";
import { formatMoney } from "../../src/FRONT/views/utils/moneyUtils";

describe("formatMoney", () => {
  it("formatea montos en pesos argentinos", () => {
    expect(formatMoney(28080)).toBe("$28.080,00");
    expect(formatMoney(6200)).toBe("$6.200,00");
    expect(formatMoney(7800.5)).toBe("$7.800,50");
    expect(formatMoney(0)).toBe("$0,00");
  });

  it("maneja valores no numéricos", () => {
    expect(formatMoney(Number.NaN)).toBe("$0,00");
    expect(formatMoney(undefined as unknown as number)).toBe("$0,00");
    expect(formatMoney(null as unknown as number)).toBe("$0,00");
  });
});
