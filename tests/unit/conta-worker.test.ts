// Servidor da conta (worker/) de verdade, com o schema real num SQLite na memória.
import { beforeEach, expect, test, vi } from "vitest";
import { servidorConta } from "../servidor-conta";

let { db, enviados, fetch } = servidorConta(), ip = "1.1.1.1";
async function api(m: string, p: string, corpo?: unknown, token = "") {
  const r = await fetch(new Request("https://x" + p, {
    method: m, headers: { "cf-connecting-ip": ip, origin: "https://nossoprojeto3d.com.br", ...(token && { authorization: "Bearer " + token }) },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  }));
  return { status: r.status as number, ...(await r.json()) as any };
}
const login = async (email: string) => {
  expect((await api("POST", "/api/entrar", { email, turnstile: "gente" })).ok).toBe(true);
  return (await api("POST", "/api/confirmar", { email, codigo: enviados.at(-1) })).token as string;
};
const dados = (x: string) => ({ ajustes: { theme: x }, orcamentos: [] });

beforeEach(() => {
  ({ db, enviados, fetch } = servidorConta());
  ip = "1.1.1.1";
  vi.useRealTimers();
});

test("entra com o código, que só vale uma vez, e não guarda código nem token abertos", async () => {
  const token = await login(" Ana@Teste.com ");
  expect(token).toHaveLength(64);
  expect((await api("GET", "/api/dados", undefined, token))).toMatchObject({ email: "ana@teste.com", versao: 0, dados: null });
  expect((await api("POST", "/api/confirmar", { email: "ana@teste.com", codigo: enviados[0] })).erro).toBe("codigo-vencido");
  const banco = JSON.stringify([db.prepare("select * from codigos").all(), db.prepare("select * from sessoes").all()]);
  expect(banco).not.toContain(token);
});

test("recusa e-mail inválido, reenvio em menos de 1 minuto e mais de 5 palpites", async () => {
  expect((await api("POST", "/api/entrar", { email: "ana", turnstile: "gente" })).erro).toBe("email-invalido");
  await api("POST", "/api/entrar", { email: "a@b.com", turnstile: "gente" });
  expect(await api("POST", "/api/entrar", { email: "a@b.com", turnstile: "gente" })).toMatchObject({ status: 429, erro: "espere" });
  for (let i = 4; i >= 0; i--) expect(await api("POST", "/api/confirmar", { email: "a@b.com", codigo: "000000" })).toMatchObject({ erro: "codigo-errado", restam: i });
  expect((await api("POST", "/api/confirmar", { email: "a@b.com", codigo: enviados[0] })).erro).toBe("tentativas");
});

test("código vence em 10 minutos", async () => {
  await api("POST", "/api/entrar", { email: "a@b.com", turnstile: "gente" });
  vi.useFakeTimers({ now: Date.now() + 11 * 60e3, toFake: ["Date"] });
  expect((await api("POST", "/api/confirmar", { email: "a@b.com", codigo: enviados[0] })).erro).toBe("codigo-vencido");
});

test("teto de códigos: 10 por rede por hora e 100 por dia", async () => {
  for (let i = 0; i < 10; i++) expect((await api("POST", "/api/entrar", { email: `u${i}@b.com`, turnstile: "gente" })).ok).toBe(true);
  expect((await api("POST", "/api/entrar", { email: "u10@b.com", turnstile: "gente" })).erro).toBe("muitos-pedidos");
  for (let i = 11; i < 101; i++) { ip = `2.2.2.${i}`; expect((await api("POST", "/api/entrar", { email: `u${i}@b.com`, turnstile: "gente" })).ok).toBe(true); }
  ip = "3.3.3.3";
  expect((await api("POST", "/api/entrar", { email: "z@b.com", turnstile: "gente" })).erro).toBe("muitos-pedidos");
  expect(enviados).toHaveLength(100);
});

test("grava só em cima da versão atual, e uma conta não vê a outra", async () => {
  const a = await login("a@b.com"), b = await login("b@b.com");
  expect((await api("PUT", "/api/dados", { versao: 0, dados: dados("dark") }, a)).versao).toBe(1);
  expect(await api("PUT", "/api/dados", { versao: 0, dados: dados("light") }, a)).toMatchObject({ status: 409, versao: 1, dados: dados("dark") });
  expect((await api("GET", "/api/dados", undefined, b)).dados).toBeNull();
  expect((await api("GET", "/api/dados")).status).toBe(401);
  expect((await api("GET", "/api/dados", undefined, "falso")).status).toBe(401);
});

test("recusa dados fora do formato ou grandes demais", async () => {
  const a = await login("a@b.com");
  for (const d of [null, [], { ajustes: null, orcamentos: [] }, { ajustes: {}, orcamentos: {} }]) expect((await api("PUT", "/api/dados", { versao: 0, dados: d }, a)).erro).toBe("dados");
  expect((await api("PUT", "/api/dados", { versao: 0, dados: dados("x".repeat(1_500_001)) }, a)).status).toBe(413);
});

test("sair encerra só este aparelho; excluir apaga tudo", async () => {
  const a = await login("a@b.com");
  vi.useFakeTimers({ now: Date.now() + 61e3, toFake: ["Date"] });
  const a2 = await login("a@b.com");
  await api("POST", "/api/sair", {}, a);
  expect((await api("GET", "/api/dados", undefined, a)).status).toBe(401);
  expect((await api("GET", "/api/dados", undefined, a2)).status).toBe(200);
  await api("POST", "/api/conta/excluir", {}, a2);
  for (const tabela of ["usuarios", "sessoes", "codigos"]) expect(db.prepare(`select count(*) n from ${tabela}`).get()).toEqual({ n: 0 });
});

test("robô não gasta os códigos do dia, e quem já tem conta entra mesmo com o dia esgotado", async () => {
  await login("ana@b.com");
  for (let i = 0; i < 150; i++) { ip = `4.4.4.${i}`; expect(await api("POST", "/api/entrar", { email: `r${i}@b.com`, turnstile: i % 2 ? "falso" : undefined })).toMatchObject({ status: 403, erro: "verificar" }); }
  expect(enviados).toHaveLength(1);
  ip = "5.5.5.5";
  expect((await api("POST", "/api/entrar", { email: "bia@b.com", turnstile: "gente" })).ok).toBe(true);
  db.exec("update limites set n = 100 where chave like 'dia:%'");
  expect((await api("POST", "/api/entrar", { email: "novo@b.com", turnstile: "gente" })).erro).toBe("muitos-pedidos");
  vi.useFakeTimers({ now: Date.now() + 61e3, toFake: ["Date"] });
  expect((await api("POST", "/api/entrar", { email: "ana@b.com" })).ok).toBe(true); // reenvio na mesma hora não pede verificação
});
