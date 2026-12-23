// Potências que mudaram depois da V3 (23/12/2026, pico em 110 V). A comparação com a
// V3 roda com as antigas, para continuar conferindo a conta centavo a centavo.
import { PRINTERS } from "../src/lib/data";

const V3: Record<string, number> = {
  "a1-combo": 180, "a1-mini": 180, p2s: 350, "x1-carbon": 1000, x2d: 1000, h2s: 1000, h2d: 1000, h2c: 1000, "qd-q1-pro": 350,
};

export function comPotenciasV3<T>(fn: () => T): T {
  const atuais = PRINTERS.map((p) => p.power);
  PRINTERS.forEach((p) => { p.power = V3[p.id] ?? p.power; });
  try { return fn(); } finally { PRINTERS.forEach((p, i) => { p.power = atuais[i]; }); }
}
