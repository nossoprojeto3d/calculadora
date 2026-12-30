// Potências que mudaram depois da V3 (23/12/2026, consumo médio + 50%). A comparação com a
// V3 roda com as antigas, para continuar conferindo a conta centavo a centavo.
import { roundTo90 } from "../src/lib/calc";
import { ENERGY, FAILURE, PRINTERS, type Printer } from "../src/lib/data";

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

// na V3 elas ainda estavam na lista
const FORA_DA_LISTA: Printer[] = [
  { id: "cr-ender3-v3-se", brand: "Creality", name: "Creality Ender-3 V3 SE", power: 205, desc: "205W · Entrada, cama aberta", avgPurchasePrice: 1500, avgLifespanHours: 6000 },
  { id: "cr-ender3-v3-ke", brand: "Creality", name: "Creality Ender-3 V3 KE", power: 235, desc: "235W · Klipper, alta velocidade", avgPurchasePrice: 2000, avgLifespanHours: 6000 },
  { id: "el-neptune4", brand: "Elegoo", name: "Elegoo Neptune 4", power: 240, desc: "240W · Klipper, cama aberta", avgPurchasePrice: 1500, avgLifespanHours: 6000 },
  { id: "el-neptune4-pro", brand: "Elegoo", name: "Elegoo Neptune 4 Pro", power: 240, desc: "240W · Klipper, cama com aquecimento por zonas", avgPurchasePrice: 1900, avgLifespanHours: 6000 },
  { id: "ff-ad5m-pro", brand: "Flashforge", name: "Flashforge Adventurer 5M Pro", power: 195, desc: "195W · CoreXY, câmara fechada", avgPurchasePrice: 3300, avgLifespanHours: 7000 },
  { id: "qd-q1-pro", brand: "Qidi", name: "Qidi Q1 Pro", power: 300, desc: "300W · Câmara aquecida", avgPurchasePrice: 3300, avgLifespanHours: 8000 },
  { id: "sv-sv06", brand: "Sovol", name: "Sovol SV06", power: 165, desc: "165W · Entrada, estilo Prusa", avgPurchasePrice: 1400, avgLifespanHours: 6000 },
];

export function comPotenciasV3<T>(fn: () => T): T {
  const naLista = PRINTERS.length;
  PRINTERS.push(...FORA_DA_LISTA.map((p) => ({ ...p })));
  const atuais = PRINTERS.map((p) => p.power);
  const energia = { ...ENERGY };
  PRINTERS.forEach((p) => { p.power = V3[p.id] ?? p.power; });
  // a V3 não somava aquecimento, o extra dos materiais quentes nem o desgaste na margem de falha
  FAILURE.countsWear = false;
  Object.assign(ENERGY, { heatUpKwh: 0, hotFactor: 1 });
  try { return fn(); } finally {
    PRINTERS.forEach((p, i) => { p.power = atuais[i]; });
    PRINTERS.length = naLista;
    Object.assign(ENERGY, energia);
    FAILURE.countsWear = true;
  }
}

/** Preço final da V3 com o arredondamento atual: ela subia até ,99, sem mudar o real. */
export const finalV3 = (r: { finalPrice: number; shouldRound: boolean }) => r.shouldRound ? roundTo90(r.finalPrice) : r.finalPrice;
