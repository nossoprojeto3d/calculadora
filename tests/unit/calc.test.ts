// Testes do motor de cálculo. Rodam no GitHub Actions antes de publicar.
// "v3-amostra.json" guarda cenários e resultados gravados da V3 original
// (gerados por tests/parity); o motor novo precisa dar exatamente o mesmo.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { brl, calculate, getMeliShipping, lucroComPct, defaultStoreSettings, moedaAtiva, pickTier, pctDemais, proFieldId, getMeliAdTypeRate, sanitizeDecimal, simboloMoeda, roundTo90, usarMoeda, whatsAppHref, type StoreSettings } from "../../src/lib/calc";
import { formReducer, initialFormState, type FormAction, type FormState } from "../../src/lib/form";
import { comPotenciasV3, finalV3 } from "../potencias-v3";
import { MELI_PRICE_STARTS, MELI_SHIPPING, MELI_WEIGHT_OPTIONS, PRINTERS, PRO_COSTS, RETIRED_PRINTERS } from "../../src/lib/data";
import { buildClientWhatsAppText, getClientDetails, mascararWhatsApp } from "../../src/lib/cliente";

const amostra: { scenario: { settings: StoreSettings | null; actions: any[] }; v3: any }[] =
  JSON.parse(readFileSync(new URL("./v3-amostra.json", import.meta.url), "utf8"));

function run(sc: { settings: StoreSettings | null; actions: any[] }) {
  const settings = { ...defaultStoreSettings(), ...(sc.settings || {}) };
  let state: FormState = initialFormState(settings, "basico", {});
  const d = (a: FormAction) => { state = formReducer(state, a); };
  for (const a of sc.actions) {
    if (a.t === "mode") d({ type: "mode", mode: a.mode });
    else if (a.t === "set") d({ type: "set", id: a.id, value: a.v });
    else if (a.t === "toggle") d({ type: "toggle", cost: a.cost, on: a.on, settings });
    // só "custom" continua existindo: as faixas prontas agora vêm do preço
    else if (a.t === "shopeeTier") d({ type: "shopeeTier", tier: a.tier === "custom" ? "custom" : null });
    else if (a.t === "meliTier") d({ type: "meliTier", tier: a.tier === "custom" ? "custom" : null });
  }
  const r = calculate(state.values, state.mode, settings, state.shopeeTier, state.meliTier);
  // a V3 mostrava custos e lucro de antes do arredondamento
  const semArred = calculate({ ...state.values, roundToggle: false }, state.mode, settings, state.shopeeTier, state.meliTier);
  return { r, semArred, href: semArred ? whatsAppHref(semArred, settings) : null };
}

describe("motor de cálculo", () => {
  it("energia usa o consumo médio com 50% de folga", () => {
    // consumo médio em PLA (W); as fontes estão no CLAUDE.md
    const medias: Record<string, number> = {
      "a1-combo": 95,
      "a1": 95,
      "a1-mini": 80,
      "a2l": 145,
      "p1p": 110,
      "p1s": 105,
      "p2s": 200,
      "x1-carbon": 105,
      "x2d": 250,
      "h2s": 200,
      "h2d": 197,
      "h2c": 200,
      "cr-k1c": 144,
      "cr-k1-max": 175,
      "cr-k2-plus": 249,
      "cr-sparkx-i7": 130,
      "el-centauri": 160,
      "el-centauri2": 123,
      "pr-mk4s": 80,
      "pr-core-one": 90,
      "ac-kobra3": 205,
      "ac-kobra-s1": 180,
      "ac-kobra-x": 125,
      "ff-ad5m": 130,
      "ff-ad5x": 115,
      "sm-u1": 151,
    };
    for (const p of PRINTERS) expect(p.power, p.id).toBe(Math.ceil((medias[p.id] * 1.5) / 5) * 5);
    // o texto da lista mostra a mesma potência que entra na conta
    for (const p of PRINTERS) expect(p.desc.startsWith(`${p.power}W`), p.id).toBe(true);
  });

  it("arredonda os centavos para ,90 sem mudar o real", () => {
    expect(roundTo90(6.78)).toBe(6.9);
    expect(roundTo90(14)).toBe(14.9);
    expect(roundTo90(9.97)).toBe(9.9);
    expect(roundTo90(0.3)).toBe(0.9);
    expect(roundTo90(13.999)).toBe(14.9);
  });

  it("número absurdo é cortado ao digitar, para não gerar preço de trilhões", () => {
    const s = initialFormState(defaultStoreSettings(), "basico", {});
    const digitar = (id: string, value: string) => formReducer(s, { type: "set", id, value }).values[id];
    expect(digitar("kwhPrice", "99999999999")).toBe("999");
    expect(digitar("pricePerKg", "99999999,90")).toBe("99999.90");
    expect(digitar("printHours", "999999")).toBe("9999");
    // peças grandes de verdade continuam valendo
    expect(digitar("printGrams", "900000")).toBe("900000");
  });

  it("aceita vírgula e ponto de milhar nos valores", () => {
    const casos: [string, string][] = [
      ["109,90", "109.90"], ["109.90", "109.90"], ["1,5", "1.5"], ["1.5", "1.5"], ["0.850", "0.850"], ["1,500", "1.500"],
      ["1.500", "1500"], ["12.000", "12000"], ["1.234.567", "1234567"], ["1.234,5", "1234.5"], ["1.500,00", "1500.00"],
      ["1,500.00", "1500.00"], ["R$ 3.000", "3000"], ["abc12,3,4", "12.34"], ["", ""],
    ];
    for (const [digitado, valor] of casos) expect(sanitizeDecimal(digitado), digitado).toBe(valor);
    // kWh e porcentagens não têm milhar
    expect(sanitizeDecimal("1.234", false)).toBe("1.234");
    const s = formReducer(initialFormState(defaultStoreSettings(), "basico", {}), { type: "set", id: "kwhPrice", value: "1.234" });
    expect(s.values.kwhPrice).toBe("1.234");
    for (const id of ["printGrams", "customPrinterPrice", "customPrinterPower", "pricePerKg"]) {
      expect(formReducer(s, { type: "set", id, value: "1.500" }).values[id], id).toBe("1500");
    }
  });

  it("lucro no orçamento completo mostra o % do preço de venda", () => {
    expect(lucroComPct({ profit: 35, finalPrice: 100 })).toBe(`${brl(35)} (35% do preço de venda)`);
    expect(lucroComPct({ profit: 5.42, finalPrice: 9 })).toBe(`${brl(5.42)} (60,2% do preço de venda)`);
    expect(lucroComPct({ profit: -5, finalPrice: 50 })).toBe(`${brl(-5)} (-10% do preço de venda)`);
  });

  // as taxas prontas de Shopee e Mercado Livre mudaram em 23/12/2026: aqui ficam os
  // cenários sem elas; as taxas novas são conferidas em "taxas de marketplace"
  const iguais = amostra.filter(({ scenario: { actions } }) => ["shopee", "meli"].every((c) =>
    !actions.some((a) => a.t === "toggle" && a.cost === c && a.on) || actions.some((a) => a.t === `${c}Tier` && a.tier === "custom")));

  it(`${iguais.length} cenários dão o mesmo resultado da V3`, () => {
    expect(iguais.length).toBeGreaterThan(80);
    for (const { scenario, v3 } of iguais) {
      const { r, semArred, href } = comPotenciasV3(() => run(scenario));
      expect(!!r).toBe(v3.valid);
      if (!r || !semArred) continue;
      expect(r.finalPrice).toBe(finalV3(v3.result));
      expect(r.calculatedPrice).toBe(v3.result.calculatedPrice);
      expect(semArred.totalCost).toBe(v3.result.totalCost);
      expect(semArred.profit).toBe(v3.result.profit);
      expect(semArred.proCosts.map((c) => ({ id: c.id, rawValue: c.rawValue, value: c.value, adType: c.adType })))
        .toEqual(v3.result.proCosts.map((c: any) => ({ ...c, adType: c.adType ?? undefined })));
      // diferenças da V3: o ,90 no lugar do ,99 (29/12/2026), o lucro leva o % do preço e já inclui o arredondamento (29/12/2026)
      const lucroV3 = encodeURIComponent(`📈 Lucro: ${brl(semArred.profit)}\n`);
      expect(v3.href).toContain(lucroV3);
      expect(href).toBe(v3.href.replace(lucroV3, encodeURIComponent(`📈 Lucro: ${lucroComPct(semArred)}\n`))
        .replace(encodeURIComponent(`Preço final: ${brl(v3.result.finalPrice)}`), encodeURIComponent(`Preço final: ${brl(semArred.finalPrice)}`)));
    }
  });
});

describe("orçamento para o cliente", () => {
  const settings = { ...defaultStoreSettings(), storeName: "Ateliê Camadas", city: "Goiânia/GO" };
  const base = { ...amostra.find((a) => a.v3.valid)!.scenario };
  const { r } = run(base);

  it("mostra só preço e dados do cliente, nunca custos ou lucro", () => {
    const at = new Date(2026, 9, 7, 10, 0);
    const d = getClientDetails({ clientName: " Maria ", deliveryTime: "5 dias", validityDays: "7", notes: "" }, at);
    const text = buildClientWhatsAppText({ ...r!, calculatedAt: at }, d, settings);
    expect(text.split("\n")[0]).toBe("Olá, Maria! Segue o orçamento 😊");
    expect(text).toContain("⏳ Válido até 14/10/2026");
    expect(text).toContain("🏪 Ateliê Camadas · Goiânia/GO");
    expect(text).not.toMatch(/Custo|Lucro|Energia|Filamento:|Taxa|Impostos/);
  });

  it("sem validade e sem nome, sai neutro", () => {
    const d = getClientDetails({ clientName: "", deliveryTime: "", validityDays: "", notes: "" }, new Date());
    const text = buildClientWhatsAppText(r!, d, defaultStoreSettings());
    expect(text.split("\n")[0]).toBe("Olá! Segue o orçamento 😊");
    expect(text).not.toContain("Válido");
    expect(text).not.toContain("🏪");
  });
});

describe("energia", () => {
  const settings = defaultStoreSettings();
  const kwh = (printer: string, material: string, hours = "10", extra: [string, string][] = []) => {
    let s: FormState = initialFormState(settings, "basico", {});
    const campos: [string, string][] = [["printerSelect", printer], ["kwhPrice", "1.10"], ["materialSelect", material], ["pricePerKg", "100"],
      ["printHours", hours], ["printMinutes", "0"], ["printGrams", "50"], ["marginPct", "100"], ...extra];
    for (const [id, value] of campos) s = formReducer(s, { type: "set", id, value });
    return calculate(s.values, s.mode, settings, null, null)!.energyKwh;
  };

  it("PLA e PETG: potência × horas + 0,1 kWh de aquecimento", () => {
    expect(kwh("a1-combo", "pla-basic")).toBeCloseTo(0.145 * 10 + 0.1, 10);
    expect(kwh("a1-combo", "petg-basic")).toBeCloseTo(0.145 * 10 + 0.1, 10);
  });

  it("ABS, ASA, PC e nylon: mais 50%, e cobrem o gasto informado pelo fabricante", () => {
    for (const m of ["abs", "asa", "pc", "pa-nylon"]) expect(kwh("a1-combo", m), m).toBeCloseTo(0.145 * 1.5 * 10 + 0.1, 10);
    expect(kwh("x2d", "pc")).toBeGreaterThan(5.5); // 550 W
    expect(kwh("h2d", "pc")).toBeGreaterThan(3.95); // 395 W
    expect(kwh("pr-mk4s", "abs")).toBeGreaterThan(1.2); // 120 W
    expect(kwh("pr-core-one", "abs")).toBeGreaterThan(1.1); // 110 W
  });

  it("Outra impressora: a potência digitada vale como está", () => {
    expect(kwh("custom", "abs", "10", [["customPrinterPower", "200"]])).toBeCloseTo(0.2 * 10 + 0.1, 10);
  });
});

describe("impressoras que saíram da lista", () => {
  const settings = defaultStoreSettings();
  const salvo = (printer: string) => ({ mode: "basico" as const, shopeeTier: null, meliTier: null, values: {
    ...initialFormState(settings, "basico", {}).values, printerSelect: printer, kwhPrice: "1.10", materialSelect: "pla-basic", pricePerKg: "100",
    printHours: "10", printMinutes: "0", printGrams: "50", marginPct: "100" } });

  it("orçamento salvo abre como Outra impressora, com a potência preenchida", () => {
    for (const [id, old] of Object.entries(RETIRED_PRINTERS)) {
      const s = formReducer(initialFormState(settings, "basico", {}), { type: "restore", snapshot: salvo(id), settings });
      expect(s.values.printerSelect, id).toBe("custom");
      const r = calculate(s.values, s.mode, settings, null, null)!;
      expect(r.energyKwh, id).toBeCloseTo((Number(old.power) / 1000) * 10 + 0.1, 10);
    }
  });

  it("impressora padrão também, sem apagar a potência que a pessoa já digitou", () => {
    const loja = { ...settings, defaultPrinter: "cr-ender3-v3-se" };
    expect(initialFormState(loja, "basico", {}).values).toMatchObject({ printerSelect: "custom", customPrinterPower: "205", customPrinterPrice: "1500" });
    expect(initialFormState(loja, "basico", { power: "130" }).values).toMatchObject({ printerSelect: "custom", customPrinterPower: "130" });
  });
});

describe("peças na mesa", () => {
  const settings = { ...defaultStoreSettings(), hourlyRate: "30" };
  function plate(qty: string, extra: FormAction[] = [], mode: "basico" | "profissional" = "basico") {
    let state: FormState = initialFormState(settings, mode, {});
    const d = (a: FormAction) => { state = formReducer(state, a); };
    d({ type: "set", id: "printerSelect", value: "a1-combo" });
    d({ type: "set", id: "kwhPrice", value: "0.85" });
    d({ type: "set", id: "materialSelect", value: "pla-basic" });
    d({ type: "set", id: "printHours", value: "5" });
    d({ type: "set", id: "printMinutes", value: "0" });
    d({ type: "set", id: "printGrams", value: "120" });
    d({ type: "set", id: "marginPct", value: "100" });
    d({ type: "set", id: "plateQty", value: qty });
    extra.forEach(d);
    return { r: calculate(state.values, state.mode, settings, state.shopeeTier, state.meliTier)!, state };
  }
  const piece = (extra: FormAction[] = [], mode: "basico" | "profissional" = "basico") => {
    // a mesma peça calculada sozinha: 1/20 do tempo (15 min) e do peso (6 g)
    let state: FormState = initialFormState(settings, mode, {});
    const d = (a: FormAction) => { state = formReducer(state, a); };
    d({ type: "set", id: "printerSelect", value: "a1-combo" });
    d({ type: "set", id: "kwhPrice", value: "0.85" });
    d({ type: "set", id: "materialSelect", value: "pla-basic" });
    d({ type: "set", id: "printHours", value: "0" });
    d({ type: "set", id: "printMinutes", value: "15" });
    d({ type: "set", id: "printGrams", value: "6" });
    d({ type: "set", id: "marginPct", value: "100" });
    extra.forEach(d);
    return calculate(state.values, state.mode, settings, state.shopeeTier, state.meliTier)!;
  };

  it("vazio ou 1 é igual ao cálculo de sempre", () => {
    expect(plate("").r.finalPrice).toBe(plate("1").r.finalPrice);
    expect(plate("1").r.quantity).toBe(1);
    expect(whatsAppHref(plate("1").r, settings)).not.toContain(encodeURIComponent("por peça"));
  });

  it("20 peças: cada uma custa 1/20 da mesa, e o total é preço × 20", () => {
    const { r } = plate("20");
    const one = piece();
    expect(r.quantity).toBe(20);
    expect(r.filamentCost).toBeCloseTo(one.filamentCost, 10);
    // o aquecimento é um por mesa: dividido entre as peças, sai mais barato que imprimir uma a uma
    expect(r.energyCost).toBeCloseTo(plate("1").r.energyCost / 20, 10);
    expect(r.energyCost).toBeLessThan(one.energyCost);
    expect(r.finalPrice).toBe(roundTo90((r.filamentCost + r.energyCost) * 2));
    expect(r.plateTotal).toBe(Math.round(r.finalPrice * 20 * 100) / 100);
    expect(r.pieceGrams).toBe(6);
    expect(r.pieceMinutes).toBeCloseTo(15, 10);
  });

  it("profissional: preparo é da mesa (dividido); embalagem e taxa da Shopee são por peça", () => {
    const pro = (s: FormAction[]) => s;
    const costs = pro([
      { type: "toggle", cost: "labor", on: true, settings },
      { type: "set", id: "proLabor", value: "20" },
      { type: "toggle", cost: "packaging", on: true, settings },
      { type: "set", id: "proPackaging", value: "1.5" },
      { type: "toggle", cost: "shopee", on: true, settings },
    ]);
    const { r } = plate("20", costs, "profissional");
    const value = (x: typeof r, id: string) => x.proCosts.find((c) => c.id === id)!.value;
    expect(value(r, "labor")).toBeCloseTo(0.5, 10); // 20min × R$30/h ÷ 20
    expect(value(r, "packaging")).toBe(1.5);
    // 20% + R$ 4,50 sobre o preço de cada peça (a V3 arredonda a taxa em centavos)
    const base = (r.filamentCost + r.energyCost + 0.5 + 1.5) * 2;
    const fee = Number((((base + 4.5) / 0.8) * 0.2 + 4.5).toFixed(2));
    expect(r.finalPrice).toBe(roundTo90(base + fee));
    expect(value(r, "shopee")).toBeCloseTo(r.finalPrice * 0.2 + 4.5, 10); // cobrada sobre o preço já arredondado
  });

  it("desgaste automático é dividido entre as peças", () => {
    const wear = [{ type: "toggle", cost: "wear", on: true, settings }] as FormAction[];
    const a = plate("1", wear, "profissional").state.values.proWear;
    const b = plate("4", wear, "profissional").state.values.proWear;
    expect(Number(b)).toBeCloseTo(Number(a) / 4, 2);
  });

  it("textos: completo por peça com total; cliente com quantidade e total, sem custos", () => {
    const { r } = plate("20");
    const full = decodeURIComponent(whatsAppHref(r, settings).split("text=")[1]);
    expect(full).toContain("🔢 Peças na mesa: 20");
    expect(full).toContain("15min por peça");
    expect(full).toContain(`✅ *Preço por peça: `);
    expect(full).toContain(`🧮 *Total (20 peças): `);
    const d = getClientDetails({ clientName: "", deliveryTime: "", validityDays: "", notes: "" }, new Date());
    const client = buildClientWhatsAppText(r, d, settings);
    expect(client).toContain("🔢 Quantidade: 20 peças");
    expect(client).toContain("💵 Valor por peça: ");
    expect(client).toContain("💰 *Total: ");
    expect(client).not.toMatch(/Custo|Lucro|Energia|Filamento:|Taxa|Impostos|preparo/);
  });
});

describe("preço de venda próprio", () => {
  const settings = defaultStoreSettings();
  function calc(extra: FormAction[] = [], mode: "basico" | "profissional" = "basico") {
    let state: FormState = initialFormState(settings, mode, {});
    const d = (a: FormAction) => { state = formReducer(state, a); };
    d({ type: "set", id: "printerSelect", value: "a1-combo" });
    d({ type: "set", id: "kwhPrice", value: "0.85" });
    d({ type: "set", id: "materialSelect", value: "pla-basic" });
    d({ type: "set", id: "printHours", value: "2" });
    d({ type: "set", id: "printMinutes", value: "30" });
    d({ type: "set", id: "printGrams", value: "45" });
    d({ type: "set", id: "marginPct", value: "100" });
    extra.forEach(d);
    return calculate(state.values, state.mode, settings, state.shopeeTier, state.meliTier)!;
  }
  const sale = (v: string): FormAction => ({ type: "set", id: "salePrice", value: v });

  it("vazio: igual ao sugerido", () => {
    const r = calc();
    expect(r.customPrice).toBe(false);
    expect(r.suggestedPrice).toBe(r.finalPrice);
  });

  it("básico: o preço é o digitado e o lucro é preço − custo", () => {
    const sug = calc();
    const r = calc([sale("25,00")]);
    expect(r.customPrice).toBe(true);
    expect(r.finalPrice).toBe(25);
    expect(r.suggestedPrice).toBe(sug.finalPrice);
    expect(r.totalCost).toBeCloseTo(sug.totalCost, 10);
    expect(r.profit).toBeCloseTo(25 - sug.totalCost, 10);
    expect(decodeURIComponent(whatsAppHref(r, settings)).replace(/\u00a0/g, " ")).toContain("✅ *Preço final: R$ 25,00*");
  });

  it("centavos acima de ,90 descem, e a diferença sai do lucro", () => {
    const semLucro = calc([{ type: "set", id: "marginFixed", value: "0" }]).totalCost;
    const r = calc([{ type: "set", id: "marginFixed", value: String(20.97 - semLucro) }]);
    expect(r.finalPrice).toBe(20.9);
    expect(r.profit).toBeCloseTo(20.9 - semLucro, 10);
    expect(whatsAppHref(r, settings)).not.toContain("Arredondamento");
  });

  it("abaixo do custo: lucro negativo", () => {
    expect(calc([sale("1")]).profit).toBeLessThan(0);
  });

  it("imposto e Shopee são refeitos sobre o preço digitado", () => {
    const pro: FormAction[] = [
      { type: "toggle", cost: "taxes", on: true, settings },
      { type: "set", id: "proTaxes", value: "6" },
      { type: "toggle", cost: "shopee", on: true, settings },
    ];
    const r = calc([...pro, sale("50")], "profissional");
    const value = (id: string) => r.proCosts.find((c) => c.id === id)!.value;
    expect(value("taxes")).toBeCloseTo(3, 10); // 6% de 50
    expect(value("shopee")).toBeCloseTo(50 * 0.2 + 4.5, 10); // faixa de R$ 9 a R$ 79,99
    // o que sobra depois de todos os custos é o lucro
    expect(r.finalPrice - r.totalCost).toBeCloseTo(r.profit, 10);
  });

  it("várias peças: o preço é por peça e o total multiplica", () => {
    const r = calc([{ type: "set", id: "plateQty", value: "4" }, sale("12,5")]);
    expect(r.finalPrice).toBe(12.5);
    expect(r.plateTotal).toBe(50);
  });
});

describe("taxas de marketplace", () => {
  const settings = defaultStoreSettings();
  const envio300g = (p: number) => p < 19 ? Math.min(5.65, p / 2) : p < 49 ? 6.85 : p < 79 ? 8.15 : p < 100 ? 12.95
    : p < 120 ? 14.95 : p < 150 ? 16.95 : p < 200 ? 19.05 : 21.65;
  // escritas aqui de novo, à parte do motor: o que cada site cobra sobre o preço anunciado
  const cobra = {
    shopee: (p: number) => p < 9 ? p * 0.2 + p / 2 : p < 80 ? p * 0.2 + 4.5 : p < 100 ? p * 0.14 + 16 : p < 200 ? p * 0.14 + 20 : p * 0.14 + 26,
    premium: (p: number) => p * 0.19 + envio300g(p),
    classico: (p: number) => p * 0.14 + envio300g(p),
  };
  function venda(tipo: keyof typeof cobra, lucro: number, imposto: number, round: boolean, extra: FormAction[] = []) {
    let state: FormState = initialFormState(settings, "profissional", {});
    const d = (a: FormAction) => { state = formReducer(state, a); };
    // liga a taxa ANTES de preencher: a faixa precisa acompanhar o preço depois
    d({ type: "toggle", cost: tipo === "shopee" ? "shopee" : "meli", on: true, settings });
    d({ type: "set", id: "proMeliAdType", value: tipo === "classico" ? "classico" : "premium" });
    d({ type: "set", id: "kwhPrice", value: "0.85" });
    d({ type: "set", id: "materialSelect", value: "pla-basic" });
    d({ type: "set", id: "printHours", value: "0" });
    d({ type: "set", id: "printMinutes", value: "10" });
    d({ type: "set", id: "printGrams", value: "1" });
    d({ type: "set", id: "marginFixed", value: lucro.toFixed(2) });
    d({ type: "set", id: "roundToggle", value: round });
    if (imposto) { d({ type: "toggle", cost: "taxes", on: true, settings }); d({ type: "set", id: "proTaxes", value: String(imposto) }); }
    extra.forEach(d);
    return calculate(state.values, state.mode, settings, state.shopeeTier, state.meliTier)!;
  }

  it("depois da cobrança real e do imposto, sempre sobram os custos e o lucro", () => {
    const furos: string[] = [];
    for (const tipo of ["shopee", "premium", "classico"] as const) for (const imposto of [0, 6]) for (const round of [false, true]) {
      for (let lucro = 0.5; lucro < 260; lucro += 0.37) {
        const r = venda(tipo, lucro, imposto, round);
        const p = Math.round(r.finalPrice * 100) / 100;
        const sobra = p - cobra[tipo](p) - (p * imposto) / 100;
        const preciso = r.baseCost + lucro;
        // 2 centavos de folga: a taxa entra na conta arredondada em centavos; o ,90 pode tirar mais 9
        if (sobra < preciso - (round ? 0.11 : 0.02)) furos.push(`${tipo} ${imposto}% round=${round} lucro ${lucro.toFixed(2)}: preço ${p}, sobra ${sobra.toFixed(2)}, precisa ${preciso.toFixed(2)}`);
        // e não cobra a mais: sem ,90 a conta fecha exata
        if (!round && sobra > preciso + 0.02) furos.push(`${tipo} a mais: ${p}`);
      }
    }
    expect(furos.slice(0, 10)).toEqual([]);
  });

  it("o lucro mostrado é o que sobra do preço arredondado, depois da cobrança real e do imposto", () => {
    const furos: string[] = [];
    for (const tipo of ["shopee", "premium", "classico"] as const) for (const imposto of [0, 6]) for (let lucro = 0.5; lucro < 260; lucro += 0.37) {
      const r = venda(tipo, lucro, imposto, true);
      const p = r.finalPrice;
      const sobra = p - cobra[tipo](p) - (p * imposto) / 100 - r.baseCost;
      if (Math.abs(sobra - r.profit) > 0.011 || Math.abs(r.totalCost + r.profit - p) > 0.005) furos.push(`${tipo} ${imposto}% preço ${p}: sobra ${sobra.toFixed(2)}, mostra ${r.profit.toFixed(2)}`);
    }
    expect(furos.slice(0, 10)).toEqual([]);
  });

  it("taxa do cartão sai do preço final, sozinha, com imposto, com Shopee e com preço próprio", () => {
    const cartao: FormAction[] = [{ type: "toggle", cost: "card", on: true, settings }, { type: "set", id: "proCard", value: "5" }];
    const semShopee: FormAction = { type: "toggle", cost: "shopee", on: false, settings };
    for (const imposto of [0, 6]) for (const shopee of [false, true]) {
      const extra = shopee ? cartao : [...cartao, semShopee];
      const r = venda("shopee", 20, imposto, false, extra);
      const p = r.finalPrice;
      expect(p - p * 0.05 - p * imposto / 100 - (shopee ? cobra.shopee(p) : 0) - r.baseCost).toBeCloseTo(20, 1);
      expect(r.proCosts.find((c) => c.id === "card")!.value).toBeCloseTo(p * 0.05, 1);
      expect(r.totalCost + r.profit).toBeCloseTo(p, 8);
      const meu = venda("shopee", 20, imposto, false, [...extra, { type: "set", id: "salePrice", value: "50" }]);
      expect(meu.profit).toBeCloseTo(50 - 2.5 - 50 * imposto / 100 - (shopee ? 14.5 : 0) - meu.baseCost, 8);
    }
  });

  it("cartão, custos fixos e imposto juntos: cada um leva a sua % do preço e o lucro sobra inteiro", () => {
    const pct = (id: "card" | "fixed", value: string): FormAction[] => [{ type: "toggle", cost: id, on: true, settings }, { type: "set", id: id === "card" ? "proCard" : "proFixed", value }];
    const r = venda("shopee", 20, 4.5, false, [...pct("card", "5"), ...pct("fixed", "5"), { type: "toggle", cost: "shopee", on: false, settings }]);
    expect(r.finalPrice * (1 - 0.145)).toBeCloseTo(r.baseCost + 20, 8);
    const valor = (id: string) => r.proCosts.find((c) => c.id === id)!.value / r.finalPrice;
    expect([valor("card"), valor("fixed"), valor("taxes")].map((x) => +x.toFixed(6))).toEqual([0.05, 0.05, 0.045]);
  });

  it("comissão de venda sai do preço, e porcentagens que passam do preço não geram orçamento", () => {
    const pct = (cost: "commission" | "fixed", id: string, value: string): FormAction[] => [{ type: "toggle", cost, on: true, settings }, { type: "set", id, value }];
    const semShopee: FormAction = { type: "toggle", cost: "shopee", on: false, settings };
    const r = venda("shopee", 20, 0, false, [...pct("commission", "proCommission", "30"), semShopee]);
    expect(r.finalPrice * 0.7).toBeCloseTo(r.baseCost + 20, 8);
    expect(venda("shopee", 20, 0, false, [...pct("commission", "proCommission", "30"), ...pct("fixed", "proFixed", "75"), semShopee])).toBeNull();
    const v = { proShopeeToggle: true, proFixedToggle: true, proFixed: "85" };
    expect(pctDemais(v, "profissional", null, null)).toBe(true);
    expect(pctDemais({ ...v, proFixed: "60" }, "profissional", null, null)).toBe(false);
    expect(pctDemais(v, "basico", null, null)).toBe(false);
  });

  it("todo custo digitado tem botões de sugestão, e o valor entra igual ao do botão", () => {
    const automaticos = ["wear", "shopee", "meli"];
    for (const c of PRO_COSTS.filter((x) => !automaticos.includes(x.id))) {
      expect(c.shortcuts, c.id).toHaveLength(3);
      for (const n of c.shortcuts!) {
        const s = formReducer(initialFormState(defaultStoreSettings(), "profissional", {}), { type: "set", id: proFieldId(c.id), value: String(n) });
        expect(s.values[proFieldId(c.id)], c.id).toBe(String(n));
      }
    }
  });

  it("comissão do Mercado Livre: a da categoria, com 5 pontos a mais no Premium; sem escolha, a maior", () => {
    const pct = (tipo: string, base = "") => getMeliAdTypeRate({ proMeliAdType: tipo, proMeliPct: base }).commissionPct;
    expect([pct("classico"), pct("premium"), pct("classico", "11.5"), pct("premium", "11.5")]).toEqual([14, 19, 11.5, 16.5]);
  });

  it("margem de falha conta o desgaste, só quando ele está ligado", () => {
    const falha: FormAction[] = [{ type: "toggle", cost: "failure", on: true, settings }, { type: "set", id: "proFailure", value: "10" }];
    const desgaste: FormAction[] = [{ type: "toggle", cost: "wear", on: true, settings }, { type: "set", id: "proWear", value: "3" }];
    const valor = (extra: FormAction[]) => { const r = venda("shopee", 20, 0, false, extra); return r.proCosts.find((c) => c.id === "failure")!.value - r.baseCost * 0.1; };
    expect(valor(falha)).toBeCloseTo(0, 10);
    expect(valor([...falha, ...desgaste])).toBeCloseTo(0.3, 10);
  });

  it("orçamento salvo antes da taxa do cartão não herda a do formulário aberto", () => {
    let s = initialFormState(settings, "profissional", {});
    const antigo = { ...s.values }; delete antigo.proCardToggle; delete antigo.proCard; delete antigo.proFixedToggle; delete antigo.proFixed; delete antigo.proCommissionToggle; delete antigo.proCommission;
    s = formReducer(s, { type: "toggle", cost: "card", on: true, settings });
    s = formReducer(s, { type: "set", id: "proCard", value: "5" });
    s = formReducer(s, { type: "toggle", cost: "fixed", on: true, settings });
    s = formReducer(s, { type: "toggle", cost: "commission", on: true, settings });
    s = formReducer(s, { type: "restore", snapshot: { mode: "profissional", shopeeTier: null, meliTier: null, values: antigo } } as FormAction);
    expect(s.values.proCardToggle).toBe(false);
    expect(s.values.proFixedToggle).toBe(false);
    expect(s.values.proCommissionToggle).toBe(false);
  });

  it("preço que não cabe em faixa nenhuma começa na faixa de cima", () => {
    const tiers = [{ min: 0, max: 79, commissionPct: 17, fixedFee: 6 }, { min: 79, max: Infinity, commissionPct: 17, fixedFee: 0 }];
    expect(pickTier(tiers, 62)).toMatchObject({ tier: tiers[1], finalPrice: 79, minPrice: 79 });
  });

  it("Mercado Livre: o envio segue o peso da peça com 100 g de embalagem, e o peso escolhido manda", () => {
    const peso = (...acoes: [string, string][]) => {
      let st = initialFormState(settings, "profissional", {});
      for (const [id, value] of acoes) st = formReducer(st, { type: "set", id, value });
      return getMeliShipping(st.values);
    };
    expect(peso(["printGrams", "200"]).maxKg).toBe(0.3);
    expect(peso(["printGrams", "201"]).maxKg).toBe(0.5);
    expect(peso(["plateQty", "4"], ["printGrams", "800"]).maxKg).toBe(0.3);
    expect(peso(["printGrams", "99000"]).maxKg).toBe(30);
    expect(peso(["printGrams", "50"], ["proMeliWeight", "5"])).toMatchObject({ maxKg: 5, chosen: true });
  });

  it("Mercado Livre: tabela de envio completa, e só sobe com o peso e com o preço", () => {
    MELI_SHIPPING.forEach((row, i) => {
      expect(row.fees).toHaveLength(MELI_PRICE_STARTS.length);
      row.fees.forEach((fee, j) => {
        if (j) expect(fee).toBeGreaterThan(row.fees[j - 1]);
        if (i) expect(fee).toBeGreaterThanOrEqual(MELI_SHIPPING[i - 1].fees[j]);
      });
    });
    for (const kg of MELI_WEIGHT_OPTIONS) expect(MELI_SHIPPING.some((r) => r.maxKg === kg)).toBe(true);
  });

  it("a faixa muda junto com o preço, e orçamento antigo com faixa fixa passa a acompanhar", () => {
    const taxa = (lucro: number) => venda("shopee", lucro, 0, false).proCosts[0].value;
    expect(taxa(1)).toBeCloseTo(venda("shopee", 1, 0, false).finalPrice * 0.7, 2);
    expect(taxa(170)).toBeCloseTo(venda("shopee", 170, 0, false).finalPrice * 0.14 + 26, 2);
    const antigo = formReducer(initialFormState(settings, "basico", {}), { type: "restore", settings,
      snapshot: { mode: "profissional", values: {}, shopeeTier: 2, meliTier: "below" } as any });
    expect([antigo.shopeeTier, antigo.meliTier]).toEqual([null, null]);
  });
});

describe("moeda", () => {
  afterEach(() => usarMoeda("BRL"));

  it("formata no real por padrão e troca o símbolo para dólar e euro", () => {
    const limpa = (s: string) => s.replace(/\s/g, " ");
    expect(limpa(brl(45.99))).toBe("R$ 45,99");
    usarMoeda("USD");
    expect(limpa(brl(45.99))).toBe("US$ 45,99");
    expect(simboloMoeda()).toBe("US$");
    usarMoeda("EUR");
    expect(limpa(brl(1234.5))).toBe("€ 1.234,50");
    expect(simboloMoeda()).toBe("€");
  });

  it("valor desconhecido ou de configuração antiga volta para o real", () => {
    usarMoeda(undefined);
    expect(moedaAtiva()).toBe("BRL");
    usarMoeda("JPY");
    expect(moedaAtiva()).toBe("BRL");
  });

  it("em dólar ou euro não usa as médias em real do filamento nem das impressoras", () => {
    const base = initialFormState(defaultStoreSettings(), "basico", {});
    const comMaterial = (estado: FormState) => formReducer(estado, { type: "set", id: "materialSelect", value: "pla-basic" } as FormAction);
    expect(comMaterial(base).values.pricePerKg).not.toBe("");
    usarMoeda("EUR");
    const emEuro = formReducer(initialFormState(defaultStoreSettings(), "basico", {}), { type: "set", id: "pricePerKg", value: "25" } as FormAction);
    expect(comMaterial(emEuro).values.pricePerKg).toBe("25");
  });

  it("o padrão das configurações é o real", () => {
    expect(defaultStoreSettings().currency).toBe("BRL");
  });
});

describe("máscara do WhatsApp", () => {
  it.each([
    ["62993152843", "(62) 99315-2843"], ["(62) 99315-2843", "(62) 99315-2843"], ["+55 62 99315-2843", "(62) 99315-2843"],
    ["5562993152843", "(62) 99315-2843"], ["062993152843", "(62) 99315-2843"], ["6232151234", "(62) 3215-1234"], ["55993152843", "(55) 99315-2843"],
    ["", ""], ["62", "62"], ["(62) ", "62"], ["629", "(62) 9"], ["(62) 99315-", "(62) 99315"],
    ["+351 912 345 678", "+351 912 345 678"], ["62993152843 loja", "62993152843 loja"], ["62993152843 / 62993152844", "62993152843 / 62993152844"],
  ])("%s", (digitado, esperado) => { expect(mascararWhatsApp(digitado)).toBe(esperado); });
});
