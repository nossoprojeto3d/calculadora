/* Painel do orçamento: preço ao vivo, composição, ações (WhatsApp, copiar, PDF, salvar). */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { ArrowCounterClockwise, CaretDown, CheckCircle, PencilSimple, Play, Storefront, Warning } from "@phosphor-icons/react";
import { brl, hasRounding, simboloMoeda, formatGrams, formatPrintTime, piecesLabel, proFieldId, sanitizeDecimal, type CalcResult } from "../lib/calc";
import { COMPANY_COST_IDS } from "../lib/data";
import { hasStoreBranding } from "../lib/cliente";
import { track } from "../lib/storage";
import type { Calculator } from "../lib/useCalculator";
import { t } from "../lib/i18n";
import { AnimatedPrice, useIsDesktop } from "./ui";
import { Acoes, type Compartilhar } from "./Acoes";

const SLICE_COLORS: Record<string, string> = {
  wear: "var(--c-wear)", labor: "var(--c-labor)", failure: "var(--c-failure)", packaging: "var(--c-packaging)",
  materials: "var(--c-materials)", shopee: "var(--c-shopee)", meli: "var(--c-meli)", shipping: "var(--c-shipping)",
  card: "var(--c-card)", commission: "var(--c-commission)", fixed: "var(--c-fixed)", taxes: "var(--c-taxes)",
};

/** Sem cor = subtotal de um grupo. */
interface Slice { label: string; value: number; color?: string; grupo?: "produto" | "empresa" }

/** Partes do preço: filamento, energia, cada custo profissional e lucro (só as maiores que zero). */
function buildSlices(r: CalcResult) {
  const slices: Slice[] = [
    { label: t("Filamento"), value: r.filamentCost, color: "var(--c-filament)", grupo: "produto" },
    { label: t("Energia"), value: r.energyCost, color: "var(--c-energy)", grupo: "produto" },
  ];
  if (r.proMode) r.proCosts.forEach((c) => slices.push({ label: t(c.label), value: c.value, color: SLICE_COLORS[c.id], grupo: COMPANY_COST_IDS.includes(c.id) ? "empresa" : "produto" }));
  slices.sort((a, b) => Number(a.grupo === "empresa") - Number(b.grupo === "empresa"));
  slices.push({ label: t("Lucro"), value: r.profit, color: "var(--c-profit)" });
  if (hasRounding(r)) slices.push({ label: t("Arredondamento"), value: r.roundingDiff, color: "var(--c-rounding)" });
  return slices.filter((s) => s.value > 0);
}

/** Com custo da empresa ligado, a lista ganha o subtotal de cada grupo antes das partes dele. */
function comSubtotais(slices: Slice[]): Slice[] {
  if (!slices.some((s) => s.grupo === "empresa")) return slices;
  const grupo = (g: Slice["grupo"], label: string): Slice[] => {
    const partes = slices.filter((s) => s.grupo === g);
    return [{ label, value: partes.reduce((soma, s) => soma + s.value, 0) }, ...partes];
  };
  return [...grupo("produto", t("Custo do produto")), ...grupo("empresa", t("Custo da empresa")), ...slices.filter((s) => !s.grupo)];
}

/** Preço comprido sai em letra menor, para caber na etiqueta. */
function classeDoPreco(valor: number) {
  const letras = brl(valor).length;
  return letras > 14 ? "preco-enorme" : letras > 10 ? "preco-longo" : "";
}

export function ResultPanel({ calc, share, onJumpTo, onOpenSettings, onExample }: {
  calc: Calculator; share: Compartilhar; onJumpTo: (id: string) => void; onOpenSettings: () => void; onExample: () => void;
}) {
  const { result: r, progress, settings, state, storeLogo, pendingPro, demais } = calc;
  const { ready, version, setVersion, forClient } = share;
  const desktop = useIsDesktop();
  // no celular a etiqueta fica no alto e só com o preço: custos e lucro abrem no toque
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  // preço de venda próprio: o lápis abre um campo; vazio ou 0 volta ao sugerido
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const editRef = useRef<HTMLInputElement>(null);
  const cancelEdit = useRef(false);
  const startEdit = () => {
    if (!r) return;
    setDraft(r.finalPrice.toFixed(2).replace(".", ","));
    cancelEdit.current = false;
    setEditing(true);
  };
  useEffect(() => { if (editing) { editRef.current?.focus(); editRef.current?.select(); } }, [editing]);
  const commitEdit = () => {
    if (!editing) return;
    setEditing(false);
    if (cancelEdit.current || !r) return;
    const value = parseFloat(sanitizeDecimal(draft)) || 0;
    // igual ao sugerido = sem preço próprio
    if (value <= 0 || Math.abs(value - r.suggestedPrice) < 0.005) calc.set("salePrice", "");
    else if (Math.abs(value - r.finalPrice) >= 0.005) {
      calc.set("salePrice", value.toFixed(2));
      track("preco_editado", { modo: state.mode });
    }
  };
  // sem resultado (faltou um dado), fecha o campo
  useEffect(() => { if (!r) setEditing(false); }, [r]);

  // No computador o painel fica numa coluna fixa com a altura da tela. Se o
  // conteúdo não couber, compacta em até 2 níveis (data-density, ver
  // styles.css); só depois disso a área do meio ganha rolagem própria.
  const sectionRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fit = () => {
    // o nível vai na coluna inteira (aside), pra compactar também o seletor de modo
    const el = sectionRef.current?.parentElement;
    const sc = scrollRef.current;
    if (!el || !sc) return;
    if (!window.matchMedia("(min-width: 1024px)").matches) { el.removeAttribute("data-density"); return; }
    let d = 0;
    el.dataset.density = "0";
    while (sc.scrollHeight > sc.clientHeight + 1 && d < 3) el.dataset.density = String(++d);
  };
  // mede de novo quando as animações de troca terminam (no meio delas o
  // conteúdo fica maior por um instante e a medição exagerava a compactação)
  const refitTimer = useRef<number | undefined>(undefined);
  const scheduleRefit = () => {
    window.clearTimeout(refitTimer.current);
    refitTimer.current = window.setTimeout(fit, 600);
  };
  useLayoutEffect(() => { fit(); scheduleRefit(); });
  useEffect(() => {
    // ajusta no próximo quadro: mudar o layout dentro do próprio observador
    // gera o aviso "ResizeObserver loop" no Safari
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { fit(); scheduleRefit(); });
    });
    if (scrollRef.current?.firstElementChild) ro.observe(scrollRef.current.firstElementChild);
    if (sectionRef.current?.parentElement) ro.observe(sectionRef.current.parentElement);
    return () => { ro.disconnect(); cancelAnimationFrame(frame); window.clearTimeout(refitTimer.current); };
  }, []);

  const done = progress.filter((p) => p.done).length;
  const slices = r ? buildSlices(r) : [];
  const total = slices.reduce((s, x) => s + x.value, 0);

  const name = !r ? t("Preço sugerido")
    : [r.customPrice ? t("Seu preço") : r.hasCustomName ? r.jobName : r.quantity > 1 ? t("Preço") : t("Preço sugerido"), r.quantity > 1 ? t("por peça") : ""].filter(Boolean).join(" · ");

  return (
    <section id="orcamento" ref={sectionRef} className="etiqueta-sombra" aria-label={t("Orçamento")} aria-live="polite">
      <div className="etiqueta rp-pad">
        <div ref={scrollRef} className="lg:min-h-0 lg:flex-[0_1_auto] lg:overflow-y-auto">
          <div>
            <p className="truncate text-center text-[18px] font-semibold">{name}</p>
            {editing ? (
              <form className="my-2 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); commitEdit(); }}>
                <label className="field-box flex min-w-0 flex-1 items-center gap-1.5" style={{ boxShadow: "inset 0 0 0 1.5px var(--accent)" }}>
                  <span className="num text-[22px] font-semibold text-ink-3">{simboloMoeda()}</span>
                  <input ref={editRef} id="salePrice" inputMode="decimal" autoComplete="off" aria-label={t("Seu preço de venda")}
                    className="num min-w-0 flex-1 bg-transparent text-[30px] font-semibold text-ink outline-none"
                    value={draft} onChange={(e) => setDraft(e.target.value.replace(/[^\d,.]/g, ""))}
                    onBlur={commitEdit} onKeyDown={(e) => { if (e.key === "Escape") { cancelEdit.current = true; e.currentTarget.blur(); } }} />
                </label>
                <button type="submit" className="btn btn-primary min-h-[52px] px-4 text-[15px]" onMouseDown={(e) => e.preventDefault()}>OK</button>
              </form>
            ) : (
              <AnimatedPrice value={r ? r.finalPrice : 0} id="precoFinal"
                className={`num rp-price preco ${classeDoPreco(r ? r.finalPrice : 0)} ${r ? "text-accent-text" : "text-line-strong"}`} />
            )}

            {/* uma linha só, sempre com a mesma altura: no celular o formulário vem embaixo e não pode pular */}
            <div className="flex min-h-[36px] flex-wrap items-center justify-center gap-x-3 text-center text-[14px] text-ink-2">
              {!r ? <span>{t("Preencha os dados e o preço aparece aqui, ao vivo.")}</span> : (
                <>
                  {r.quantity > 1 && <span>{piecesLabel(r.quantity)} = <strong className="num font-semibold text-ink">{brl(r.plateTotal)}</strong></span>}
                  {r.customPrice && <span>{t("Sugerido")} <span className="num">{brl(r.suggestedPrice)}</span></span>}
                  {r.customPrice && (
                    <button type="button" onClick={() => calc.set("salePrice", "")} className="link-acao">
                      <ArrowCounterClockwise size={14} aria-hidden="true" />{t("Usar sugerido")}
                    </button>
                  )}
                  {!editing && (
                    <button type="button" onClick={startEdit} className="link-acao" aria-label={t("Editar preço de venda")}>
                      <PencilSimple size={15} aria-hidden="true" />{t("Editar preço")}
                    </button>
                  )}
                </>
              )}
            </div>
            {r && r.profit < 0 && (
              <p className="flex items-center justify-center gap-1.5 text-[14px] font-medium text-danger" role="status">
                <Warning size={16} className="shrink-0" aria-hidden="true" />
                <span>{t("Abaixo do custo: prejuízo de")} <span className="num">{brl(-r.profit)}</span>{r.quantity > 1 ? ` ${t("por peça")}` : ""}.</span>
              </p>
            )}

            {/* quem recebe: vale para o WhatsApp, o copiar e o PDF */}
            <p id="versoes-titulo" className="rp-mt mt-2 mb-1.5 text-center text-[13.5px] text-ink-2">{t("Quem vai receber o orçamento?")}</p>
            <div className="versoes" role="radiogroup" aria-labelledby="versoes-titulo">
              {(["cliente", "completo"] as const).map((v) => (
                <button key={v} type="button" role="radio" aria-checked={version === v}
                  // no celular, o cliente pode estar olhando a tela: recolhe custos e lucro
                  onClick={() => { setVersion(v); if (v === "cliente") setOpen(false); }}>
                  {v === "cliente" ? t("Cliente") : t("Eu (completo)")}
                </button>
              ))}
            </div>
            {forClient && !hasStoreBranding(settings, storeLogo) && (
              <button type="button" onClick={onOpenSettings} className="rp-reminder lembrete rp-mt">
                <Storefront size={18} className="shrink-0 text-accent-text" aria-hidden="true" />
                <span className="flex-1">{t("Coloque o nome e o logo da sua loja no orçamento.")}</span>
                <span className="font-semibold text-accent-text">{t("Configurar")}</span>
              </button>
            )}

            {!desktop && (r ? (
              <button type="button" className="link-acao mx-auto mt-2 flex" aria-expanded={open} aria-controls="orcamento-detalhes" onClick={() => setOpen((o) => !o)}>
                {open ? t("Esconder custos e lucro") : t("Ver custos e lucro")}
                <CaretDown size={15} className={`transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
              </button>
            ) : (
              <button type="button" className="link-acao mx-auto mt-2 flex" onClick={onExample}>
                <Play size={13} weight="fill" aria-hidden="true" />{t("Ver um exemplo preenchido")}
              </button>
            ))}

            {(desktop || (open && r)) && (
              <div id="orcamento-detalhes">
                <AnimatePresence mode="wait" initial={false}>
                  {!r ? (
                    <m.div key="empty" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: 0.2 }}>
                      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                        <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${(done / progress.length) * 100}%` }} />
                      </div>
                      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 rp-mt">
                        {progress.map((p) => (
                          <li key={p.id}>
                            <button type="button" onClick={() => onJumpTo(p.id)} disabled={p.done}
                              className={`rp-check flex min-h-[36px] w-full items-center gap-2 rounded-lg text-left text-[14.5px] ${p.done ? "text-ink-3" : "text-ink hover:text-accent-text"}`}>
                              {p.done
                                ? <CheckCircle size={17} weight="fill" className="shrink-0 text-ok" aria-hidden="true" />
                                : <span className="size-[15px] shrink-0 rounded-full" style={{ boxShadow: "inset 0 0 0 1.5px var(--line-strong)" }} aria-hidden="true" />}
                              <span className={p.done ? "line-through decoration-ink-3/50" : undefined}>{p.label}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </m.div>
                  ) : (
                    <m.div key="body" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: 0.25 }}>
                      <dl className="mt-4 grid grid-cols-3 gap-3 rp-mt">
                        {[
                          { k: t("Custo"), v: brl(r.totalCost) },
                          { k: t("Lucro"), v: brl(r.profit) },
                          { k: t("Lucro/hora"), v: r.totalHours > 0 ? brl(r.profit / r.totalHours) : "-" },
                        ].map((s) => (
                          <div key={s.k} className="min-w-0">
                            <dt className="text-[13px] text-ink-3">{s.k}</dt>
                            <dd className={`num truncate text-[16px] font-semibold ${r.profit < 0 && s.k !== t("Custo") ? "text-danger" : ""}`}>{s.v}</dd>
                          </div>
                        ))}
                      </dl>
                      {total > 0 && (
                        <>
                          <div className="rp-mt mt-4 flex h-3.5 gap-[3px]" role="img" aria-label={t("Composição do preço")}>
                            {slices.map((s) => (
                              <span key={s.label} className="h-full rounded-[2px] transition-[flex-grow] duration-500 ease-[var(--ease-out-soft)]"
                                style={{ flexGrow: s.value, flexBasis: 0, background: s.color }} title={s.label} />
                            ))}
                          </div>
                          <ul className="mt-2 flex flex-col">
                            {/* arredondamento para baixo: sem fatia na barra, mas a lista fecha com o preço */}
                            {[...comSubtotais(slices), ...(hasRounding(r) && r.roundingDiff < 0 ? [{ label: t("Arredondamento"), value: r.roundingDiff, color: "var(--c-rounding)" }] : [])].map((s) => (
                              <li key={s.label} className="rp-row flex min-h-[28px] items-center gap-1.5 text-[15px] min-[360px]:gap-2.5">
                                {s.color && <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: s.color }} aria-hidden="true" />}
                                <span className={`min-w-0 flex-1 truncate ${s.color ? "" : "font-semibold"}`}>{s.label}</span>
                                <span className="num text-[13px] text-ink-3">{Math.round((s.value / total) * 100)}%</span>
                                <span className="num min-w-[76px] whitespace-nowrap text-right font-semibold min-[360px]:min-w-[92px]">{brl(s.value)}</span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                      <p className="num rp-mt rp-hide2 mt-3 text-[13px] text-ink-3">
                        {[
                          r.quantity > 1 ? `${t("Mesa:")} ${piecesLabel(r.quantity)}` : "",
                          `${formatGrams(r.grams)} g`,
                          r.quantity > 1 ? "" : `${r.energyKwh.toFixed(2).replace(".", ",")} kWh`,
                          formatPrintTime(r.hours, r.minutes),
                        ].filter(Boolean).join(" · ")}
                      </p>
                    </m.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>

        {desktop && (
          <div className="rp-mt mt-4 flex flex-none flex-col gap-2.5">
            {r && !ready && <FaltaPreencher pendingPro={pendingPro} demais={demais} onJumpTo={onJumpTo} />}
            <Acoes calc={calc} share={share} />
          </div>
        )}
      </div>
    </section>
  );
}

/** Custo profissional ligado e vazio: o preço ainda não conta com ele. */
export function FaltaPreencher({ pendingPro, demais, onJumpTo }: { pendingPro: Calculator["pendingPro"]; demais: boolean; onJumpTo: (id: string) => void }) {
  if (!pendingPro.length) return null;
  return (
    <button type="button" onClick={() => onJumpTo(proFieldId(pendingPro[0].id))} className="rp-reminder lembrete">
      <Warning size={18} className="shrink-0" aria-hidden="true" />
      <span className="flex-1">{demais ? t("As porcentagens somam quase todo o preço ou mais: diminua alguma.") : <>{t("Falta preencher:")} {pendingPro.map((c) => t(c.label)).join(", ")}. {t("O preço ainda não conta")} {pendingPro.length > 1 ? t("esses custos") : t("esse custo")}.</>}</span>
      <span className="font-semibold text-accent-text">{demais ? t("Ajustar") : t("Preencher")}</span>
    </button>
  );
}
