// Compara o motor novo com os resultados da V3 (v3-results.json), cenário a
// cenário: validade, todos os valores do orçamento e o link do WhatsApp.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { brl, calculate, defaultStoreSettings, whatsAppHref, type StoreSettings } from "../../src/lib/calc";
import { formReducer, initialFormState, type FormAction, type FormState } from "../../src/lib/form";
import { comPotenciasV3, finalV3 } from "../potencias-v3";

const dir = new URL("./", import.meta.url);
const scenarios = JSON.parse(readFileSync(new URL("scenarios.json", dir), "utf8"));
const v3Path = new URL("v3-results.json", dir);
const v3 = existsSync(v3Path) ? JSON.parse(readFileSync(v3Path, "utf8")) : [];

function runNew(sc: { settings: StoreSettings | null; actions: any[] }) {
  const settings = { ...defaultStoreSettings(), ...(sc.settings || {}) };
  let state: FormState = initialFormState(settings, "basico", {});
  const d = (a: FormAction) => { state = formReducer(state, a); };
  for (const a of sc.actions) {
    if (a.t === "mode") d({ type: "mode", mode: a.mode });
    else if (a.t === "set") d({ type: "set", id: a.id, value: a.v });
    else if (a.t === "toggle") d({ type: "toggle", cost: a.cost, on: a.on, settings });
    else if (a.t === "shopeeTier") d({ type: "shopeeTier", tier: a.tier === "custom" ? "custom" : null });
    else if (a.t === "meliTier") d({ type: "meliTier", tier: a.tier === "custom" ? "custom" : null });
  }
  const r = calculate(state.values, state.mode, settings, state.shopeeTier, state.meliTier);
  // a V3 mostrava custos e lucro de antes do arredondamento
  const semArred = calculate({ ...state.values, roundToggle: false }, state.mode, settings, state.shopeeTier, state.meliTier);
  return { state, r, semArred, href: semArred ? whatsAppHref(semArred, settings) : null };
}

describe.skipIf(!v3.length)("paridade com a V3", () => {
  it(`${v3.length} cenários dão exatamente o mesmo resultado`, () => {
    const diffs: string[] = [];
    let validCount = 0;
    for (const old of v3) {
      const sc = scenarios[old.n];
      const { state, r, semArred, href } = comPotenciasV3(() => runNew(sc));
      const tag = `cenário ${old.n}`;
      if (!!r !== old.valid) { diffs.push(`${tag}: validade V3=${old.valid} (${old.firstInvalid}) nova=${!!r}`); continue; }
      if (!r || !semArred) continue;
      // as taxas prontas mudaram em 23/12/2026 (tabela oficial): só a personalizada é comparável com a V3
      if (r.proCosts.some((c) => (c.id === "shopee" && state.shopeeTier !== "custom") || (c.id === "meli" && state.meliTier !== "custom"))) continue;
      validCount++;
      // a V3 arredondava para ,99; aqui é ,90 (29/12/2026)
      const v3Final = finalV3(old.result);
      if (r.finalPrice !== v3Final) diffs.push(`${tag}: finalPrice V3 com ,90=${v3Final} nova=${r.finalPrice}`);
      const keys = ["calculatedPrice", "totalCost", "profit", "filamentCost", "energyCost",
        "energyKwh", "baseCost", "proCostsTotal", "totalHours", "grams", "hours", "minutes", "jobName", "materialName",
        "printerName", "hasCustomName", "proMode"] as const;
      for (const k of keys) {
        if ((semArred as any)[k] !== old.result[k]) diffs.push(`${tag}: ${k} V3=${old.result[k]} nova=${(semArred as any)[k]}`);
      }
      if (r.shouldRound !== old.result.shouldRound) diffs.push(`${tag}: arredondamento diferente`);
      const newCosts = semArred.proCosts.map((c) => ({ id: c.id, rawValue: c.rawValue, value: c.value, adType: c.adType }));
      if (JSON.stringify(newCosts) !== JSON.stringify(old.result.proCosts)) {
        diffs.push(`${tag}: custos PRO\n  V3  =${JSON.stringify(old.result.proCosts)}\n  nova=${JSON.stringify(newCosts)}`);
      }
      // o "(35% do preço de venda)" ao lado do lucro é novo: a V3 não tinha
      const hrefSemPct = decodeURIComponent(href!).replace(/ \(-?[\d.,]+% do preço de venda\)/, "");
      if (hrefSemPct !== decodeURIComponent(old.href).replace(`Preço final: ${brl(old.result.finalPrice)}`, `Preço final: ${brl(semArred.finalPrice)}`)) diffs.push(`${tag}: texto do WhatsApp diferente`);
    }
    expect(diffs.slice(0, 15).join("\n")).toBe("");
    expect(validCount).toBeGreaterThan(v3.length * 0.3);
  });
});
