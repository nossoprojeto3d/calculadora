/* =========================================================
   CALCULADORA 3D — V4
   Celular primeiro: a etiqueta com o preço no alto, o formulário embaixo e
   uma barra fixa com WhatsApp, copiar, PDF e salvar. No computador, duas
   colunas com a etiqueta fixa ao lado.
   ========================================================= */

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, LazyMotion, domAnimation, m, useReducedMotion } from "motion/react";
import {
  ArrowUpRight, ClockCounterClockwise, DownloadSimple, GearSix, ImageSquare, InstagramLogo, Minus, Play, Plus, Trash, User, X,
} from "@phosphor-icons/react";
import { CUSTOM_PRINTER_ID, KWH_LOW, KWH_REFERENCE } from "./lib/data";
import { PLATE_QTY_MAX, brl, formatDuration, formatGrams, getPlateQty, lucroPct, moedaAtiva, simboloMoeda } from "./lib/calc";
import { KEYS, read, readPhotoFile, remove, track, write } from "./lib/storage";
import { idiomaAtivo, t, usarIdioma, type Idioma } from "./lib/i18n";
import { SeletorIdioma, SeletorMoeda } from "./components/SeletorIdioma";
import { useCalculator } from "./lib/useCalculator";
import { InputField, Section, Switch, useIsDesktop } from "./components/ui";
import { MaterialPicker, PrinterPicker } from "./components/Pickers";
import { ProCosts } from "./components/ProCosts";
import { FaltaPreencher, ResultPanel } from "./components/ResultPanel";
import { Acoes, useCompartilhar, type Compartilhar } from "./components/Acoes";
import { ArquivoFatiado } from "./components/ArquivoFatiado";
import { ConvitesColuna, ConvitesLista } from "./components/Convites";
import { HistorySheet } from "./components/HistorySheet";
import { ContaSheet, pedidoAberto } from "./components/ContaSheet";
import { useConta } from "./lib/conta";
import { SettingsSheet, type TelaConfig } from "./components/SettingsSheet";
import { DicaConfig, IosInstallDialog, QuickToast, SupportDialog, useDicaConfig } from "./components/Overlays";
import { BotoesMiniCalc, MiniCalcs, type QualCalc } from "./components/MiniCalcs";

export type Theme = "system" | "light" | "dark";

/** Mensagens de erro dos campos, lidas na hora do render (com o idioma atual). */
const errors = (): Record<string, string> => ({
  customPrinterPower: t("Informe a potência da impressora, em watts."),
  kwhPrice: t("Informe o valor do kWh da sua energia."),
  materialSelect: t("Selecione um material."),
  pricePerKg: t("Informe o preço do filamento por kg."),
  customMaterialName: t("Informe o nome do material."),
  printHours: t("Informe as horas (pode ser 0)."),
  printMinutes: t("Minutos entre 0 e 59."),
  printTime: t("O tempo não pode ser zero. Preencha horas, minutos ou os dois."),
  printGrams: t("Informe o peso do filamento usado."),
  margin: t("Escolha uma margem de lucro, em % ou valor fixo."),
});

const MARGIN_SHORTCUTS = [0, 50, 100, 150, 200];
const FREE_POPUP_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

// ---------------------------------------------------------
// TEMA (Sistema / Claro / Escuro). Padrão: claro; o mesmo vale em public/tema.js
// ---------------------------------------------------------
const temaSalvo = (): Theme => { const s = read(KEYS.theme); return s === "system" || s === "dark" ? s : "light"; };
function useTheme() {
  const [theme, setTheme] = useState<Theme>(temaSalvo);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const apply = () => {
      const resolved = theme === "system" ? (mq.matches ? "light" : "dark") : theme;
      document.documentElement.setAttribute("data-theme", resolved);
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolved === "light" ? "#E9E6F5" : "#171029");
    };
    apply();
    write(KEYS.theme, theme);
    if (theme === "system") {
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [theme]);
  return [theme, setTheme] as const;
}

// ---------------------------------------------------------
// IDIOMA (pt-BR é o padrão; a escolha fica salva no aparelho)
// ---------------------------------------------------------
function useIdioma() {
  const [idioma, setIdioma] = useState<Idioma>(() => { usarIdioma(read(KEYS.lang)); return idiomaAtivo(); });
  // ainda durante o render: todos os componentes abaixo já leem o idioma novo
  usarIdioma(idioma);
  useEffect(() => {
    document.documentElement.lang = idioma;
    document.title = `${t("Calculadora de impressão 3D")} · NP3D`;
    if (idioma === "pt-BR") remove(KEYS.lang); else write(KEYS.lang, idioma);
  }, [idioma]);
  return [idioma, setIdioma] as const;
}

// ---------------------------------------------------------
// INSTALAR COMO APP (Chrome/Android pelo prompt; iPhone com instruções)
// ---------------------------------------------------------
interface BeforeInstallPromptEvent extends Event { prompt: () => void; userChoice: Promise<unknown> }

function useInstall() {
  const standalone = window.matchMedia("(display-mode: standalone)").matches
    || (navigator as unknown as { standalone?: boolean }).standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosOpen, setIosOpen] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as BeforeInstallPromptEvent); };
    const onInstalled = () => { track("app_instalado"); setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const canInstall = !standalone && !installed && (isIOS || !!prompt);
  /** `local`: de qual botão veio (só para a medição) */
  const install = async (local: string) => {
    track("instalar_app", { local });
    if (isIOS) { setIosOpen(true); return; }
    if (!prompt) return;
    prompt.prompt();
    await prompt.userChoice;
    setPrompt(null);
  };
  return { canInstall, install, iosOpen, setIosOpen };
}

export default function App() {
  const [idioma, setIdioma] = useIdioma();
  const calc = useCalculator(idioma);
  const trocarIdioma = (i: Idioma) => { setIdioma(i); track("idioma", { idioma: i }); };
  const { state, settings, set } = calc;
  const share = useCompartilhar(calc);
  const v = state.values;
  const reduce = useReducedMotion();
  const desktop = useIsDesktop();
  // calculadoras de apoio do computador: começam desligadas a cada abertura
  const [miniCalcs, setMiniCalcs] = useState<Record<QualCalc, boolean>>({ simples: false, horas: false });
  const [theme, setTheme] = useTheme();
  const install = useInstall();
  // conta opcional: o que chega da nuvem entra no aparelho e a tela relê
  const [contaOpen, setContaOpen] = useState(() => pedidoAberto() !== null);
  const conta = useConta(
    () => { calc.recarregar(); setTheme(temaSalvo()); usarIdioma(read(KEYS.lang)); setIdioma(idiomaAtivo()); },
    () => calc.showToast(t("Entre de novo para continuar salvando na sua conta.")),
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpenState] = useState(false);
  const [settingsInicio, setSettingsInicio] = useState<TelaConfig>("inicio");
  /** abre a engrenagem (na tela principal ou direto numa subtela, ex.: "loja"); `local` é de onde veio o toque, para a medição */
  const abrirConfig = (local: string, tela: TelaConfig = "inicio") => {
    track("configuracoes_abertas", { local });
    setSettingsInicio(tela); setSettingsOpenState(true); dica.dispensar();
  };
  const dica = useDicaConfig();
  const [supportOpen, setSupportOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(() => read(KEYS.installDismissed) === "1");
  const [kwhConfirmed, setKwhConfirmed] = useState(() => read(KEYS.kwhConfirmed) === "1");
  const supportScheduled = useRef(false);

  const err = (id: string) => (state.errors.includes(id) ? errors()[id] ?? null : null);
  const str = (id: string) => String(v[id] ?? "");
  const kwh = Number(v.kwhPrice) || 0;
  const kwhLow = !kwhConfirmed && moedaAtiva() === "BRL" && kwh > 0 && kwh < KWH_LOW;
  const fixKwh = () => {
    const saved = Number(settings.kwhPrice) || 0;
    if (saved > 0 && saved < KWH_LOW) {
      calc.updateSettings({ ...settings, kwhPrice: KWH_REFERENCE });
      set("roundToggle", v.roundToggle); // salvar as configurações repõe o padrão do arredondamento
    }
    set("kwhPrice", KWH_REFERENCE);
  };

  /** Leva até um campo (com foco), descontando o cabeçalho fixo. */
  const jumpTo = useCallback((id: string) => {
    const target = document.getElementById(id === "printTime" ? "printHours" : id === "margin" ? "marginPct" : id)
      ?? (id.startsWith("margin") ? document.getElementById("marginFixed") : null);
    if (!target) return;
    const block = target.closest("[data-field]") || target;
    // foco antes da rolagem: no Safari, focar depois cancela a rolagem suave
    if (!(target instanceof HTMLInputElement && target.disabled)) (target as HTMLElement).focus?.({ preventScroll: true });
    requestAnimationFrame(() => block.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" }));
    // garantia: o Safari às vezes descarta a rolagem suave quando a tela muda de
    // tamanho logo em seguida (as mensagens de erro aparecem nessa hora)
    setTimeout(() => {
      const r = block.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) block.scrollIntoView({ behavior: "auto", block: "center" });
    }, 600);
  }, [reduce]);

  const revealResult = useCallback(() => {
    const panel = document.getElementById("orcamento");
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    if (rect.top > window.innerHeight * 0.6 || rect.bottom < 0) {
      panel.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }, [reduce]);

  const onCalculate = () => {
    const first = calc.submit();
    if (first) { jumpTo(first); return; }
    revealResult();
    // popup de apoio: só no clique explícito, no máximo 1x por semana
    if (supportScheduled.current) return;
    supportScheduled.current = true;
    const last = Number(read(KEYS.freePopup)) || 0;
    if (Date.now() - last < FREE_POPUP_INTERVAL_MS) return;
    setTimeout(() => {
      setSupportOpen(true);
      write(KEYS.freePopup, String(Date.now()));
    }, 1500);
  };

  const onClear = () => {
    track("orcamento_novo", { modo: state.mode });
    calc.clearAll();
    document.getElementById("calculadora")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  const onExample = () => {
    calc.fillExample();
    setTimeout(revealResult, 60);
  };

  // Instagram do rodapé: o da loja configurada, ou o do projeto
  const instagramHandle = (settings.instagram || "").trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/$/, "") || "nossoprojeto3d";

  const pctFilled = str("marginPct").trim() !== "";
  const fixedFilled = str("marginFixed").trim() !== "";
  // o campo preenchido manda; vazio, vale a última escolha (apagar para redigitar não troca de campo)
  const [marginChoice, setMarginChoice] = useState<"pct" | "fixed">("pct");
  const marginKind = fixedFilled ? "fixed" : pctFilled ? "pct" : marginChoice;
  useEffect(() => { setMarginChoice(marginKind); }, [marginKind]);
  // digitando no quadradinho "Outra": 5, 50, 55… não pode pular para o atalho de 50% no meio
  const [typingMargin, setTypingMargin] = useState(false);
  const marginCustom = pctFilled && (typingMargin || !MARGIN_SHORTCUTS.some((m) => str("marginPct") === String(m)));
  const chooseMargin = (kind: "pct" | "fixed") => {
    if (kind === marginKind) return;
    set(kind === "pct" ? "marginFixed" : "marginPct", "");
    if (kind === "pct" && settings.marginPct) set("marginPct", settings.marginPct);
    setMarginChoice(kind);
  };
  const isPro = state.mode === "profissional";
  // várias peças na mesa: tempo e peso passam a ser da mesa inteira
  const qty = getPlateQty(v);
  const plate = qty > 1;
  const plateMinutes = (parseInt(str("printHours"), 10) || 0) * 60 + (parseInt(str("printMinutes"), 10) || 0);
  const plateGrams = parseFloat(str("printGrams")) || 0;
  const perPiece = [plateMinutes > 0 && formatDuration(plateMinutes / qty), plateGrams > 0 && `${formatGrams(plateGrams / qty)} g`].filter(Boolean).join(" · ");

  // ===================== RODAPÉ =====================
  const footer = (
    <footer className="mt-16 flex lg:mt-12 lg:pb-4 flex-col items-center gap-5 border-t border-line pt-8 text-center">
      <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[14.5px] font-medium text-ink-2" aria-label={t("Outros projetos")}>
        <a className="inline-flex min-h-[40px] items-center gap-1 hover:text-ink" href="https://nossoprojeto3d.com.br/" data-link="rodape" target="_blank" rel="noopener noreferrer">
          {t("Nosso site")} <ArrowUpRight size={14} aria-hidden="true" />
        </a>
        <a className="inline-flex min-h-[40px] items-center gap-1 hover:text-ink" href="https://nossoprojeto3d.com.br/catalogo/" data-link="rodape" target="_blank" rel="noopener noreferrer">
          {t("Catálogo")} <ArrowUpRight size={14} aria-hidden="true" />
        </a>
        <a className="inline-flex min-h-[40px] items-center gap-1.5 hover:text-ink" href={`https://www.instagram.com/${instagramHandle}`} data-link="rodape" target="_blank" rel="noopener noreferrer">
          <InstagramLogo size={17} aria-hidden="true" />@{instagramHandle}
        </a>
      </nav>
      <p className="max-w-[46ch] text-[14.5px] italic leading-[1.55] text-ink-2">
        {t("“Consagre ao Senhor tudo o que você faz, e os seus planos serão bem-sucedidos.”")}
        <span className="mt-1 block not-italic text-[13px] text-ink-3">{t("Provérbios")} 16:3</span>
      </p>
      <span className="text-[12.5px] text-ink-3">{t("© 2026 Nosso Projeto 3D · Feita com amor pra quem vive de impressão 3D")}</span>
    </footer>
  );

  return (
    <LazyMotion features={domAnimation} strict>
      {/* ===================== CABEÇALHO ===================== */}
      <header className="sticky top-0"
        style={{
          zIndex: "var(--z-header)", background: "color-mix(in oklab, var(--bg) 97%, transparent)", paddingTop: "env(safe-area-inset-top)",
          backdropFilter: "blur(20px) saturate(160%)", WebkitBackdropFilter: "blur(20px) saturate(160%)",
        }}>
        <div className="relative mx-auto flex h-[60px] max-w-[1180px] items-center gap-2 px-4 max-[359px]:gap-1 sm:px-6">
          <a href="./" className="flex min-w-0 flex-1 items-center gap-2.5">
            <img src={`${import.meta.env.BASE_URL}assets/logo.png`} alt="" width={30} height={36} className="brand-logo h-9 w-auto max-[359px]:hidden" />
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-[16px] font-bold max-[359px]:text-[14px]">Nosso Projeto 3D</span>
              <span className="truncate text-[13px] text-ink-2">{desktop ? t("Calculadora de impressão 3D") : t("Calculadora 3D")}</span>
            </span>
          </a>
          {install.canInstall && desktop && (
            <button type="button" className="btn btn-secondary min-h-[40px] gap-2 px-4 text-[14px]" onClick={() => install.install("topo")}>
              <DownloadSimple size={17} aria-hidden="true" />{t("Instalar app")}
            </button>
          )}
          {desktop && <BotoesMiniCalc abertas={miniCalcs} alternar={q => { if (!miniCalcs[q]) track("mini_calculadora", { opcao: q }); setMiniCalcs(a => ({ ...a, [q]: !a[q] })); }} />}
          {/* idioma e moeda: no computador ficam aqui; no celular, nas Configurações */}
          {desktop && <SeletorIdioma idioma={idioma} onIdioma={trocarIdioma} />}
          {desktop && <SeletorMoeda moeda={settings.currency} onMoeda={(m) => { track("moeda_alterada", { opcao: m }); calc.updateSettings({ ...settings, currency: m }); }} />}
          <button type="button" className="icon-btn" aria-label={t("Meus orçamentos")} title={t("Meus orçamentos")} onClick={() => { track("orcamentos_abertos"); setHistoryOpen(true); }}>
            <ClockCounterClockwise size={21} />
            {calc.history.length > 0 && (
              <span className="num absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold text-accent-ink">
                {calc.history.length > 99 ? "99+" : calc.history.length}
              </span>
            )}
          </button>
          <button id="configBtn" type="button" className="icon-btn" aria-label={t("Configurações")} title={t("Configurações")} onClick={() => abrirConfig("engrenagem")}>
            <GearSix size={21} />
          </button>
          <button id="contaBtn" type="button" className={conta.email ? "icon-btn" : "conta-entrar"} aria-label={conta.email ? t("Sua conta") : undefined} title={conta.email ? t("Sua conta") : undefined}
            onClick={() => { track("conta_aberta"); setContaOpen(true); }}>
            {conta.email ? <span className="conta-inicial" aria-hidden="true">{conta.email[0].toUpperCase()}</span> : <>{desktop && <User size={18} aria-hidden="true" />}{t("Entrar")}</>}
          </button>
          {dica.visivel && !historyOpen && !supportOpen && !contaOpen && <DicaConfig onAbrir={() => abrirConfig("dica")} onFechar={dica.dispensar} onFora={dica.esconder} />}
        </div>
      </header>

      {/* banner discreto de instalar (celular) */}
      <AnimatePresence>
        {install.canInstall && !desktop && !bannerDismissed && (
          <m.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden">
            <div className="mx-auto flex max-w-[1180px] items-center gap-2 px-4 pt-3">
              <div className="flex flex-1 items-center gap-2 rounded-full bg-surface-2 py-1 pl-4 pr-1 text-[14px]" style={{ boxShadow: "inset 0 0 0 1px var(--line)" }}>
                <span className="flex-1 text-ink-2">{t("Tenha a calculadora como app")}</span>
                <button type="button" className="min-h-[36px] rounded-full px-3 font-semibold text-accent-text" onClick={() => install.install("aviso")}>{t("Instalar")}</button>
                <button type="button" className="icon-btn size-9" aria-label={t("Fechar aviso")}
                  onClick={() => { setBannerDismissed(true); write(KEYS.installDismissed, "1"); }}>
                  <X size={15} />
                </button>
              </div>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      <main className="relative mx-auto max-w-[1180px] px-4 pb-10 sm:px-6 lg:pb-4" style={{ zIndex: 2 }}>
        <div id="calculadora" className="grid grid-cols-1 gap-7 pt-2 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-10 lg:pt-4">
          {/* ===================== ETIQUETA =====================
              No celular vem primeiro. No computador, coluna fixa com a altura
              da tela: a etiqueta fica sempre visível e só o formulário rola. */}
          <aside className="min-w-0 max-lg:mx-auto max-lg:w-full max-lg:max-w-[480px] lg:sticky lg:top-[72px] lg:order-2 lg:flex lg:h-[calc(100dvh-88px)] lg:flex-col lg:gap-3 lg:self-start">
            <ResultPanel calc={calc} share={share} onJumpTo={jumpTo} onOpenSettings={() => abrirConfig("orcamento", "loja")} onExample={onExample} />
            {desktop && <ConvitesColuna className="rp-hide3" />}
          </aside>

          {/* ===================== FORMULÁRIO (a coluna que rola) ===================== */}
          <div className="flex min-w-0 flex-col gap-8">
            <div id="abertura" className="flex flex-col gap-5">
              {/* no celular a etiqueta já abre a tela: o título fica para o leitor de tela e o Google */}
              <div className="max-lg:sr-only">
                <h1 className="text-[40px] font-bold leading-[1.05] tracking-[-0.02em]">{t("Bote o preço certo na sua peça")}</h1>
                {desktop && (
                  <button type="button" onClick={onExample} className="link-acao mt-1">
                    <Play size={13} weight="fill" aria-hidden="true" />{t("Ver um exemplo preenchido")}
                  </button>
                )}
              </div>
              <ModeSwitch mode={state.mode} onChange={calc.setMode} />
            </div>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-4">
            <Section id="secao-impressora" title={t("Impressora e energia")}>
              <PrinterPicker value={str("printerSelect")} customPower={str("customPrinterPower")} onChange={(id) => set("printerSelect", id)} />
              <AnimatePresence initial={false}>
                {str("printerSelect") === CUSTOM_PRINTER_ID && (
                  <m.div key="custom" initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                    exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }} className="overflow-hidden">
                    <div className="cartao grid grid-cols-2 gap-3">
                      <InputField id="customPrinterPower" label={t("Potência")} suffix="W" kind="numeric" placeholder="300"
                        value={str("customPrinterPower")} onChange={(x) => set("customPrinterPower", x)} error={err("customPrinterPower")} />
                      <InputField id="customPrinterPrice" label={<>{t("Quanto custou")} <span className="optional">{t("opcional")}</span></>} prefix={simboloMoeda()} placeholder="3.000"
                        value={str("customPrinterPrice")} onChange={(x) => set("customPrinterPrice", x)} />
                      <p className="hint col-span-2">{t("Use o consumo médio medido na tomada. Não sabe? 300 W cobre com folga a maioria das impressoras. O preço serve pro desgaste, no Profissional.")}</p>
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
              <InputField id="kwhPrice" label={t("Valor do kWh da sua energia")} prefix={simboloMoeda()} suffix="/kWh" placeholder="1,10"
                value={str("kwhPrice")} onChange={(x) => set("kwhPrice", x)} error={err("kwhPrice")}
                hint={kwhLow ? (
                  <>
                    <span className="block font-medium text-ink">{t("{valor} parece a tarifa sem impostos. Com eles, a média é {media}.", { valor: brl(kwh), media: brl(Number(KWH_REFERENCE)) })}</span>
                    <span className="flex flex-wrap gap-x-5">
                      <button type="button" className="link-acao" onClick={fixKwh}>{t("Usar {media}", { media: brl(Number(KWH_REFERENCE)) })}</button>
                      <button type="button" className="link-acao" onClick={() => { setKwhConfirmed(true); write(KEYS.kwhConfirmed, "1"); }}>{t("O meu está certo")}</button>
                    </span>
                  </>
                ) : moedaAtiva() === "BRL" ? t("Com impostos: divida o total da conta de luz pelos kWh do mês. Média no Brasil: cerca de R$ 1,10.") : t("Com impostos: divida o total da conta de luz pelos kWh do mês.")} />
            </Section>

            <Section id="secao-filamento" title={t("Filamento")}>
              <MaterialPicker value={str("materialSelect")} onChange={(id) => set("materialSelect", id)} error={err("materialSelect")} />
              {str("materialSelect") === "outro" && (
                <InputField id="customMaterialName" kind="text" label={t("Nome do material")} placeholder={t("Ex: PA-CF, PC Blend, PP")}
                  value={str("customMaterialName")} onChange={(x) => set("customMaterialName", x)} error={err("customMaterialName")} />
              )}
              <InputField id="pricePerKg" label={t("Preço do filamento")} prefix={simboloMoeda()} suffix="/kg" placeholder="109,90"
                value={str("pricePerKg")} onChange={(x) => set("pricePerKg", x)} error={err("pricePerKg")}
                hint={moedaAtiva() === "BRL" ? t("Vem com a média do mercado. Ajuste pro que você pagou.") : t("Quanto você pagou no rolo de 1 kg.")} />
            </Section>

            </div>

            <Section id="secao-peca" title={t("A peça")}>
              <InputField id="jobName" kind="text" label={<>{t("Nome da peça")} <span className="optional">{t("opcional")}</span></>} placeholder={t("Ex: Suporte de celular")}
                value={str("jobName")} onChange={(x) => set("jobName", x)} />
              <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4 sm:grid-cols-[1.5fr_1fr_1fr]">
                <div className="col-span-2 flex flex-col gap-2 sm:col-span-1" data-field="printHours">
                  <span className="label">{plate ? t("Tempo da mesa inteira") : t("Tempo de impressão")}</span>
                  <div className="grid grid-cols-2 gap-2">
                    <InputField id="printHours" ariaLabel={t("Horas de impressão")} kind="numeric" suffix="h" placeholder="2"
                      value={str("printHours")} onChange={(x) => set("printHours", x)} error={err("printHours") ?? (state.errors.includes("printTime") ? " " : null)} />
                    <InputField id="printMinutes" ariaLabel={t("Minutos de impressão")} kind="numeric" suffix="min" placeholder="30"
                      value={str("printMinutes")} onChange={(x) => set("printMinutes", x)} error={err("printMinutes") ?? (state.errors.includes("printTime") ? " " : null)} />
                  </div>
                  {err("printTime") && <p className="error-text" role="alert">{err("printTime")}</p>}
                </div>
                <InputField id="printGrams" label={plate ? t("Peso da mesa inteira") : t("Peso do filamento")} suffix="g" placeholder="45"
                  value={str("printGrams")} onChange={(x) => set("printGrams", x)} error={err("printGrams")} />
                <PlateQty value={str("plateQty")} onChange={(x) => set("plateQty", x)} />
              </div>
              <p className="hint -mt-1">
                {plate ? `${t("Tempo e peso da mesa inteira; o preço sai por peça.")}${perPiece ? ` ${t("Por peça: {porPeca}.", { porPeca: perPiece })}` : ""}`
                  : t("Tempo e peso estão no fatiador (Bambu Studio, Orca, Cura). Várias iguais na mesa? Aumente as peças.")}
              </p>
              <ArquivoFatiado calc={calc} />
            </Section>

            <AnimatePresence initial={false}>
              {isPro && (
                <m.div key="pro" initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
                  <Section id="secao-pro" title={t("Custos do negócio")}>
                    <p className="hint -mt-3">{t("Ligue só o que faz parte do seu custo. O que estiver desligado não entra na conta.")}</p>
                    <ProCosts calc={calc} onOpenSettings={() => abrirConfig("custos")} />
                  </Section>
                </m.div>
              )}
            </AnimatePresence>

            <Section id="secao-lucro" title={t("Seu lucro")}>
              <div className="flex flex-col gap-2">
                <span className="label" id="margin-kind">{t("Como você quer lucrar?")}</span>
                <div className="versoes" role="radiogroup" aria-labelledby="margin-kind">
                  {([["pct", t("Porcentagem")], ["fixed", t("Valor fixo")]] as const).map(([kind, label]) => (
                    <button key={kind} type="button" role="radio" aria-checked={marginKind === kind} onClick={() => chooseMargin(kind)}>{label}</button>
                  ))}
                </div>
              </div>
              {marginKind === "pct"
                ? (
                  <div className="-mt-2 flex flex-col gap-2">
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {MARGIN_SHORTCUTS.map((m) => (
                        <button key={m} type="button" className="chip num !px-0" aria-pressed={!marginCustom && str("marginPct") === String(m)}
                          onClick={() => { setTypingMargin(false); set("marginPct", String(m)); }}>{m}%</button>
                      ))}
                      <div className="chip-campo" data-active={marginCustom || undefined}>
                        <InputField id="marginPct" ariaLabel={t("Outra porcentagem")} suffix="%" placeholder={t("Outra")} error={err("margin") ? " " : null}
                          value={marginCustom ? str("marginPct") : ""} onChange={(x) => { setTypingMargin(true); set("marginPct", x); }} />
                      </div>
                    </div>
                    {err("margin")
                      ? <p className="error-text" role="alert">{err("margin")}</p>
                      : <p className="hint">{t("Quanto você ganha em cima do custo. Com 100%, o lucro é igual ao custo.")}</p>}
                  </div>
                )
                : <InputField key="fixed" id="marginFixed" label={t("Lucro por peça")} prefix={simboloMoeda()} placeholder="15,00"
                    value={str("marginFixed")} onChange={(x) => set("marginFixed", x)} error={err("margin")}
                    hint={t("Esse valor entra inteiro como lucro em cada peça.")} />}
              {calc.result && calc.result.profit > 0 && (
                <p id="lucro-do-preco" className="hint -mt-2 !text-ink-2">{t("Nesse orçamento, {pct} do preço de venda é lucro.", { pct: lucroPct(calc.result, 0) })}</p>
              )}

              <label className="-mt-1.5 flex min-h-[44px] cursor-pointer items-center gap-3 [&_.switch-root]:origin-right [&_.switch-root]:scale-[.8]">
                <span className="flex-1">
                  <span className="block text-[14px] font-medium text-ink-2">{v.roundToggle ? t("Arredondar para ,90") : t("Sem arredondamento")}</span>
                  <span className="hint block">{t("Ex.: {de} vira {para}", { de: brl(45.24), para: brl(45.9) })}</span>
                </span>
                <Switch id="roundToggle" checked={v.roundToggle === true} onChange={(x) => set("roundToggle", x)} label={t("Arredondar para ,90")} />
              </label>

            </Section>

            <ClientSection calc={calc} />

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
              <button id="calcBtn" type="button" className="btn btn-primary" onClick={onCalculate}>{t("Calcular preço")}</button>
              <button type="button" className="btn btn-secondary" onClick={onClear}>{t("Novo orçamento")}</button>
            </div>
            {/* no computador só aparece aqui quando a tela é baixa e não cabe na coluna do orçamento */}
            {desktop ? <ConvitesColuna className="convites-reserva" /> : <ConvitesLista />}
            <p className="hint text-center">{conta.email ? t("Tudo fica salvo neste aparelho e na sua conta.") : t("Sem entrar, tudo fica salvo só no seu aparelho. Nada é enviado pra lugar nenhum.")}</p>
            {desktop && footer}
          </div>
        </div>

        {/* no celular o rodapé fica no fim da página; no computador, no fim da
            coluna do formulário (a do resumo fica parada até o fim) */}
        {!desktop && footer}
      </main>

      {!desktop && <PriceDock calc={calc} share={share} onCalculate={onCalculate} onJumpTo={jumpTo} />}

      <ContaSheet conta={conta} calc={calc} open={contaOpen} onOpenChange={setContaOpen} />
      <HistorySheet naConta={!!conta.email} calc={calc} open={historyOpen} onOpenChange={setHistoryOpen}
        onOpened={() => document.getElementById("calculadora")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" })} />
      <SettingsSheet calc={calc} open={settingsOpen} onOpenChange={setSettingsOpenState} inicio={settingsInicio} theme={theme} onTheme={setTheme}
        idioma={idioma} onIdioma={trocarIdioma} desktop={desktop}
        canInstall={install.canInstall} onInstall={() => install.install("configuracoes")} />
      <SupportDialog open={supportOpen} onOpenChange={setSupportOpen} instagram="https://www.instagram.com/nossoprojeto3d" />
      <IosInstallDialog open={install.iosOpen} onOpenChange={install.setIosOpen} />
      {desktop && <MiniCalcs abertas={miniCalcs} fechar={q => setMiniCalcs(a => ({ ...a, [q]: false }))} />}
      <QuickToast toast={calc.toast} />
    </LazyMotion>
  );
}

// ---------------------------------------------------------
// BÁSICO / PROFISSIONAL
// ---------------------------------------------------------
function ModeSwitch({ mode, onChange }: { mode: "basico" | "profissional"; onChange: (m: "basico" | "profissional") => void }) {
  return (
    <div>
      <div className="versoes" role="tablist" aria-label={t("Modo da calculadora")}>
        {(["basico", "profissional"] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => onChange(m)}>
            {m === "basico" ? t("Básico") : t("Profissional")}
          </button>
        ))}
      </div>
      <p className="hint mt-2">
        {mode === "profissional"
          ? t("Tudo do Básico + desgaste, mão de obra, embalagem, taxas de marketplace e impostos.")
          : t("Material, energia e lucro: o essencial pra precificar.")}
      </p>
    </div>
  );
}

// ---------------------------------------------------------
// PEÇAS NA MESA: contador discreto. Com 1, a calculadora segue igual; com
// mais, tempo e peso viram os da mesa inteira e o preço sai por peça.
// ---------------------------------------------------------
function PlateQty({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const n = parseInt(value, 10) || 0;
  const qty = n > 1 ? n : 1;
  return (
    <div className="flex min-w-0 flex-col gap-2" data-field="plateQty">
      <label htmlFor="plateQty" className="label">{t("Peças na mesa")}</label>
      <div className="field-box !gap-0 !px-1">
        <button type="button" className="icon-btn w-10 shrink-0" aria-label={t("Uma peça a menos")} disabled={qty <= 1} onClick={() => onChange(String(qty - 1))}>
          <Minus size={16} weight="bold" />
        </button>
        <input id="plateQty" type="text" inputMode="numeric" autoComplete="off" enterKeyHint="next" className="num text-center"
          value={value} onChange={(e) => onChange(e.target.value)} onBlur={() => { if (!(n >= 1)) onChange("1"); }} />
        <button type="button" className="icon-btn w-10 shrink-0" aria-label={t("Uma peça a mais")} disabled={qty >= PLATE_QTY_MAX} onClick={() => onChange(String(qty + 1))}>
          <Plus size={16} weight="bold" />
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------
// DADOS PARA O CLIENTE (opcional, recolhido): vão só no orçamento do
// cliente, não entram na conta. Abre sozinho se já houver algo preenchido.
// ---------------------------------------------------------
function ClientSection({ calc }: { calc: ReturnType<typeof useCalculator> }) {
  const { state, set, productPhoto, setProductPhoto } = calc;
  const v = state.values;
  const reduce = useReducedMotion();
  const filled = !!productPhoto || ["clientName", "deliveryTime", "notes"].some((id) => String(v[id] ?? "").trim() !== "");
  const [open, setOpen] = useState(filled);
  useEffect(() => { if (filled) setOpen(true); }, [filled]);
  const str = (id: string) => String(v[id] ?? "");

  const photoRef = useRef<HTMLInputElement>(null);
  const [photoState, setPhotoState] = useState<"idle" | "busy" | "error">("idle");
  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoState("busy");
    try {
      setProductPhoto(await readPhotoFile(file));
      setPhotoState("idle");
      track("foto_adicionada");
    } catch {
      setPhotoState("error");
    }
    if (photoRef.current) photoRef.current.value = "";
  };

  // No computador a foto também entra colando (Ctrl+V / ⌘V, ex.: um print) ou
  // arrastando o arquivo pro campo. Colar vale com a seção aberta e sem
  // nenhuma gaveta/diálogo por cima; texto colado nos campos segue normal.
  const isDesktop = useIsDesktop();
  const [dragging, setDragging] = useState(false);
  const imageFrom = (data: DataTransfer | null) => Array.from(data?.files ?? []).find((f) => f.type.startsWith("image/"));
  useEffect(() => {
    if (!isDesktop || !open) return;
    const onPaste = (e: ClipboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      const file = imageFrom(e.clipboardData);
      if (!file) return;
      e.preventDefault();
      onPhoto(file);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  });
  const dropProps = isDesktop ? {
    onDragOver: (e: React.DragEvent) => { if (Array.from(e.dataTransfer.items).some((i) => i.kind === "file")) { e.preventDefault(); setDragging(true); } },
    onDragLeave: () => setDragging(false),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setDragging(false); onPhoto(imageFrom(e.dataTransfer)); },
  } : {};
  const pasteKey = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘V" : "Ctrl+V";

  return (
    <section id="secao-cliente" className="min-w-0" aria-labelledby="secao-cliente-title">
      <div>
        <h2 id="secao-cliente-title" className="text-[20px] font-bold leading-tight">{t("Dados para o cliente")}</h2>
        <p className="hint mt-1">{t("Opcional. Só no orçamento do cliente.")}</p>
        <button id="secao-cliente-abrir" type="button" className="link-acao mt-0.5 min-h-[44px]" onClick={() => setOpen((o) => !o)}
          aria-expanded={open} aria-controls="secao-cliente-campos" aria-labelledby="secao-cliente-title secao-cliente-abrir">
          {!open && !filled && <Plus size={16} weight="bold" aria-hidden="true" />}
          {open ? t("Esconder") : filled ? t("Ver dados preenchidos") : t("Adicionar nome, prazo e foto")}
        </button>
        <AnimatePresence initial={false}>
          {open && (
            <m.div id="secao-cliente-campos" key="campos" initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }} className="-mx-1 overflow-hidden px-1">
              <div className="flex flex-col gap-4 pb-1 pt-2">
                <InputField id="clientName" kind="text" label={t("Para quem é")} placeholder={t("Ex: Maria")} autoComplete="off"
                  value={str("clientName")} onChange={(x) => set("clientName", x)} />
                <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">
                  <InputField id="deliveryTime" kind="text" label={t("Prazo de entrega")} placeholder={t("Ex: 5 dias úteis")}
                    value={str("deliveryTime")} onChange={(x) => set("deliveryTime", x)} />
                  <InputField id="validityDays" kind="numeric" label={t("Validade do orçamento")} suffix={t("dias")} placeholder="7"
                    value={str("validityDays")} onChange={(x) => set("validityDays", x)} hint={t("Vazio = sem validade.")} />
                </div>
                <div className="flex flex-col gap-2">
                  <label htmlFor="notes" className="label">{t("Observações")}</label>
                  <textarea id="notes" rows={3} maxLength={500} placeholder={t("Ex: cor preta, acabamento lixado, pagamento no Pix.")}
                    value={str("notes")} onChange={(e) => set("notes", e.target.value)}
                    className="field-box min-h-[96px] resize-y py-3 text-[16px] leading-[1.45] text-ink outline-none" />
                </div>
                <div className="flex flex-col gap-2">
                  <span className="label">{t("Foto da peça")}</span>
                  <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3 transition-shadow" {...dropProps}
                    style={{ boxShadow: dragging ? "inset 0 0 0 2px var(--accent)" : "inset 0 0 0 1px var(--line)" }}>
                    <button type="button" onClick={() => photoRef.current?.click()} aria-label={productPhoto ? t("Trocar foto da peça") : t("Adicionar foto da peça")}
                      className="flex size-[72px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface" style={{ boxShadow: "inset 0 0 0 1px var(--line)" }}>
                      {productPhoto
                        ? <img src={productPhoto} alt={t("Foto da peça")} className="size-full object-cover" />
                        : <ImageSquare size={26} className="text-ink-3" aria-hidden="true" />}
                    </button>
                    <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                      <span className="text-[13px] leading-snug text-ink-3">
                        {dragging ? t("Solte a imagem aqui.") : isDesktop ? <>{t("Vai em destaque no PDF do cliente. Escolha, arraste ou cole com")} <kbd className="mono text-[12px]">{pasteKey}</kbd>.</> : t("Vai em destaque no PDF do cliente.")}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" className="btn btn-secondary min-h-[40px] px-4 text-[14px]" disabled={photoState === "busy"}
                          onClick={() => photoRef.current?.click()}>
                          {photoState === "busy" ? t("Carregando…") : productPhoto ? t("Trocar") : t("Adicionar foto")}
                        </button>
                        {productPhoto && (
                          <button type="button" className="icon-btn hover:text-danger" aria-label={t("Remover foto da peça")}
                            onClick={() => { setProductPhoto(null); setPhotoState("idle"); }}>
                            <Trash size={18} />
                          </button>
                        )}
                      </div>
                    </div>
                    <input ref={photoRef} type="file" accept="image/*" className="sr-only" aria-label={t("Escolher foto da peça")}
                      tabIndex={-1} onChange={(e) => onPhoto(e.target.files?.[0])} />
                  </div>
                  {photoState === "error" && <p className="error-text" role="alert">{t("Não foi possível ler essa imagem. Use uma foto JPG ou PNG.")}</p>}
                </div>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

// ---------------------------------------------------------
// BARRA FIXA DO CELULAR: as ações do orçamento, com o preço junto quando a
// etiqueta sai da tela. Sem preço ainda, mostra o que falta e o "Calcular".
// Some quando o teclado está aberto.
// ---------------------------------------------------------
function PriceDock({ calc, share, onCalculate, onJumpTo }: {
  calc: ReturnType<typeof useCalculator>; share: Compartilhar; onCalculate: () => void; onJumpTo: (id: string) => void;
}) {
  const { result, progress, pendingPro, demais } = calc;
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [panelVisible, setPanelVisible] = useState(true);
  const [typing, setTyping] = useState(false);
  const missing = progress.filter((p) => !p.done);
  // sem preço, com a etiqueta na tela, a barra só cobriria os primeiros campos
  const hidden = typing || (!result && panelVisible);

  useEffect(() => {
    const panel = document.getElementById("orcamento");
    if (!panel || !("IntersectionObserver" in window)) return;
    // "na tela" enquanto o preço aparece abaixo do cabeçalho
    const io = new IntersectionObserver(([e]) => setPanelVisible(e.isIntersecting), { rootMargin: "-150px 0px 0px 0px" });
    io.observe(panel);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    // teclado aberto = a área visível encolheu bem mais do que a barra do navegador encolhe.
    // Olhar só o foco não serve: no Android o "voltar" fecha o teclado e o campo continua em foco.
    const vv = window.visualViewport;
    if (!vv) return;
    let width = 0, tallest = 0;
    const measure = () => {
      if (vv.width * vv.scale !== width) { width = vv.width * vv.scale; tallest = 0; } // girou a tela
      const height = vv.height * vv.scale;
      tallest = Math.max(tallest, height);
      setTyping(tallest - height > 150);
    };
    measure();
    vv.addEventListener("resize", measure);
    return () => vv.removeEventListener("resize", measure);
  }, []);

  // o aviso de cookies (medicao.js, compartilhado entre os projetos) também
  // fica no rodapé da tela: enquanto ele estiver aberto, a barra sobe acima dele
  const [cookieOffset, setCookieOffset] = useState(0);
  useEffect(() => {
    const measure = () => {
      const box = document.getElementById("np3d-cookies");
      setCookieOffset(box ? window.innerHeight - box.getBoundingClientRect().top : 0);
    };
    measure();
    const mo = new MutationObserver(measure);
    mo.observe(document.body, { childList: true });
    window.addEventListener("resize", measure);
    return () => { mo.disconnect(); window.removeEventListener("resize", measure); };
  }, []);

  // reserva o espaço da barra (o toast e o rodapé ficam acima dela)
  useEffect(() => {
    const el = ref.current;
    const sync = () => {
      const visible = el && getComputedStyle(el).display !== "none";
      document.documentElement.style.setProperty("--dock-h", visible && !hidden ? `${el!.offsetHeight}px` : "0px");
    };
    sync();
    // a altura muda quando o preço ou o aviso entram na barra
    const ro = new ResizeObserver(sync);
    if (el) ro.observe(el);
    return () => { ro.disconnect(); document.documentElement.style.setProperty("--dock-h", "0px"); };
  }, [hidden]);

  return (
    <m.div ref={ref} data-dock className="barra-fixa fixed inset-x-0 bottom-0"
      style={{ zIndex: "var(--z-dock)", paddingBottom: cookieOffset ? `${cookieOffset + 8}px` : "max(12px, var(--safe-b))" }}
      initial={false} animate={{ y: hidden ? "110%" : "0%" }} transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 36 }}
      aria-hidden={hidden || undefined} inert={hidden}>
      <div className="mx-auto flex max-w-[640px] flex-col gap-2 px-4 pt-3">
        {result ? (
          <>
            {!share.ready ? <FaltaPreencher pendingPro={pendingPro} demais={demais} onJumpTo={onJumpTo} /> : null}
            {!panelVisible && (
              <button type="button" className="flex items-baseline justify-between gap-3 text-left" aria-label={t("Ver orçamento")}
                onClick={() => document.getElementById("orcamento")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" })}>
                <span className="min-w-0 truncate text-[14px] text-ink-2">
                  {[result.hasCustomName ? result.jobName : t("Preço"), result.quantity > 1 ? t("por peça") : ""].filter(Boolean).join(" · ")}
                </span>
                <span className="num text-[24px] font-extrabold leading-none text-accent-text">{brl(result.finalPrice)}</span>
              </button>
            )}
            <Acoes calc={calc} share={share} />
          </>
        ) : (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-ink-2">{missing.length ? t("Faltam {n} de {total}", { n: missing.length, total: progress.length }) : t("Tudo preenchido")}</p>
              <p className="truncate text-[15px] font-semibold">{missing.length ? missing.slice(0, 2).map((m) => m.label).join(", ") + (missing.length > 2 ? "…" : "") : t("Pronto pra calcular")}</p>
            </div>
            <button type="button" className="btn btn-primary min-h-[48px] px-5" onClick={onCalculate}>{t("Calcular")}</button>
          </div>
        )}
      </div>
    </m.div>
  );
}
