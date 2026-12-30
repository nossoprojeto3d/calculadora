/* =========================================================
   MOTOR DE CÁLCULO
   Porte fiel da lógica do script.js da V3, sem tela: mesmas fórmulas, mesma
   ordem de soma e os mesmos arredondamentos intermediários (a V3 guardava
   desgaste e taxas de marketplace em campos com toFixed(2), então esses
   valores entram na conta já arredondados em centavos).
   A conferência contra a V3 roda em tests/paridade (ver README).

   O estado do formulário usa as mesmas chaves (ids dos campos) da V3, pra que
   os orçamentos já salvos em "Meus orçamentos" continuem abrindo.
   ========================================================= */

import {
  CUSTOM_PRINTER_ID, CUSTOM_PRINTER_LIFESPAN_HOURS, DEFAULT_HOURLY_RATE, DEFAULT_JOB_NAME, ENERGY, FAILURE,
  GROUP1_PRO_COST_IDS, MATERIALS, MELI_CLASSICO_OPTIONS, MELI_PREMIUM_EXTRA, MELI_PACKAGING_GRAMS, MELI_PRICE_STARTS, MELI_SHIPPING, PRINTERS, PRO_COSTS,
  SHOPEE_TIERS, type FeeTier, type ProCost, type ProCostId,
} from "./data";
import { t } from "./i18n";

export type Mode = "basico" | "profissional";
/** null = a faixa acompanha o preço; "custom" = comissão e valor fixo digitados */
export type ShopeeTier = "custom" | null;
export type MeliTier = "custom" | null;

/** Valores do formulário, com as chaves = ids dos campos da V3. */
export type FormValues = Record<string, string | boolean>;

export interface StoreSettings {
  kwhPrice: string; marginPct: string; failurePct: string;
  hourlyRate: string; defaultPrinter: string;
  storeName: string; city: string; whatsapp: string; instagram: string;
  roundDefault: boolean;
  /** validade padrão do orçamento do cliente, em dias ("" = sem validade) */
  validityDays: string;
  /** moeda dos valores (só muda o símbolo e a formatação; não converte nada) */
  currency: Moeda;
}

// ---------------------------------------------------------
// MOEDA: Real (padrão), Dólar ou Euro. Os números continuam no formato
// brasileiro (vírgula nos centavos); muda o símbolo. Não há conversão:
// a pessoa digita os valores na moeda que escolheu.
// ---------------------------------------------------------
export type Moeda = "BRL" | "USD" | "EUR";
export const MOEDAS: { id: Moeda; nome: string; simbolo: string }[] = [
  { id: "BRL", nome: "Real", simbolo: "R$" },
  { id: "USD", nome: "Dólar", simbolo: "US$" },
  { id: "EUR", nome: "Euro", simbolo: "€" },
];
let moedaAtual: Moeda = "BRL";
/** Define a moeda usada por brl() e simboloMoeda(); valor desconhecido vira Real. */
export function usarMoeda(m: unknown) { moedaAtual = MOEDAS.some((x) => x.id === m) ? (m as Moeda) : "BRL"; }
export const moedaAtiva = () => moedaAtual;
export const simboloMoeda = (m: Moeda = moedaAtual) => (MOEDAS.find((x) => x.id === m) ?? MOEDAS[0]).simbolo;

export const defaultStoreSettings = (): StoreSettings => ({
  kwhPrice: "", marginPct: "", failurePct: "",
  hourlyRate: "", defaultPrinter: "",
  storeName: "", city: "", whatsapp: "", instagram: "",
  roundDefault: true,
  validityDays: "7",
  currency: "BRL",
});

/** "wear" -> "proWear" (mesmo id da V3) */
export const proFieldId = (id: ProCostId) => `pro${id.charAt(0).toUpperCase()}${id.slice(1)}`;
export const proToggleId = (id: ProCostId) => `${proFieldId(id)}Toggle`;

/** Formulário vazio, igual à V3 ao abrir (primeira impressora da lista, sem material). */
export function emptyValues(): FormValues {
  const v: FormValues = {
    customPrinterPower: "", customPrinterPrice: "",
    printerSelect: PRINTERS[0].id, kwhPrice: "",
    materialSelect: "", pricePerKg: "", customMaterialName: "",
    jobName: "", plateQty: "1", printHours: "", printMinutes: "", printGrams: "",
    marginPct: "", marginFixed: "", roundToggle: true,
    proMeliAdType: "premium", proMeliWeight: "", proMeliPct: "",
    proShopeeCustomPct: "", proShopeeCustomFixed: "",
    proMeliCustomPct: "", proMeliCustomFixed: "",
    // dados do orçamento para o cliente (não entram na conta)
    clientName: "", deliveryTime: "", validityDays: "", notes: "",
    // preço de venda escolhido pela pessoa (vazio = usa o sugerido)
    salePrice: "",
  };
  PRO_COSTS.forEach((c) => { v[proToggleId(c.id)] = false; v[proFieldId(c.id)] = ""; });
  return v;
}

const str = (v: FormValues, id: string) => String(v[id] ?? "");
const bool = (v: FormValues, id: string) => v[id] === true;

// ---------------------------------------------------------
// ENTRADA DE NÚMEROS (iguais à V3)
// ---------------------------------------------------------

/**
 * Campos de valor: a vírgula vira ponto e sobra um separador só. O ponto de
 * milhar é reconhecido ("1.500" e "1.500,00" são mil e quinhentos). Com
 * milhar = false (kWh e porcentagens), "1.234" sem vírgula continua decimal.
 */
export function sanitizeDecimal(raw: string, milhar = true): string {
  let value = String(raw).replace(/[^\d.,]/g, "");
  const comma = value.lastIndexOf(",");
  const dot = value.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    // com os dois, o último é o decimal: "1.500,00" ou "1,500.00"
    value = comma > dot ? value.replace(/\./g, "") : value.replace(/,/g, "");
  } else if (milhar && /^[1-9]\d{0,2}(\.\d{3})+$/.test(value)) {
    value = value.replace(/\./g, "");
  }
  value = value.replace(/,/g, ".");
  const first = value.indexOf(".");
  if (first >= 0) value = value.slice(0, first + 1) + value.slice(first + 1).replace(/\./g, "");
  return value;
}

/** Horas e minutos: só dígitos, com teto opcional (minutos até 59). */
export function sanitizeInteger(raw: string, maxValue?: number): string {
  let digitsOnly = String(raw).replace(/[^\d]/g, "");
  if (typeof maxValue === "number" && digitsOnly !== "" && Number(digitsOnly) > maxValue) {
    digitsOnly = String(maxValue);
  }
  return digitsOnly;
}

// ---------------------------------------------------------
// PEÇAS NA MESA: tempo e peso digitados são da mesa inteira; a conta é
// feita por peça (tempo e peso divididos). Com 1 peça, nada muda.
// ---------------------------------------------------------
export const PLATE_QTY_MAX = 999;

/** Quantas peças saem na mesma impressão. Vazio ou inválido conta como 1. */
export function getPlateQty(v: FormValues) {
  const n = parseInt(str(v, "plateQty"), 10);
  return n > 1 ? Math.min(n, PLATE_QTY_MAX) : 1;
}

// ---------------------------------------------------------
// IMPRESSORA, VALOR-HORA, DESGASTE
// ---------------------------------------------------------
export interface SelectedPrinter {
  id: string; name: string; power: number; avgPurchasePrice: number; avgLifespanHours: number; desc?: string;
}

export function getSelectedPrinter(v: FormValues): SelectedPrinter | null {
  if (str(v, "printerSelect") === CUSTOM_PRINTER_ID) {
    const power = parseFloat(str(v, "customPrinterPower")) || 0;
    if (power <= 0) return null;
    const price = parseFloat(str(v, "customPrinterPrice")) || 0;
    return {
      id: CUSTOM_PRINTER_ID,
      name: t("Outra impressora ({w}W)", { w: power }),
      power,
      avgPurchasePrice: price,
      avgLifespanHours: CUSTOM_PRINTER_LIFESPAN_HOURS,
    };
  }
  return PRINTERS.find((p) => p.id === str(v, "printerSelect")) || null;
}

export function getEffectiveHourlyRate(settings: StoreSettings) {
  const configured = parseFloat(settings.hourlyRate) || 0;
  return configured > 0
    ? { rate: configured, isDefault: false }
    : { rate: DEFAULT_HOURLY_RATE, isDefault: true };
}

/** (preço médio ÷ vida útil) × horas dessa impressão ÷ peças na mesa; null se não dá pra calcular. */
export function computeAutoWearValue(v: FormValues) {
  const printer = getSelectedPrinter(v);
  if (!printer || !(printer.avgPurchasePrice > 0)) return null;
  // os preços médios das impressoras da lista são em real; em outra moeda só vale o preço digitado em "Outra impressora"
  if (moedaAtual !== "BRL" && printer.id !== CUSTOM_PRINTER_ID) return null;

  const hours = parseInt(str(v, "printHours"), 10) || 0;
  const minutes = parseInt(str(v, "printMinutes"), 10) || 0;
  const totalHours = hours + minutes / 60;
  if (totalHours <= 0) return null;

  const qty = getPlateQty(v);
  const value = (printer.avgPurchasePrice / printer.avgLifespanHours) * totalHours / qty;
  return { printer, hours, minutes, qty, value };
}

// ---------------------------------------------------------
// IMPOSTO E BASE DAS TAXAS DE MARKETPLACE
// ---------------------------------------------------------

/** Custos que são % do preço final; as alíquotas somam e vão juntas no denominador. */
const PRICE_PCT_IDS: ProCostId[] = ["card", "commission", "fixed", "taxes"];

/** Soma digitada (sem teto) dos custos ligados que são % do preço. */
const pricePctSum = (v: FormValues, mode: Mode) => mode !== "profissional" ? 0
  : PRICE_PCT_IDS.reduce((sum, id) => sum + (bool(v, proToggleId(id)) ? Math.max(parseFloat(str(v, proFieldId(id))) || 0, 0) : 0), 0);

/** Com 99% ou mais do preço em custos, nenhum preço fecha a conta (soma a comissão do marketplace ligado). */
export function pctDemais(v: FormValues, mode: Mode, shopeeTier: ShopeeTier, meliTier: MeliTier) {
  if (mode !== "profissional") return false;
  const menor = (which: Marketplace, choice: ShopeeTier | MeliTier) =>
    bool(v, proToggleId(which)) ? Math.min(...getTiers(v, which, choice).map((x) => x.commissionPct)) : 0;
  return pricePctSum(v, mode) + menor("shopee", shopeeTier) + menor("meli", meliTier) >= 99;
}

/** Alíquota somada (0–0,99) do cartão, da comissão, dos custos fixos e dos impostos ligados no modo Profissional. */
export function getTaxRate(v: FormValues, mode: Mode) {
  return Math.min(pricePctSum(v, mode), 99) / 100;
}

/**
 * Valor em R$ (por peça) de um custo profissional digitado (sem Shopee/ML e sem os que são % do preço).
 * O tempo de preparo é da mesa inteira e se divide entre as peças; os demais
 * custos já são digitados por peça.
 */
function proCostValue(v: FormValues, cost: ProCost, rawValue: number, baseCost: number, hourlyRate: number, qty: number) {
  const wear = FAILURE.countsWear && bool(v, proToggleId("wear")) ? parseFloat(str(v, proFieldId("wear"))) || 0 : 0;
  return cost.unit === "percent" ? (baseCost + wear) * (rawValue / 100)
    : cost.unit === "laborMinutes" ? (hourlyRate / 60) * rawValue / qty
    : rawValue;
}

/**
 * Energia por peça, em kWh: potência × horas + aquecimento (um por mesa).
 * A potência digitada em "Outra impressora" vale como está, sem o fator dos
 * materiais quentes.
 */
function computeEnergyKwh(v: FormValues, printer: { id: string; power: number }, totalHours: number, qty: number) {
  if (totalHours <= 0) return 0;
  const hot = printer.id !== CUSTOM_PRINTER_ID && MATERIALS.some((m) => m.hot && m.id === str(v, "materialSelect"));
  return (printer.power / 1000) * (hot ? ENERGY.hotFactor : 1) * totalHours + ENERGY.heatUpKwh / qty;
}

/**
 * "Base" das fórmulas reversas de Shopee e Mercado Livre: custo material +
 * custos do grupo 1 + lucro + frete. Nunca inclui as taxas de marketplace;
 * o imposto vai pelo taxRate, no denominador.
 */
export function computeMarketplaceFeeBase(v: FormValues, mode: Mode, settings: StoreSettings) {
  const printer = getSelectedPrinter(v);
  if (!printer) return null;

  const qty = getPlateQty(v);
  const hours = parseInt(str(v, "printHours"), 10) || 0;
  const minutes = parseInt(str(v, "printMinutes"), 10) || 0;
  const totalHours = (hours + minutes / 60) / qty;
  const kwhPrice = parseFloat(str(v, "kwhPrice")) || 0;

  const filamentCost = ((parseFloat(str(v, "printGrams")) || 0) / qty / 1000) * (parseFloat(str(v, "pricePerKg")) || 0);
  const energyCost = computeEnergyKwh(v, printer, totalHours, qty) * kwhPrice;
  const baseCost = filamentCost + energyCost;

  const hourlyRate = getEffectiveHourlyRate(settings).rate;
  let group1Total = 0;
  let group2NonFeeTotal = 0;

  if (mode === "profissional") {
    PRO_COSTS.forEach((cost) => {
      if (cost.id === "shopee" || cost.id === "meli" || PRICE_PCT_IDS.includes(cost.id)) return;
      if (!bool(v, proToggleId(cost.id))) return;
      const rawValue = parseFloat(str(v, proFieldId(cost.id))) || 0;
      const value = proCostValue(v, cost, rawValue, baseCost, hourlyRate, qty);
      if (GROUP1_PRO_COST_IDS.includes(cost.id)) group1Total += value;
      else group2NonFeeTotal += value;
    });
  }

  const marginBase = baseCost + group1Total;
  const usingFixedMargin = str(v, "marginFixed").trim() !== "";
  const profit = usingFixedMargin
    ? parseFloat(str(v, "marginFixed")) || 0
    : marginBase * ((parseFloat(str(v, "marginPct")) || 0) / 100);

  return { base: marginBase + profit + group2NonFeeTotal, taxRate: getTaxRate(v, mode) };
}

// ---------------------------------------------------------
// TAXAS DE MARKETPLACE (Shopee e Mercado Livre)
// ---------------------------------------------------------
type FeeRate = { commissionPct: number; fixedFee: number };

/** (Base + taxa fixa) ÷ (1 − comissão − imposto); null se a conta for inválida. */
export function priceWithFee(base: number, rate: FeeRate, taxRate = 0) {
  const commission = Math.min(Math.max(rate.commissionPct, 0), 99.999);
  const denominator = 1 - commission / 100 - taxRate;
  if (denominator <= 0.01) return null;
  return (base + Math.max(rate.fixedFee, 0)) / denominator;
}

/**
 * Faixa do menor preço que cobre a base e as taxas dela mesma. Se uma faixa de
 * cima cobrar menos que a de baixo, o preço pode não caber em nenhuma das duas:
 * aí vale o começo da faixa de cima (minPrice).
 */
export function pickTier(tiers: FeeTier[], base: number, taxRate = 0) {
  for (const tier of tiers) {
    const price = priceWithFee(base, tier, taxRate);
    // em centavos: 79,996 já aparece como 80,00 e é da faixa de cima
    if (price === null || price > tier.max - 0.01) continue;
    return { tier, finalPrice: Math.max(price, tier.min), minPrice: price < tier.min ? tier.min : 0 };
  }
  return { tier: tiers[tiers.length - 1], finalPrice: base, minPrice: 0 };
}

const tierOfPrice = (tiers: FeeTier[], price: number) =>
  tiers.find((r) => price >= r.min && price < r.max) ?? tiers[tiers.length - 1];

export function getMeliAdTypeRate(v: FormValues) {
  const adType = str(v, "proMeliAdType") === "classico" ? "classico" : "premium";
  const chosen = parseFloat(str(v, "proMeliPct")) || 0; // guardada como a do Clássico
  const classico = chosen || Math.max(...MELI_CLASSICO_OPTIONS);
  return { adType, commissionPct: classico + (adType === "premium" ? MELI_PREMIUM_EXTRA : 0), chosen } as const;
}

/** Linha da tabela de envio: o peso escolhido, ou o da peça com a folga da embalagem. */
export function getMeliShipping(v: FormValues) {
  const chosenKg = parseFloat(str(v, "proMeliWeight")) || 0;
  const kg = chosenKg || ((parseFloat(str(v, "printGrams")) || 0) / getPlateQty(v) + MELI_PACKAGING_GRAMS) / 1000;
  const row = MELI_SHIPPING.find((r) => kg <= r.maxKg) ?? MELI_SHIPPING[MELI_SHIPPING.length - 1];
  return { ...row, chosen: chosenKg > 0 };
}

type Marketplace = "shopee" | "meli";

/** Faixas em vigor; "custom" vira uma faixa só, com o que a pessoa digitou. */
function getTiers(v: FormValues, which: Marketplace, choice: ShopeeTier | MeliTier): FeeTier[] {
  if (choice === "custom") {
    const prefix = which === "shopee" ? "proShopee" : "proMeli";
    return [{
      min: 0, max: Infinity,
      commissionPct: parseFloat(str(v, `${prefix}CustomPct`)) || 0,
      fixedFee: parseFloat(str(v, `${prefix}CustomFixed`)) || 0,
    }];
  }
  if (which === "shopee") return SHOPEE_TIERS;
  const { commissionPct } = getMeliAdTypeRate(v);
  const { fees } = getMeliShipping(v);
  // abaixo de R$ 19 o envio é no máximo metade do preço
  const half = fees[0] * 2;
  return [
    { min: 0, max: half, commissionPct: commissionPct + 50, fixedFee: 0 },
    ...fees.map((fixedFee, i) => ({
      min: i ? MELI_PRICE_STARTS[i] : half, max: MELI_PRICE_STARTS[i + 1] ?? Infinity, commissionPct, fixedFee,
    })),
  ];
}

function computeFee(which: Marketplace, v: FormValues, mode: Mode, settings: StoreSettings, choice: ShopeeTier | MeliTier) {
  const details = computeMarketplaceFeeBase(v, mode, settings);
  if (!details) return null;
  const { base, taxRate } = details;
  const { tier, finalPrice, minPrice } = pickTier(getTiers(v, which, choice), base, taxRate);
  const feeValue = minPrice
    ? minPrice * (tier.commissionPct / 100) + tier.fixedFee
    : Math.max(finalPrice - base - finalPrice * taxRate, 0);
  return { base, feeValue, tier, finalPrice, minPrice };
}

/** Taxa Shopee na faixa do preço (o preço final já desconta o imposto). */
export const computeShopeeFee = (v: FormValues, mode: Mode, settings: StoreSettings, tier: ShopeeTier) =>
  computeFee("shopee", v, mode, settings, tier);

export const computeMeliFee = (v: FormValues, mode: Mode, settings: StoreSettings, tier: MeliTier) =>
  computeFee("meli", v, mode, settings, tier);

// ---------------------------------------------------------
// VALIDAÇÃO
// ---------------------------------------------------------
export const printHoursTest = (v: string) => v !== "" && Number.isInteger(Number(v)) && Number(v) >= 0;
export const printMinutesTest = (v: string) => v !== "" && Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 59;

export interface Validation {
  /** ids dos campos inválidos, na ordem do formulário */
  invalid: string[];
  printTimeZero: boolean;
  marginInvalid: boolean;
  /** primeiro problema (id do campo), pra rolar a tela até ele */
  first: string | null;
}

/**
 * Mesmas regras da V3. "values" já precisa ter os valores das taxas de
 * marketplace e do desgaste resolvidos (ver resolveDerived).
 */
export function validateAll(v: FormValues, mode: Mode): Validation {
  const rules: { id: string; test: (x: string) => boolean }[] = [
    { id: "materialSelect", test: (x) => x !== "" },
    { id: "printHours", test: printHoursTest },
    { id: "printMinutes", test: printMinutesTest },
    { id: "printGrams", test: (x) => x !== "" && Number(x) > 0 },
    { id: "pricePerKg", test: (x) => x !== "" && Number(x) > 0 },
    { id: "kwhPrice", test: (x) => x !== "" && Number(x) > 0 },
  ];
  if (str(v, "materialSelect") === "outro") {
    rules.push({ id: "customMaterialName", test: (x) => x.trim().length > 0 });
  }
  if (str(v, "printerSelect") === CUSTOM_PRINTER_ID) {
    rules.unshift({ id: "customPrinterPower", test: (x) => x !== "" && Number(x) > 0 });
  }
  if (mode === "profissional") {
    const semConta = pricePctSum(v, mode) >= 99;
    PRO_COSTS.forEach((cost) => {
      if (!bool(v, proToggleId(cost.id))) return;
      rules.push({ id: proFieldId(cost.id), test: (x) => x !== "" && Number(x) > 0 && !(semConta && PRICE_PCT_IDS.includes(cost.id)) });
    });
  }

  const invalid = rules.filter(({ id, test }) => !test(str(v, id))).map(({ id }) => id);
  let first: string | null = invalid[0] ?? null;

  const printTimeZero = printHoursTest(str(v, "printHours")) && printMinutesTest(str(v, "printMinutes"))
    && Number(str(v, "printHours")) === 0 && Number(str(v, "printMinutes")) === 0;
  if (printTimeZero && !first) first = "printHours";

  const pctVal = str(v, "marginPct").trim();
  const fixedVal = str(v, "marginFixed").trim();
  const marginValid = (pctVal !== "" && Number(pctVal) >= 0) || (fixedVal !== "" && Number(fixedVal) >= 0);
  if (!marginValid && !first) first = "marginPct";

  return { invalid, printTimeZero, marginInvalid: !marginValid, first };
}

// ---------------------------------------------------------
// VALORES DERIVADOS (o que a V3 escrevia sozinha nos campos)
// ---------------------------------------------------------

/**
 * Preenche os campos que a V3 calculava sozinha e guardava com toFixed(2):
 * Taxa Shopee e Taxa Mercado Livre (sempre recalculadas a partir da faixa).
 * O desgaste é tratado no reducer do formulário, porque ele continua
 * editável à mão (ver form.ts).
 */
export function resolveDerived(v: FormValues, mode: Mode, settings: StoreSettings, shopeeTier: ShopeeTier, meliTier: MeliTier): FormValues {
  const out = { ...v };
  const shopee = computeShopeeFee(v, mode, settings, shopeeTier);
  out[proFieldId("shopee")] = shopee ? shopee.feeValue.toFixed(2) : "";
  const meli = computeMeliFee(v, mode, settings, meliTier);
  out[proFieldId("meli")] = meli ? meli.feeValue.toFixed(2) : "";
  return out;
}

// ---------------------------------------------------------
// ARREDONDAMENTO: o real fica e os centavos viram ",90" (desce no máximo 9 centavos)
// 6,78 -> 6,90 | 14,00 -> 14,90 | 9,97 -> 9,90
// ---------------------------------------------------------
export function roundTo90(value: number) {
  // arredonda pros centavos antes: 13,999 já aparece como 14,00 e vira 14,90
  return Math.floor(Math.round(value * 100) / 100) + 0.9;
}

// ---------------------------------------------------------
// CÁLCULO PRINCIPAL
// ---------------------------------------------------------
export interface ProCostLine extends ProCost {
  rawValue: number;
  value: number;
  hourlyRate: number;
  adType?: string;
}

export interface CalcResult {
  jobName: string;
  hasCustomName: boolean;
  /** horas por peça (com 1 peça na mesa, as da impressão) */
  totalHours: number;
  /** peças na mesa; hours, minutes e grams são da mesa inteira, como digitados */
  quantity: number;
  pieceMinutes: number; pieceGrams: number;
  /** preço final (por peça) × quantidade */
  plateTotal: number;
  printerName: string;
  materialName: string;
  hours: number; minutes: number; grams: number;
  filamentCost: number; energyCost: number; energyKwh: number; baseCost: number;
  proCosts: ProCostLine[]; proCostsTotal: number; totalCost: number;
  profit: number; calculatedPrice: number; finalPrice: number; roundingDiff: number;
  shouldRound: boolean; proMode: boolean;
  /** preço sugerido pela fórmula (igual a finalPrice quando não há preço próprio) */
  suggestedPrice: number;
  /** a pessoa digitou o próprio preço de venda: finalPrice é o dela e o lucro sai dele */
  customPrice: boolean;
  calculatedAt: Date;
}

/** Calcula o orçamento. Devolve null se algum dado obrigatório faltar. */
export function calculate(rawValues: FormValues, mode: Mode, settings: StoreSettings, shopeeTier: ShopeeTier, meliTier: MeliTier, now = new Date()): CalcResult | null {
  const v = resolveDerived(rawValues, mode, settings, shopeeTier, meliTier);
  if (validateAll(v, mode).first) return null;

  const proMode = mode === "profissional";
  const printer = getSelectedPrinter(v)!;
  const qty = getPlateQty(v);
  const hours = parseInt(str(v, "printHours"), 10) || 0;
  const minutes = parseInt(str(v, "printMinutes"), 10) || 0;
  // tempo e peso da mesa inteira, divididos pelas peças (com 1 peça, iguais)
  const totalHours = (hours + (minutes / 60)) / qty;
  // 1) filamento = (gramas / 1000) × preço por kg
  const grams = parseFloat(str(v, "printGrams")) || 0;
  const pieceGrams = grams / qty;
  const filamentCost = (pieceGrams / 1000) * (parseFloat(str(v, "pricePerKg")) || 0);
  const kwhPrice = parseFloat(str(v, "kwhPrice")) || 0;
  const shouldRound = bool(v, "roundToggle");

  // 2) energia (kWh) = (potência / 1000) × horas + aquecimento
  const energyKwh = computeEnergyKwh(v, printer, totalHours, qty);
  // 3) custo de energia = kWh × valor do kWh
  const energyCost = energyKwh * kwhPrice;
  // 4) custo material = filamento + energia
  const baseCost = filamentCost + energyCost;

  // 5) custos profissionais ligados; só o grupo 1 entra na base do lucro
  const proCosts: ProCostLine[] = [];
  let proCostsTotal = 0;
  let group1ProCostsTotal = 0;
  const hourlyRate = getEffectiveHourlyRate(settings).rate;

  if (proMode) {
    PRO_COSTS.forEach((cost) => {
      if (!bool(v, proToggleId(cost.id))) return;
      if (PRICE_PCT_IDS.includes(cost.id)) return; // calculado no fim, sobre o preço final
      const rawValue = parseFloat(str(v, proFieldId(cost.id))) || 0;
      const value = proCostValue(v, cost, rawValue, baseCost, hourlyRate, qty);
      proCostsTotal += value;
      if (GROUP1_PRO_COST_IDS.includes(cost.id)) group1ProCostsTotal += value;
      const extra = cost.id === "meli" ? { adType: str(v, "proMeliAdType") } : {};
      proCosts.push({ ...cost, rawValue, value, hourlyRate, ...extra });
    });
  }

  // 6) base da margem = custo material + grupo 1
  const marginBase = baseCost + group1ProCostsTotal;
  // 7) custo total = custo material + custos profissionais
  let totalCost = baseCost + proCostsTotal;

  // 8) lucro: valor fixo, ou % sobre a base da margem
  const usingFixedMargin = str(v, "marginFixed").trim() !== "";
  const profit = usingFixedMargin
    ? parseFloat(str(v, "marginFixed")) || 0
    : marginBase * ((parseFloat(str(v, "marginPct")) || 0) / 100);

  // 9) cartão, comissão, custos fixos e impostos: % sobre o preço final → preço = (tudo o mais) ÷ (1 − alíquota)
  const taxRate = proMode ? getTaxRate(v, mode) : 0;
  // começo da faixa de cima, quando o preço não cabe na de baixo (ver pickTier)
  const minPrice = !proMode ? 0
    : bool(v, proToggleId("shopee")) ? computeShopeeFee(v, mode, settings, shopeeTier)?.minPrice ?? 0
    : bool(v, proToggleId("meli")) ? computeMeliFee(v, mode, settings, meliTier)?.minPrice ?? 0
    : 0;
  if (taxRate > 0) {
    const beforeTaxes = totalCost + profit;
    const taxValue = Math.max(beforeTaxes / (1 - taxRate) - beforeTaxes, minPrice * taxRate);
    const on = PRO_COSTS.filter((c) => PRICE_PCT_IDS.includes(c.id) && bool(v, proToggleId(c.id)));
    const pctSum = on.reduce((sum, c) => sum + parseFloat(str(v, proFieldId(c.id))), 0);
    on.forEach((c) => {
      // sozinho, leva o valor inteiro: multiplicar por 1 fração mudaria a última casa em relação à V3
      const share = on.length > 1 ? parseFloat(str(v, proFieldId(c.id))) / pctSum : 1;
      proCosts.push({ ...c, rawValue: taxRate * 100 * share, value: taxValue * share, hourlyRate });
    });
    proCostsTotal += taxValue;
    totalCost += taxValue;
  }

  // 10) preço calculado = custo total + lucro
  const calculatedPrice = totalCost + profit;
  // 11) preço final, com o arredondamento para ",90" se ligado
  const price = Math.max(calculatedPrice, minPrice);
  const finalPrice = shouldRound ? roundTo90(price) : price;
  // 12) diferença do arredondamento
  const roundingDiff = finalPrice - calculatedPrice;

  const selectedMaterial = MATERIALS.find((m) => m.id === str(v, "materialSelect"))!;
  const materialName = selectedMaterial.id === "outro"
    ? (str(v, "customMaterialName").trim() || t("Outro (personalizado)"))
    : t(selectedMaterial.name);

  const base = {
    jobName: str(v, "jobName").trim() || t(DEFAULT_JOB_NAME),
    hasCustomName: str(v, "jobName").trim() !== "",
    totalHours,
    quantity: qty,
    pieceMinutes: totalHours * 60,
    pieceGrams,
    printerName: printer.name,
    materialName,
    hours, minutes, grams,
    filamentCost, energyCost, energyKwh, baseCost,
    shouldRound, proMode,
    calculatedAt: now,
  };

  // 13) preço de venda próprio: as taxas que incidem sobre o preço (Shopee,
  // Mercado Livre, cartão e imposto) são refeitas sobre ele, e o lucro é o que sobra
  const salePrice = parseFloat(str(v, "salePrice")) || 0;
  if (salePrice > 0) {
    const price = Math.round(salePrice * 100) / 100;
    const lines = proCosts.map((c) => {
      if (PRICE_PCT_IDS.includes(c.id)) return { ...c, value: price * (c.rawValue / 100) };
      if (c.id === "shopee") {
        const rate = tierOfPrice(getTiers(v, "shopee", shopeeTier), price);
        return { ...c, value: price * (rate.commissionPct / 100) + rate.fixedFee };
      }
      if (c.id === "meli") {
        const rate = tierOfPrice(getTiers(v, "meli", meliTier), price);
        return { ...c, value: price * (rate.commissionPct / 100) + rate.fixedFee };
      }
      return c;
    });
    const linesTotal = lines.reduce((sum, c) => sum + c.value, 0);
    const cost = baseCost + linesTotal;
    return {
      ...base,
      plateTotal: Math.round(price * qty * 100) / 100,
      proCosts: lines, proCostsTotal: linesTotal, totalCost: cost,
      profit: price - cost, calculatedPrice: price, finalPrice: price, roundingDiff: 0,
      suggestedPrice: finalPrice, customPrice: true,
    };
  }

  return {
    ...base,
    plateTotal: Math.round(finalPrice * qty * 100) / 100,
    proCosts, proCostsTotal, totalCost,
    profit, calculatedPrice, finalPrice, roundingDiff,
    suggestedPrice: finalPrice, customPrice: false,
  };
}

// ---------------------------------------------------------
// FORMATAÇÃO E TEXTO DO WHATSAPP
// ---------------------------------------------------------
/** Valor na moeda escolhida nas configurações (o nome ficou da época em que só havia o real). */
export const brl = (n: number, moeda: Moeda = moedaAtual) => n.toLocaleString("pt-BR", { style: "currency", currency: moeda });

/** "2h30", "0h45" */
export const formatPrintTime = (hours: number, minutes: number) => `${hours}h${String(minutes).padStart(2, "0")}`;

/** Tempo por peça, que pode ter fração de minuto: "9min", "1h 05min". */
export function formatDuration(totalMinutes: number) {
  const rounded = Math.round(totalMinutes);
  if (rounded < 1) return t("menos de 1min");
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}min` : `${m}min`;
}

/** Gramas com no máximo 1 casa: "6", "2,3". */
export const formatGrams = (g: number) => g.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
/** Quanto do preço de venda é lucro, ex.: "35%" ou "12,5%". */
export const lucroPct = (r: Pick<CalcResult, "profit" | "finalPrice">, casas = 1) =>
  `${((r.profit / r.finalPrice) * 100).toLocaleString("pt-BR", { maximumFractionDigits: casas })}%`;
/** "R$ 12,00 (35% do preço de venda)": lucro com o % para o orçamento completo (WhatsApp/Copiar e PDF). */
export const lucroComPct = (r: Pick<CalcResult, "profit" | "finalPrice">) =>
  `${brl(r.profit)} (${t("{pct} do preço de venda", { pct: lucroPct(r) })})`;

/** "20 peças" */
export const piecesLabel = (qty: number) => qty === 1 ? t("{n} peça", { n: qty }) : t("{n} peças", { n: qty });

/** Assinatura da loja: só o que estiver preenchido. */
export function buildStoreSignatureLine(settings: StoreSettings) {
  const parts = [settings.storeName, settings.city, settings.whatsapp, settings.instagram]
    .map((x) => (x || "").trim())
    .filter(Boolean);
  return parts.length ? `🏪 ${parts.join(" · ")}` : "";
}

/** O arredondamento mudou o preço em pelo menos um centavo? */
export const hasRounding = (r: Pick<CalcResult, "customPrice" | "roundingDiff">) => !r.customPrice && Math.abs(r.roundingDiff) >= 0.005;

/**
 * Mesmo texto da V3, linha por linha. Com várias peças na mesa, os custos
 * saem por peça e entram a quantidade e o total.
 */
export function buildWhatsAppText(r: CalcResult, settings: StoreSettings) {
  const timeLabel = `${r.hours}h ${String(r.minutes).padStart(2, "0")}min`;
  const plate = r.quantity > 1;

  const proLines = r.proMode
    ? r.proCosts.map((c) => {
        if (c.unit === "laborMinutes") {
          return plate
            ? `${c.emoji} ${t(c.label)}: ${brl(c.value)} (${t("{min}min de preparo da mesa × {taxa}/h ÷ {pecas}", { min: c.rawValue, taxa: brl(c.hourlyRate), pecas: piecesLabel(r.quantity) })})`
            : `${c.emoji} ${t(c.label)}: ${brl(c.value)} (${t("{min}min de preparo × {taxa}/h", { min: c.rawValue, taxa: brl(c.hourlyRate) })})`;
        }
        if (c.id === "meli") return `${c.emoji} ${t(c.label)}: ${brl(c.value)} (${t("anúncio {tipo}", { tipo: c.adType === "classico" ? t("Clássico") : t("Premium") })})`;
        return `${c.emoji} ${t(c.label)}: ${brl(c.value)}`;
      })
    : [];

  // só aparece quando o arredondamento mudou o preço
  const roundingLine = hasRounding(r) ? [`${r.roundingDiff < 0 ? "🔽" : "🔼"} ${t("Arredondamento")}: ${brl(r.roundingDiff)}`] : [];

  const lines = plate ? [
    `🧾 *${t("Orçamento")} — ${t(r.jobName)}*`,
    ``,
    `🖨️ ${t("Impressora")}: ${r.printerName}`,
    `🧵 ${t("Material")}: ${t(r.materialName)}`,
    `🔢 ${t("Peças na mesa")}: ${r.quantity}`,
    `⏱️ ${t("Tempo da mesa")}: ${timeLabel} (${t("{tempo} por peça", { tempo: formatDuration(r.pieceMinutes) })})`,
    `⚖️ ${t("Peso da mesa")}: ${formatGrams(r.grams)} g (${t("{peso} g por peça", { peso: formatGrams(r.pieceGrams) })})`,
    ``,
    `*${t("Custos por peça")}*`,
    `🧵 ${t("Filamento")}: ${brl(r.filamentCost)}`,
    `⚡ ${t("Energia")}: ${brl(r.energyCost)} (${r.energyKwh.toFixed(2).replace(".", ",")} kWh)`,
    ...proLines,
    `📦 ${t("Custo total")}: ${brl(r.totalCost)}`,
    `📈 ${t("Lucro")}: ${lucroComPct(r)}`,
    ...roundingLine,
    ``,
    `✅ *${t("Preço por peça")}: ${brl(r.finalPrice)}*`,
    `🧮 *${t("Total")} (${piecesLabel(r.quantity)}): ${brl(r.plateTotal)}*`,
  ] : [
    `🧾 *${t("Orçamento")} — ${t(r.jobName)}*`,
    ``,
    `🖨️ ${t("Impressora")}: ${r.printerName}`,
    `🧵 ${t("Material")}: ${t(r.materialName)}`,
    `⏱️ ${t("Tempo de impressão")}: ${timeLabel}`,
    ``,
    `*${t("Custos")}*`,
    `🧵 ${t("Filamento")}: ${brl(r.filamentCost)} (${t("{peso} g utilizados", { peso: r.grams.toLocaleString("pt-BR") })})`,
    `⚡ ${t("Energia")}: ${brl(r.energyCost)} (${t("{kwh} kWh consumidos", { kwh: r.energyKwh.toFixed(2).replace(".", ",") })})`,
    ...proLines,
    `📦 ${t("Custo total")}: ${brl(r.totalCost)}`,
    `📈 ${t("Lucro")}: ${lucroComPct(r)}`,
    ...roundingLine,
    ``,
    `✅ *${t("Preço final")}: ${brl(r.finalPrice)}*`,
  ];

  const signature = buildStoreSignatureLine(settings);
  if (signature) lines.push(``, signature);
  return lines.join("\n");
}

/** api.whatsapp.com direto (não wa.me): o redirecionamento do wa.me troca os emojis por "�". */
export const whatsAppHref = (r: CalcResult, settings: StoreSettings) =>
  `https://api.whatsapp.com/send?text=${encodeURIComponent(buildWhatsAppText(r, settings))}`;

// ---------------------------------------------------------
// PROGRESSO (o que falta preencher)
// ---------------------------------------------------------
export function getProgressItems(v: FormValues, mode: Mode) {
  const pctVal = str(v, "marginPct").trim();
  const fixedVal = str(v, "marginFixed").trim();
  const timeOk = printHoursTest(str(v, "printHours")) && printMinutesTest(str(v, "printMinutes"))
    && !(Number(str(v, "printHours")) === 0 && Number(str(v, "printMinutes")) === 0);
  const materialOk = str(v, "materialSelect") !== ""
    && (str(v, "materialSelect") !== "outro" || str(v, "customMaterialName").trim() !== "");

  return [
    { id: "printerSelect", label: t("Impressora"), done: !!getSelectedPrinter(v) },
    { id: "kwhPrice", label: t("Energia"), done: Number(str(v, "kwhPrice")) > 0 },
    { id: "materialSelect", label: t("Material"), done: materialOk },
    { id: "pricePerKg", label: t("Preço do filamento"), done: Number(str(v, "pricePerKg")) > 0 },
    { id: "printHours", label: t("Tempo"), done: timeOk },
    { id: "printGrams", label: t("Peso"), done: Number(str(v, "printGrams")) > 0 },
    { id: "marginPct", label: t("Margem"), done: (pctVal !== "" && Number(pctVal) >= 0) || (fixedVal !== "" && Number(fixedVal) >= 0) },
    ...(mode === "profissional"
      ? PRO_COSTS.filter((c) => bool(v, proToggleId(c.id))).map((c) => ({
          id: proFieldId(c.id), label: t(c.label), done: Number(str(v, proFieldId(c.id))) > 0,
        }))
      : []),
  ];
}
