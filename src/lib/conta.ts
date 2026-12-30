/* =========================================================
   CONTA OPCIONAL (login por código no e-mail; servidor em worker/)
   O aparelho continua sendo a fonte: tudo é gravado no localStorage como
   sempre e, com login, uma cópia vai para a nuvem. Para não perder nada com
   dois aparelhos, a junção compara três lados: o aparelho, a nuvem e a base
   (a última cópia igual nos dois).
   ========================================================= */
import { useCallback, useEffect, useRef, useState } from "react";
import { defaultStoreSettings } from "./calc";
import { HISTORY_LIMIT, KEYS, aoGravar, loadHistory, read, readJson, remove, storeHistory, write, type SavedBudget } from "./storage";

const API = "https://calculadora.auto-insta.workers.dev/api/";
const ESPERA_MS = 3000;
export const CODIGO_VALE_MS = 10 * 60e3;

/** Ajustes em lista plana (um valor por campo), para juntar campo a campo. */
export type Ajustes = Record<string, unknown>;
export interface Dados { ajustes: Ajustes; orcamentos: SavedBudget[] }
export interface Base { ajustes: Ajustes; ids: string[] }
interface Conta { email: string; token: string; versao: number }

const vazio = (v: unknown) => v === undefined || v === null || v === "";
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Junta aparelho e nuvem. Sem base (primeiro login no aparelho), a conta manda e o aparelho só completa o que falta. */
export function juntar(local: Dados, nuvem: Dados | null, base: Base | null): Dados {
  if (!nuvem) return local;
  const ajustes: Ajustes = {};
  for (const k of new Set([...Object.keys(local.ajustes), ...Object.keys(nuvem.ajustes)])) {
    const l = local.ajustes[k], n = nuvem.ajustes[k];
    const v = !base ? (vazio(n) ? l : n) : igual(l, base.ajustes[k]) ? n : l;
    if (v !== undefined) ajustes[k] = v;
  }
  const naBase = new Set(base?.ids);
  const doLocal = new Map(local.orcamentos.map((b) => [b.id, b])), daNuvem = new Map(nuvem.orcamentos.map((b) => [b.id, b]));
  const orcamentos: SavedBudget[] = [];
  for (const id of new Set([...doLocal.keys(), ...daNuvem.keys()])) {
    const l = doLocal.get(id), n = daNuvem.get(id);
    if (l && n) orcamentos.push(n.savedAt > l.savedAt ? n : l);
    else if (!naBase.has(id)) orcamentos.push((l ?? n)!); // estava na base e sumiu de um lado: foi apagado lá
  }
  return { ajustes, orcamentos: orcamentos.sort((a, b) => b.savedAt - a.savedAt).slice(0, HISTORY_LIMIT) };
}

// ---------------------------------------------------------
// APARELHO ⇄ DADOS DA CONTA
// ---------------------------------------------------------
const TEXTOS = { tema: KEYS.theme, idioma: KEYS.lang, logo: KEYS.storeLogo } as const;
const OBJETOS = { loja: KEYS.settings, custo: KEYS.custos, impressora: KEYS.customPrinter } as const;
const SINCRONIZADAS = new Set<string>([...Object.values(TEXTOS), ...Object.values(OBJETOS), KEYS.history]);

export function lerAparelho(): Dados {
  const ajustes: Ajustes = {};
  for (const [nome, key] of Object.entries(TEXTOS)) { const v = read(key); if (v !== null) ajustes[nome] = v; }
  for (const [nome, key] of Object.entries(OBJETOS)) for (const [k, v] of Object.entries(readJson<Ajustes>(key) || {})) ajustes[`${nome}.${k}`] = v;
  return { ajustes, orcamentos: loadHistory() };
}

export function gravarAparelho(d: Dados) {
  for (const [nome, key] of Object.entries(TEXTOS)) {
    const v = d.ajustes[nome];
    if (typeof v === "string" && (nome !== "logo" || v.startsWith("data:image/"))) write(key, v); else remove(key);
  }
  const campos = new Set(Object.keys(defaultStoreSettings()));
  for (const [nome, key] of Object.entries(OBJETOS)) {
    const o = Object.fromEntries(Object.entries(d.ajustes).filter(([k]) => k.startsWith(nome + ".")).map(([k, v]) => [k.slice(nome.length + 1), v]).filter(([k]) => nome !== "loja" || campos.has(k as string)));
    if (Object.keys(o).length) write(key, JSON.stringify(o)); else remove(key);
  }
  storeHistory(d.orcamentos);
}

const baseDe = (d: Dados): Base => ({ ajustes: d.ajustes, ids: d.orcamentos.map((b) => b.id) });
const lerConta = () => readJson<Conta>(KEYS.conta);

// ---------------------------------------------------------
// SERVIDOR
// ---------------------------------------------------------
export class ErroConta extends Error {
  constructor(public codigo: string, public corpo: any = {}) { super(codigo); }
}
async function api(caminho: string, metodo: string, corpo?: unknown, token?: string): Promise<any> {
  let r: Response;
  try {
    r = await fetch(API + caminho, {
      method: metodo, signal: AbortSignal.timeout?.(20000),
      headers: { ...(corpo !== undefined && { "content-type": "application/json" }), ...(token && { authorization: `Bearer ${token}` }) },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch { throw new ErroConta("rede"); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErroConta(j.erro || "interno", j);
  return j;
}

export type SituacaoConta = "salvo" | "salvando" | "pendente";

/** `aoMudar` avisa a tela que o aparelho recebeu dados da nuvem; `aoVencer`, que é preciso entrar de novo. */
export function useConta(aoMudar: () => void, aoVencer: () => void) {
  const [email, setEmail] = useState(() => lerConta()?.email ?? null);
  const [situacao, setSituacao] = useState<SituacaoConta>("salvo");
  const avisos = useRef({ aoMudar, aoVencer });
  avisos.current = { aoMudar, aoVencer };
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const timer = useRef<number | undefined>(undefined);

  const esquecer = useCallback(() => { window.clearTimeout(timer.current); remove(KEYS.conta); setEmail(null); }, []);

  /** Recebe da nuvem: junta, grava no aparelho e guarda a base. */
  const receber = useCallback((r: { versao: number; dados: Dados | null }, conta: Conta) => {
    const local = lerAparelho();
    const junto = juntar(local, r.dados, readJson<Base>(KEYS.contaBase));
    // só o que a nuvem já tem vira base; o resto ainda falta enviar
    const nuvem = r.dados ?? { ajustes: {}, orcamentos: [] };
    write(KEYS.contaBase, JSON.stringify(baseDe(nuvem)));
    write(KEYS.contaEnviado, resumo(nuvem));
    write(KEYS.conta, JSON.stringify({ ...conta, versao: r.versao }));
    if (!igual(ordenado(junto), ordenado(local))) { gravarAparelho(junto); avisos.current.aoMudar(); }
  }, []);

  const passo = useCallback(async (buscar: boolean) => {
    let conta = lerConta();
    if (!conta) return;
    setSituacao("salvando");
    try {
      if (buscar) receber(await api("dados", "GET", undefined, conta.token), conta);
      for (let i = 0; i < 4; i++) {
        conta = lerConta();
        if (!conta) return;
        const dados = lerAparelho(), base = readJson<Base>(KEYS.contaBase);
        if (base && igual(ordenado(dados).ajustes, ordenado({ ajustes: base.ajustes, orcamentos: [] }).ajustes) && read(KEYS.contaEnviado) === resumo(dados)) break;
        try {
          const r = await api("dados", "PUT", { versao: conta.versao, dados }, conta.token);
          write(KEYS.contaBase, JSON.stringify(baseDe(dados)));
          write(KEYS.contaEnviado, resumo(dados));
          write(KEYS.conta, JSON.stringify({ ...conta, versao: r.versao }));
        } catch (e) {
          if (!(e instanceof ErroConta) || e.codigo !== "versao") throw e;
          receber(e.corpo, conta); // outro aparelho gravou antes: junta e tenta de novo
        }
      }
      setSituacao("salvo");
    } catch (e) {
      setSituacao("pendente");
      if (e instanceof ErroConta && e.codigo === "login") { esquecer(); avisos.current.aoVencer(); }
      throw e;
    }
  }, [receber, esquecer]);

  /** Uma sincronização por vez. */
  const sincronizar = useCallback((buscar: boolean) => {
    window.clearTimeout(timer.current);
    const p = fila.current.then(() => passo(buscar));
    fila.current = p.catch(() => undefined);
    return p;
  }, [passo]);

  useEffect(() => {
    if (!email) return;
    const quieto = (buscar: boolean) => void sincronizar(buscar).catch(() => undefined);
    quieto(true);
    let ultima = Date.now();
    const parar = aoGravar((key) => {
      if (!SINCRONIZADAS.has(key)) return;
      setSituacao("pendente");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => quieto(false), ESPERA_MS);
    });
    // voltou para a página (ou a internet voltou): pega o que mudou em outro aparelho
    const voltou = () => {
      if (document.visibilityState !== "visible" || Date.now() - ultima < 60e3) return;
      ultima = Date.now(); quieto(true);
    };
    const online = () => quieto(true);
    document.addEventListener("visibilitychange", voltou);
    window.addEventListener("online", online);
    return () => { parar(); window.clearTimeout(timer.current); document.removeEventListener("visibilitychange", voltou); window.removeEventListener("online", online); };
  }, [email, sincronizar]);

  const pedirCodigo = useCallback(async (para: string, turnstile = "") => {
    await api("entrar", "POST", { email: para, turnstile });
    write(KEYS.contaPedido, JSON.stringify({ email: para, em: Date.now() }));
  }, []);

  const confirmar = useCallback(async (para: string, codigo: string) => {
    const r = await api("confirmar", "POST", { email: para, codigo });
    // aparelho que era de outra conta: não mistura os dados de uma pessoa com os da outra
    const dono = read(KEYS.contaDono);
    if (dono !== r.email) {
      if (dono) gravarAparelho({ ajustes: {}, orcamentos: [] });
      remove(KEYS.contaBase); remove(KEYS.contaEnviado);
    }
    write(KEYS.contaDono, r.email);
    write(KEYS.conta, JSON.stringify({ email: r.email, token: r.token, versao: 0 }));
    remove(KEYS.contaPedido);
    if (dono && dono !== r.email) avisos.current.aoMudar();
    setEmail(r.email);
  }, []);

  /** Sai e limpa o aparelho, mas só depois de garantir que está tudo na nuvem. */
  const sair = useCallback(async () => {
    await sincronizar(true);
    const conta = lerConta();
    if (conta) await api("sair", "POST", {}, conta.token);
    esquecer();
    for (const k of [KEYS.settings, KEYS.custos, KEYS.customPrinter, KEYS.storeLogo, KEYS.history, KEYS.contaBase, KEYS.contaEnviado, KEYS.contaDono]) remove(k);
  }, [sincronizar, esquecer]);

  /** Apaga a conta no servidor; o que está neste aparelho continua nele. */
  const excluir = useCallback(async () => {
    await fila.current;
    const conta = lerConta();
    if (conta) await api("conta/excluir", "POST", {}, conta.token);
    esquecer();
    for (const k of [KEYS.contaBase, KEYS.contaEnviado, KEYS.contaDono]) remove(k);
  }, [esquecer]);

  return { email, situacao, pedirCodigo, confirmar, sair, excluir };
}
export type ContaHook = ReturnType<typeof useConta>;

/** Mesma ordem de campos dos dois lados, para comparar. */
function ordenado(d: Dados): Dados {
  return { ajustes: Object.fromEntries(Object.entries(d.ajustes).sort(([a], [b]) => (a < b ? -1 : 1))), orcamentos: [...d.orcamentos].sort((a, b) => (a.id < b.id ? -1 : 1)) };
}
/** Quais orçamentos (e de quando) já foram enviados. */
const resumo = (d: Dados) => d.orcamentos.map((b) => `${b.id}:${b.savedAt}`).sort().join(",");
