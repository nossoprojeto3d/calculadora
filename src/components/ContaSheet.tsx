/* Conta opcional: e-mail → código → o que está salvo. A calculadora funciona igual sem entrar. */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle, CloudArrowUp, CloudSlash } from "@phosphor-icons/react";
import { PRINTERS, PRO_COSTS } from "../lib/data";
import { brl } from "../lib/calc";
import { CODIGO_VALE_MS, ErroConta, type ContaHook } from "../lib/conta";
import { CUSTOS_DE_COSTUME, KEYS, loadCustos, read, readJson, remove, track } from "../lib/storage";
import type { Calculator } from "../lib/useCalculator";
import { t } from "../lib/i18n";
import { InputField, Sheet } from "./ui";
import { Verificacao, type Verificador } from "./Verificacao";

/** Código pedido há menos de 10 minutos: quem foi buscar no e-mail volta direto para ele, mesmo se a página recarregou. */
export function pedidoAberto(): string | null {
  const p = readJson<{ email: string; em: number }>(KEYS.contaPedido);
  return p && Date.now() - p.em < CODIGO_VALE_MS && !read(KEYS.conta) ? p.email : null;
}

function mensagem(e: unknown): string {
  const { codigo, corpo } = e instanceof ErroConta ? e : new ErroConta("interno");
  switch (codigo) {
    case "email-invalido": return t("Confira o e-mail: parece faltar alguma coisa.");
    case "espere": return corpo.segundos > 90
      ? t("Muitos códigos pedidos. Tente de novo em {n} minutos.", { n: Math.ceil(corpo.segundos / 60) })
      : t("Já enviamos um código. Peça outro em {n} segundos.", { n: corpo.segundos || 60 });
    case "muitos-pedidos": return t("Muita gente entrando agora. Tente mais tarde: a calculadora funciona igual sem entrar.");
    case "verificar": return t("Não deu para confirmar que é uma pessoa. Se aparecer uma caixa, marque e toque de novo em Receber código.");
    case "email-falhou": return t("O e-mail não saiu. Espere um minuto e tente de novo.");
    case "codigo-errado": return corpo.restam > 0 ? t("Código errado. Restam {n} tentativas.", { n: corpo.restam }) : t("Código errado. Peça um novo.");
    case "codigo-vencido": return t("Esse código não vale mais. Peça um novo.");
    case "tentativas": return t("Muitas tentativas. Peça um código novo.");
    case "rede": return t("Sem conexão. Confira a internet e tente de novo.");
    default: return t("Algo deu errado. Tente de novo.");
  }
}

export function ContaSheet({ conta, calc, open, onOpenChange }: { conta: ContaHook; calc: Calculator; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [email, setEmail] = useState(() => pedidoAberto() ?? "");
  const [pedido, setPedido] = useState(() => pedidoAberto() !== null);
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [espera, setEspera] = useState(0);
  const verificador = useRef<Verificador>(null);
  useEffect(() => {
    if (espera <= 0) return;
    const id = setTimeout(() => setEspera(espera - 1), 1000);
    return () => clearTimeout(id);
  }, [espera]);

  const tentar = async (f: () => Promise<void>) => {
    if (ocupado) return;
    setOcupado(true); setErro(null);
    try { await f(); } catch (e) { setErro(mensagem(e)); } finally { setOcupado(false); }
  };
  const pedir = () => tentar(async () => {
    const limpo = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(limpo)) throw new ErroConta("email-invalido");
    // no reenvio não há verificação na tela: o servidor já conferiu na última hora
    await conta.pedirCodigo(limpo, await verificador.current?.pegar());
    setEmail(limpo); setPedido(true); setCodigo(""); setEspera(60);
  });
  const entrar = (c: string) => tentar(async () => {
    try { await conta.confirmar(email, c); } catch (e) { setCodigo(""); throw e; }
    setPedido(false); setCodigo("");
    track("conta_entrou");
  });
  const trocarEmail = () => { remove(KEYS.contaPedido); setPedido(false); setCodigo(""); setErro(null); };
  const enviar = (f: () => void) => (e: FormEvent) => { e.preventDefault(); f(); };
  const aviso = erro && <p className="error-text" role="alert">{erro}</p>;
  const mudarAberto = (o: boolean) => { onOpenChange(o); if (!o) { setErro(null); setExcluindo(false); } };

  if (conta.email) {
    const custos = loadCustos();
    const virgula = (v: string) => v.replace(".", ",");
    const impressora = PRINTERS.find((p) => p.id === calc.settings.defaultPrinter)?.name;
    const linhas: [string, string][] = [
      ...(calc.settings.storeName.trim() ? [[t("Sua loja"), calc.settings.storeName.trim()] as [string, string]] : []),
      ...(impressora ? [[t("Impressora"), impressora] as [string, string]] : []),
      ...CUSTOS_DE_COSTUME.filter((id) => custos[id]).map((id): [string, string] => {
        const c = PRO_COSTS.find((x) => x.id === id)!;
        return [t(c.label), id === "packaging" ? brl(Number(custos[id])) : `${virgula(custos[id]!)}%`];
      }),
      [t("Orçamentos salvos"), String(calc.history.length)],
    ];
    const Icone = conta.situacao === "salvo" ? CheckCircle : conta.situacao === "salvando" ? CloudArrowUp : CloudSlash;
    return (
      <Sheet open={open} onOpenChange={mudarAberto} title={t("Sua conta")} description={conta.email}>
        <div className="flex flex-col gap-4">
          <p className="flex items-center gap-2 text-[15px] font-medium" role="status">
            <Icone size={20} className="shrink-0 text-accent-text" aria-hidden="true" />
            {conta.situacao === "salvo" ? t("Tudo salvo na sua conta") : conta.situacao === "salvando" ? t("Salvando…") : t("Falta enviar. Tentamos de novo sozinhos.")}
          </p>
          <dl className="overflow-hidden rounded-2xl bg-surface-2" style={{ boxShadow: "inset 0 0 0 1px var(--line)" }}>
            {linhas.map(([nome, valor]) => (
              <div key={nome} className="flex min-h-[48px] items-center justify-between gap-4 border-t border-line px-4 py-2 text-[15px] first:border-t-0">
                <dt className="shrink-0 text-ink-2">{nome}</dt><dd className="num min-w-0 truncate font-medium">{valor}</dd>
              </div>
            ))}
          </dl>
          <p className="hint">{t("Os custos que você digita no Profissional ficam guardados e já vêm prontos quando você ligar cada um.")}</p>
          {aviso}
          {excluindo ? (
            <div className="flex flex-col gap-3 rounded-2xl p-4" style={{ boxShadow: "inset 0 0 0 1.5px var(--danger)" }}>
              <p className="text-[15px] leading-snug"><strong className="font-semibold">{t("Apagar a conta de vez?")}</strong> {t("Sai tudo da nuvem e não dá para desfazer. O que está neste aparelho continua aqui.")}</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="btn btn-secondary px-3" onClick={() => setExcluindo(false)}>{t("Cancelar")}</button>
                <button type="button" className="btn btn-secondary px-3 !text-danger" disabled={ocupado}
                  onClick={() => tentar(async () => { await conta.excluir(); mudarAberto(false); calc.showToast(t("Conta apagada.")); })}>{t("Apagar conta")}</button>
              </div>
            </div>
          ) : (
            <>
              <button type="button" className="btn btn-primary" onClick={() => mudarAberto(false)}>{t("Voltar a calcular")}</button>
              <div className="flex justify-center gap-4">
                <button type="button" className="min-h-[44px] px-2 text-[14.5px] font-medium text-ink-2 hover:text-ink" disabled={ocupado}
                  onClick={() => tentar(async () => { await conta.sair(); location.reload(); })}>{t("Sair da conta")}</button>
                <button type="button" className="min-h-[44px] px-2 text-[14.5px] font-medium text-ink-2 hover:text-ink" onClick={() => setExcluindo(true)}>{t("Apagar minha conta")}</button>
              </div>
              <p className="hint -mt-2 text-center">{t("Ao sair, os dados saem deste aparelho e continuam na sua conta.")}</p>
            </>
          )}
        </div>
      </Sheet>
    );
  }

  return pedido ? (
    <Sheet open={open} onOpenChange={mudarAberto} title={t("Digite o código")} description={t("Enviamos para {email}. Não chegou? Veja no spam.", { email })}>
      <form className="flex flex-col gap-4" onSubmit={enviar(() => { if (codigo.length === 6) void entrar(codigo); })}>
        <div className="relative">
          <input id="contaCodigo" className="codigo-campo" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label={t("Código de 6 números")}
            value={codigo} disabled={ocupado} onChange={(e) => {
              const c = e.target.value.replace(/\D/g, "").slice(0, 6);
              setCodigo(c); setErro(null);
              if (c.length === 6) void entrar(c);
            }} />
          <div className="grid grid-cols-6 gap-2" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className="codigo-casa num" data-vez={i === codigo.length || undefined}>{codigo[i] ?? ""}</span>)}
          </div>
        </div>
        {aviso}
        <button type="submit" className="btn btn-primary" disabled={ocupado || codigo.length < 6}>{ocupado ? t("Entrando…") : t("Entrar")}</button>
        <div className="flex flex-wrap justify-center gap-x-4">
          <button type="button" className="num min-h-[44px] px-2 text-[14.5px] font-medium text-ink-2 hover:text-ink" disabled={espera > 0 || ocupado} onClick={() => void pedir()}>
            {espera > 0 ? t("Reenviar em {n} s", { n: espera }) : t("Reenviar código")}
          </button>
          <button type="button" className="min-h-[44px] px-2 text-[14.5px] font-medium text-ink-2 hover:text-ink" onClick={trocarEmail}>{t("Trocar e-mail")}</button>
        </div>
      </form>
    </Sheet>
  ) : (
    <Sheet open={open} onOpenChange={mudarAberto} title={t("Salve seus custos")} description={t("Entre com seu e-mail e encontre tudo pronto em qualquer aparelho. A gente manda um código, sem senha.")}>
      <form className="flex flex-col gap-4" noValidate onSubmit={enviar(() => void pedir())}>
        <InputField id="contaEmail" kind="email" autoComplete="email" label={t("Seu e-mail")} placeholder="voce@gmail.com" value={email} onChange={(x) => { setEmail(x); setErro(null); }} error={erro} />
        <Verificacao ref={verificador} />
        <button type="submit" className="btn btn-primary" disabled={ocupado}>{ocupado ? t("Enviando…") : t("Receber código")}</button>
        <button type="button" className="min-h-[44px] text-[14.5px] font-medium text-ink-2 hover:text-ink" onClick={() => mudarAberto(false)}>{t("Continuar sem entrar")}</button>
        <p className="hint text-center">{t("Guardamos seu e-mail, suas configurações, custos e orçamentos (com o nome do cliente, se você preencher) só para isso. Dá para apagar tudo quando quiser.")}</p>
      </form>
    </Sheet>
  );
}
