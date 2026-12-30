// Junção dos dados da conta (aparelho × nuvem × última cópia igual).
import { expect, test } from "vitest";
import { juntar, type Base, type Dados } from "../../src/lib/conta";
import { formReducer, initialFormState } from "../../src/lib/form";
import { defaultStoreSettings } from "../../src/lib/calc";

const orc = (id: string, savedAt = 1, name = id) => ({ id, savedAt, name }) as Dados["orcamentos"][number];
const d = (ajustes: Dados["ajustes"], ...orcamentos: Dados["orcamentos"]): Dados => ({ ajustes, orcamentos });
const base = (ajustes: Dados["ajustes"], ...ids: string[]): Base => ({ ajustes, ids });
const ids = (x: Dados) => x.orcamentos.map((b) => b.id).sort();

test("conta nova recebe tudo do aparelho", () => {
  const local = d({ tema: "dark", "custo.card": "5" }, orc("a"));
  expect(juntar(local, null, null)).toEqual(local);
});

test("primeiro login em outro aparelho: a conta manda, o aparelho completa e nenhum orçamento some", () => {
  const r = juntar(d({ tema: "light", "custo.taxes": "6" }, orc("b")), d({ tema: "dark", "custo.card": "5" }, orc("a")), null);
  expect(r.ajustes).toEqual({ tema: "dark", "custo.card": "5", "custo.taxes": "6" });
  expect(ids(r)).toEqual(["a", "b"]);
});

test("cada lado muda um ajuste: ficam os dois; no mesmo ajuste vale o deste aparelho", () => {
  const r = juntar(d({ x: "1", y: "2", z: "local" }), d({ x: "9", y: "0", z: "nuvem" }), base({ x: "1", y: "0", z: "antes" }));
  expect(r.ajustes).toEqual({ x: "9", y: "2", z: "local" });
});

test("apagado de um lado some dos dois; criado de um lado aparece nos dois", () => {
  const r = juntar(d({}, orc("a"), orc("novoAqui")), d({ k: "1" }, orc("b"), orc("novoLa")), base({ k: "1" }, "a", "b"));
  expect(ids(r)).toEqual(["novoAqui", "novoLa"]);
  expect(r.ajustes).toEqual({});
});

test("orçamento editado nos dois: vale o mais recente, e o limite de 60 guarda os novos", () => {
  expect(juntar(d({}, orc("a", 5, "velho")), d({}, orc("a", 9, "novo")), base({}, "a")).orcamentos[0].name).toBe("novo");
  const muitos = Array.from({ length: 50 }, (_, i) => orc("l" + i, 100 + i)), outros = Array.from({ length: 50 }, (_, i) => orc("n" + i, i));
  const r = juntar(d({}, ...muitos), d({}, ...outros), null);
  expect(r.orcamentos).toHaveLength(60);
  expect(ids(r).filter((x) => x[0] === "l")).toHaveLength(50);
});

test("custo de costume preenche ao ligar, sem passar por cima do que já está no campo", () => {
  const s = defaultStoreSettings();
  let f = initialFormState(s, "profissional", {});
  f = formReducer(f, { type: "toggle", cost: "card", on: true, settings: s, costume: "5" });
  expect(f.values.proCard).toBe("5");
  f = formReducer({ ...f, values: { ...f.values, proCard: "3" } }, { type: "toggle", cost: "card", on: true, settings: s, costume: "5" });
  expect(f.values.proCard).toBe("3");
});
