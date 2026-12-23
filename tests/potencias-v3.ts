// Potências que mudaram depois da V3 (23/12/2026, consumo médio + 50%). A comparação com a
// V3 roda com as antigas, para continuar conferindo a conta centavo a centavo.
import { ENERGY, PRINTERS } from "../src/lib/data";

const V3: Record<string, number> = {
  "a1-combo": 180,
  "a1-mini": 180,
  "a2l": 1000,
  "p1p": 350,
  "p1s": 350,
  "p2s": 350,
  "x1-carbon": 1000,
  "x2d": 1000,
  "h2s": 1000,
  "h2d": 1000,
  "h2c": 1000,
  "cr-ender3-v3-se": 350,
  "cr-ender3-v3-ke": 350,
  "cr-k1c": 350,
  "cr-k1-max": 1000,
  "cr-k2-plus": 1200,
  "el-neptune4": 310,
  "el-neptune4-pro": 310,
  "el-centauri": 350,
  "pr-mk4s": 240,
  "pr-core-one": 350,
  "ac-kobra3": 400,
  "ac-kobra-s1": 400,
  "ff-ad5m": 350,
  "ff-ad5m-pro": 350,
  "qd-q1-pro": 350,
  "sv-sv06": 300,
};

export function comPotenciasV3<T>(fn: () => T): T {
  const atuais = PRINTERS.map((p) => p.power);
  const energia = { ...ENERGY };
  PRINTERS.forEach((p) => { p.power = V3[p.id] ?? p.power; });
  // a V3 não somava aquecimento nem o extra dos materiais quentes
  Object.assign(ENERGY, { heatUpKwh: 0, hotFactor: 1 });
  try { return fn(); } finally {
    PRINTERS.forEach((p, i) => { p.power = atuais[i]; });
    Object.assign(ENERGY, energia);
  }
}
