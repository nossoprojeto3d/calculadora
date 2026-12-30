/* =========================================================
   ESTADO DO FORMULÁRIO
   Reducer com os mesmos comportamentos automáticos da V3:
   - material preenche o preço/kg (média do catálogo, ou 0.00 em "Outro");
   - margem em % e valor fixo se excluem;
   - desgaste recalcula sozinho quando muda impressora ou tempo (e continua
     editável à mão até uma dessas coisas mudar de novo);
   - Shopee e Mercado Livre: uma desliga a outra. A faixa acompanha o preço
     (ver pickTier em calc.ts).
   ========================================================= */

import { t } from "./i18n";
import type { Mesa } from "./fatiador";
import { CUSTOM_PRINTER_ID, KWH_REFERENCE, MATERIALS, PRINTERS, PRO_COSTS, RETIRED_PRINTERS, type ProCostId } from "./data";
import {
  PLATE_QTY_MAX, computeAutoWearValue, emptyValues, proFieldId, proToggleId, sanitizeDecimal, sanitizeInteger,
  type FormValues, type MeliTier, type Mode, type ShopeeTier, type StoreSettings, moedaAtiva } from "./calc";

export interface FormState {
  values: FormValues;
  mode: Mode;
  shopeeTier: ShopeeTier;
  meliTier: MeliTier;
  /** último valor que o desgaste preencheu sozinho */
  lastAutoWear: string | null;
  /** campos com erro visível (só aparecem depois de tocar em "Calcular") */
  errors: string[];
  /** aviso rápido pra tela mostrar (ex.: uma taxa de marketplace foi desligada) */
  notice: { text: string; at: number } | null;
}

/** Campos de valor que aceitam vírgula (data-decimal na V3). */
export const DECIMAL_FIELDS = new Set([
  "kwhPrice", "customPrinterPower", "customPrinterPrice", "pricePerKg", "salePrice", "printGrams", "marginPct", "marginFixed",
  "proShopeeCustomPct", "proShopeeCustomFixed", "proMeliCustomPct", "proMeliCustomFixed",
  ...PRO_COSTS.filter((c) => c.id !== "shopee" && c.id !== "meli").map((c) => proFieldId(c.id)),
]);

/** kWh e porcentagens: "1.234" é decimal, não mil duzentos e trinta e quatro. */
const SEM_MILHAR = new Set(["kwhPrice", "marginPct", "proFailure", "proCard", "proCommission", "proFixed", "proTaxes", "proShopeeCustomPct", "proMeliCustomPct"]);

/** Dígitos antes da vírgula: segura erro de digitação, que gerava preço de trilhões e quebrava a tela. */
const MAX_DIGITOS: Record<string, number> = { kwhPrice: 3, pricePerKg: 5, printGrams: 6, marginPct: 4, customPrinterPower: 5 };
const limitar = (value: string, digitos: number) => {
  const [inteiro, ...resto] = value.split(".");
  return [inteiro.slice(0, digitos), ...resto].join(".");
};

/** Campos que, ao mudar, fazem o desgaste ser recalculado. */
const WEAR_TRIGGERS = new Set(["printerSelect", "printHours", "printMinutes", "plateQty", "customPrinterPower", "customPrinterPrice"]);

export type FormAction =
  | { type: "set"; id: string; value: string | boolean }
  | { type: "toggle"; cost: ProCostId; on: boolean; settings: StoreSettings; costume?: string }
  | { type: "sliced"; plate: Mesa }
  | { type: "shopeeTier"; tier: ShopeeTier }
  | { type: "meliTier"; tier: MeliTier }
  | { type: "mode"; mode: Mode }
  | { type: "showErrors"; ids: string[] }
  | { type: "clear"; settings: StoreSettings }
  | { type: "applySettings"; settings: StoreSettings; onlyIfEmpty: boolean }
  | { type: "restore"; snapshot: SavedFormState; settings: StoreSettings }
  | { type: "example"; settings: StoreSettings };

/** Formato salvo em "Meus orçamentos" (igual ao captureFormState da V3). */
export interface SavedFormState {
  mode: Mode;
  values: FormValues;
  shopeeTier: ShopeeTier;
  meliTier: MeliTier;
}

/** Desgaste automático: mesmo comportamento do recalcAutoWear da V3. */
function recalcWear(values: FormValues, lastAutoWear: string | null) {
  const details = computeAutoWearValue(values);
  const id = proFieldId("wear");
  if (!details) {
    if (lastAutoWear !== null && values[id] === lastAutoWear) values[id] = "";
    return null;
  }
  values[id] = details.value.toFixed(2);
  return values[id] as string;
}

/** Impressora que saiu da lista vira "Outra impressora", já preenchida. */
function replaceRetired(values: FormValues): FormValues {
  const old = RETIRED_PRINTERS[String(values.printerSelect)];
  if (!old) return values;
  return { ...values, printerSelect: CUSTOM_PRINTER_ID, customPrinterPower: old.power, customPrinterPrice: moedaAtiva() === "BRL" ? old.price : "" };
}

/** Aplica as Configurações da loja nos campos (applyStoreSettingsToCalculator da V3). */
function applySettings(state: FormState, settings: StoreSettings, onlyIfEmpty: boolean): FormState {
  let s = state;
  const setIfAllowed = (id: string, value: string) => {
    if (!value) return;
    if (onlyIfEmpty && String(s.values[id] ?? "").trim() !== "") return;
    s = setField(s, id, value);
  };
  setIfAllowed("kwhPrice", settings.kwhPrice);
  setIfAllowed("marginPct", settings.marginPct);
  setIfAllowed(proFieldId("failure"), settings.failurePct);
  setIfAllowed("validityDays", settings.validityDays);

  // impressora padrão: só ao abrir e em "Novo orçamento", nunca no meio de um
  if (!onlyIfEmpty && settings.defaultPrinter && PRINTERS.some((p) => p.id === settings.defaultPrinter)) {
    s = setField(s, "printerSelect", settings.defaultPrinter);
  } else if (!onlyIfEmpty && RETIRED_PRINTERS[settings.defaultPrinter]) {
    // o que a pessoa já ajustou em "Outra impressora" vale mais que a estimativa
    const typed = Number(s.values.customPrinterPower) > 0;
    const values = { ...s.values, printerSelect: settings.defaultPrinter };
    s = { ...s, values: typed ? { ...values, printerSelect: CUSTOM_PRINTER_ID } : replaceRetired(values) };
  }
  s = setField(s, "roundToggle", settings.roundDefault !== false);
  return s;
}

/** Atualiza um campo com os efeitos colaterais da V3. */
function setField(state: FormState, id: string, raw: string | boolean): FormState {
  const values = { ...state.values };
  let value = raw;
  if (typeof value === "string") {
    if (DECIMAL_FIELDS.has(id)) value = limitar(sanitizeDecimal(value, !SEM_MILHAR.has(id)), MAX_DIGITOS[id] ?? 7);
    else if (id === "printHours") value = limitar(sanitizeInteger(value), 4);
    else if (id === "printMinutes") value = sanitizeInteger(value, 59);
    else if (id === "validityDays") value = sanitizeInteger(value, 365);
    else if (id === "plateQty") value = sanitizeInteger(value, PLATE_QTY_MAX);
  }
  values[id] = value;

  // margem: preencher um dos dois limpa o outro
  if (id === "marginPct" && String(value).trim() !== "") values.marginFixed = "";
  if (id === "marginFixed" && String(value).trim() !== "") values.marginPct = "";

  // material: preenche o preço/kg com a média do catálogo (que é em real; em dólar ou euro a pessoa digita o preço)
  if (id === "materialSelect" && moedaAtiva() === "BRL") {
    const material = MATERIALS.find((m) => m.id === value);
    if (material) {
      if (material.id === "outro") values.pricePerKg = "0.00";
      else {
        values.customMaterialName = "";
        values.pricePerKg = (material.pricePerKg as number).toFixed(2);
      }
    }
  }

  let lastAutoWear = state.lastAutoWear;
  if (WEAR_TRIGGERS.has(id)) lastAutoWear = recalcWear(values, lastAutoWear);

  // o erro do campo some assim que a pessoa mexe nele
  const cleared = new Set([id]);
  if (id === "printHours" || id === "printMinutes") { cleared.add("printTime"); }
  if (id === "marginPct" || id === "marginFixed") { cleared.add("margin"); cleared.add("marginPct"); }
  if (id === "customPrinterPrice") cleared.add("customPrinterPower");
  const errors = state.errors.some((e) => cleared.has(e)) ? state.errors.filter((e) => !cleared.has(e)) : state.errors;

  return { ...state, values, lastAutoWear, errors };
}

/** Tempo e peso do arquivo fatiado. O peso dele já soma todas as cores e a purga. */
function applySliced(state: FormState, plate: Mesa): FormState {
  // minutos sempre pra cima: 25min16s conta 26
  const minutes = Math.ceil(plate.segundos / 60);
  let s = setField(state, "printHours", String(Math.floor(minutes / 60)));
  s = setField(s, "printMinutes", String(minutes % 60));
  return plate.gramas ? setField(s, "printGrams", plate.gramas.toFixed(2)) : s;
}

/** Orçamento salvo em 23/12/2026 com várias cores: vira um peso só, ao preço médio delas (mesmo custo). */
function mergeColors(values: FormValues): FormValues {
  const { extraFilaments, purgeGrams, ...rest } = values;
  let extras: { g?: string; kg?: string }[] = [];
  try { extras = JSON.parse(String(extraFilaments || "[]")); } catch { /* lista estragada: fica só a cor principal */ }
  if (!Array.isArray(extras) || !extras.length) return rest;
  const main = Number(rest.pricePerKg) || 0;
  const all = [{ g: Number(rest.printGrams) || 0, kg: main }, ...extras.map((x) => ({ g: Number(x?.g) || 0, kg: Number(x?.kg) || main }))];
  const used = all.reduce((sum, c) => sum + c.g, 0);
  if (!used) return rest;
  const average = all.reduce((sum, c) => sum + c.g * c.kg, 0) / used;
  return { ...rest, printGrams: (used + (Number(purgeGrams) || 0)).toFixed(2), pricePerKg: average.toFixed(2) };
}

/** Liga/desliga um custo profissional (bindProCostEvents + exclusividade das taxas). */
function toggleCost(state: FormState, cost: ProCostId, on: boolean, settings: StoreSettings, costume?: string): FormState {
  let s: FormState = { ...state, values: { ...state.values, [proToggleId(cost)]: on } };
  const fieldId = proFieldId(cost);

  if (!on) {
    s.values[fieldId] = "";
    s.errors = s.errors.filter((e) => e !== fieldId);
    return s;
  }

  // já vem com o valor que a pessoa costuma usar
  if (costume && !String(s.values[fieldId] ?? "").trim()) s = setField(s, fieldId, costume);

  if (cost === "wear") s.lastAutoWear = recalcWear(s.values, s.lastAutoWear);

  if (cost === "shopee" || cost === "meli") {
    const other: ProCostId = cost === "shopee" ? "meli" : "shopee";
    if (s.values[proToggleId(other)] === true) {
      s.values[proToggleId(other)] = false;
      s.values[proFieldId(other)] = "";
      s.errors = s.errors.filter((e) => e !== proFieldId(other));
      s.notice = {
        text: t("{taxa} desligada: só dá pra usar uma taxa de marketplace por vez.", { taxa: other === "meli" ? t("Taxa Mercado Livre") : t("Taxa Shopee") }),
        at: Date.now(),
      };
    }
  }
  return s;
}

export function initialFormState(settings: StoreSettings, mode: Mode, customPrinter: { power?: string; price?: string }): FormState {
  const values = emptyValues();
  if (customPrinter.power) values.customPrinterPower = customPrinter.power;
  if (customPrinter.price) values.customPrinterPrice = customPrinter.price;
  const base: FormState = { values, mode, shopeeTier: null, meliTier: null, lastAutoWear: null, errors: [], notice: null };
  return applySettings(base, settings, false);
}

export function formReducer(state: FormState, action: FormAction): FormState {
  switch (action.type) {
    case "set":
      return setField(state, action.id, action.value);

    case "toggle":
      return toggleCost(state, action.cost, action.on, action.settings, action.costume);

    case "sliced":
      return applySliced(state, action.plate);

    case "shopeeTier":
      return { ...state, shopeeTier: action.tier };

    case "meliTier":
      return { ...state, meliTier: action.tier };

    case "mode":
      return { ...state, mode: action.mode };

    case "showErrors":
      return { ...state, errors: action.ids };

    case "applySettings":
      return applySettings(state, action.settings, action.onlyIfEmpty);

    case "clear": {
      // "Novo orçamento": tudo vazio, mas a "Outra impressora" e o modo ficam
      const values = emptyValues();
      values.customPrinterPower = state.values.customPrinterPower;
      values.customPrinterPrice = state.values.customPrinterPrice;
      const cleared: FormState = { ...state, values, shopeeTier: null, meliTier: null, lastAutoWear: null, errors: [] };
      return applySettings(cleared, action.settings, false);
    }

    case "restore": {
      const snap = action.snapshot;
      // orçamento salvo antes de existirem a categoria do ML, o cartão, a comissão e os custos fixos: não herda os do formulário aberto
      let values: FormValues = { ...emptyValues(), ...state.values, proMeliPct: "", proCardToggle: false, proCard: "", proCommissionToggle: false, proCommission: "", proFixedToggle: false, proFixed: "" };
      // valores salvos por cima; as taxas de marketplace sempre se recalculam pela faixa
      Object.entries(snap.values || {}).forEach(([id, val]) => {
        if (id === proFieldId("shopee") || id === proFieldId("meli")) return;
        values[id] = val;
      });
      values = mergeColors(values);
      if (!PRINTERS.some((p) => p.id === values.printerSelect)) values = replaceRetired(values);
      const auto = computeAutoWearValue(values);
      const lastAutoWear = auto && values[proFieldId("wear")] === auto.value.toFixed(2) ? auto.value.toFixed(2) : null;
      const next: FormState = {
        ...state,
        values,
        mode: snap.mode === "profissional" ? "profissional" : snap.mode === "basico" ? "basico" : state.mode,
        // orçamentos antigos guardavam a faixa escolhida à mão: agora ela vem do preço
        shopeeTier: snap.shopeeTier === "custom" ? "custom" : null,
        meliTier: snap.meliTier === "custom" ? "custom" : null,
        lastAutoWear,
        errors: [],
      };
      return next;
    }

    case "example": {
      // mesmo exemplo da V3: mantém impressora, kWh e margem se já houver
      const v = state.values;
      const keepPrinter = v.printerSelect && (v.printerSelect !== "custom" || Number(v.customPrinterPower) > 0);
      let s = state;
      const set = (id: string, value: string | boolean) => { s = setField(s, id, value); };
      set("printerSelect", keepPrinter ? String(v.printerSelect) : "a1-combo");
      set("materialSelect", "pla-basic");
      set("pricePerKg", "109.90");
      set("kwhPrice", String(v.kwhPrice || "").trim() || KWH_REFERENCE);
      set("jobName", t("Suporte de celular"));
      set("plateQty", "1");
      set("printHours", "2");
      set("printMinutes", "30");
      set("printGrams", "45");
      set("salePrice", "");
      const margin = String(v.marginPct || "").trim() || (String(v.marginFixed || "").trim() ? "" : "100");
      if (margin) set("marginPct", margin);
      // dados para o cliente (só nos campos vazios), pra mostrar o orçamento do cliente completo
      const setIfEmpty = (id: string, value: string) => { if (!String(v[id] ?? "").trim()) set(id, value); };
      setIfEmpty("clientName", "Maria");
      setIfEmpty("deliveryTime", t("5 dias úteis"));
      setIfEmpty("notes", t("Cor preta, pagamento no Pix."));
      return { ...s, errors: [] };
    }
  }
}
