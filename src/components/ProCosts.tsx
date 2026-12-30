/* Custos do modo Profissional: cada item liga/desliga e só entra na conta se ligado. */
import { Fragment, useEffect, useState } from "react";
import { GearSix, Info } from "@phosphor-icons/react";
import { COMPANY_COST_IDS, MELI_CLASSICO_OPTIONS, MELI_PREMIUM_EXTRA, MELI_WEIGHT_OPTIONS, PRO_COSTS, SHOPEE_TIERS, type FeeTier, type ProCost } from "../lib/data";
import {
  getPlateQty, brl, computeAutoWearValue, computeMeliFee, computeShopeeFee, getEffectiveHourlyRate,
  getMeliAdTypeRate, getMeliShipping, proFieldId, proToggleId, simboloMoeda,
} from "../lib/calc";
import { t } from "../lib/i18n";
import { track } from "../lib/storage";
import type { Calculator } from "../lib/useCalculator";
import { InputField } from "./ui";

const DICA_LARGURA = 300;

/** Sem espaço embaixo (fim da tela ou barra fixa do celular), o balão abre para cima. */
const caberNaTela = (el: HTMLElement | null) => {
  if (!el) return;
  const barra = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--dock-h")) || 0;
  if (el.getBoundingClientRect().bottom > window.innerHeight - barra) el.style.translate = "0 calc(-100% - 44px)"; // 44px = altura do "i"
};

export function ProCosts({ calc, onOpenSettings }: { calc: Calculator; onOpenSettings: () => void }) {
  const { state, resolved, demais, toggle } = calc;
  const isOn = (cost: ProCost) => state.values[proToggleId(cost.id)] === true;
  const shown = (cost: ProCost) => {
    const value = Number(resolved[proFieldId(cost.id)] ?? 0);
    if (!(value > 0)) return null;
    return cost.unit === "percent" ? `${String(value).replace(".", ",")}%` : cost.unit === "laborMinutes" ? `${String(value).replace(".", ",")} min` : brl(value);
  };
  // um balão por vez: o mouse mostra enquanto está em cima; o clique ou o toque fixa
  const [dica, setDica] = useState<{ id: string; fixa: boolean; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!dica) return;
    const fora = (e: PointerEvent) => { if (!(e.target as Element).closest?.("[data-dica]")) setDica(null); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setDica(null); };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("pointerdown", fora); document.removeEventListener("keydown", tecla); };
  }, [dica]);
  const abrirDica = (id: string, el: HTMLElement, fixa: boolean) => {
    const caixa = el.offsetParent as HTMLElement;
    const largura = Math.min(DICA_LARGURA, caixa.clientWidth);
    const x = Math.min(Math.max(el.offsetLeft + el.offsetWidth / 2 - largura / 2, 0), caixa.clientWidth - largura);
    setDica({ id, fixa, x, y: el.offsetTop + el.offsetHeight });
  };
  const botaoDica = (id: string, nome: string, classe: string) => (
    <button type="button" data-dica={id} className={`flex h-11 shrink-0 items-center justify-center ${classe}`} aria-label={nome}
      aria-expanded={dica?.id === id} aria-describedby={dica?.id === id ? `dica-${id}` : undefined}
      onClick={(e) => { if (dica?.id === id && dica.fixa) setDica(null); else abrirDica(id, e.currentTarget, true); }}
      onPointerEnter={(e) => { if (e.pointerType === "mouse" && !dica?.fixa) abrirDica(id, e.currentTarget, false); }}
      onPointerLeave={() => setDica((d) => (d?.fixa ? d : null))}><Info size={16} aria-hidden="true" /></button>
  );
  const balao = (id: string, texto: string) => dica?.id === id && (
    <p ref={caberNaTela} id={`dica-${id}`} role="tooltip" className="dica" style={{ left: dica.x, top: dica.y, width: `min(${DICA_LARGURA}px, 100%)` }}>{texto}</p>
  );
  const grupo = (custos: ProCost[]) => (
    <>
      <div className="flex flex-wrap gap-2">
        {custos.map((cost) => (
          <div key={cost.id} className="flex max-w-full">
          <button id={proToggleId(cost.id)} type="button" role="switch" aria-checked={isOn(cost)} aria-label={t(cost.label)}
            className="chip !pr-10" onClick={() => { if (!isOn(cost)) track("custo_ligado", { opcao: cost.id }); toggle(cost.id, !isOn(cost)); }}>
            {t(cost.label)}{isOn(cost) && shown(cost) && <strong className="num font-semibold">{shown(cost)}</strong>}
          </button>
          {/* fica por cima do canto direito do chip */}
          {botaoDica(cost.id, t("O que é {custo}?", { custo: t(cost.label) }), `-ml-10 w-10 ${isOn(cost) ? "text-accent-ink" : "text-ink-3"}`)}
          </div>
        ))}
      </div>
      {custos.map((cost) => <Fragment key={cost.id}>{balao(cost.id, t(cost.hint))}</Fragment>)}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 empty:hidden">
        {custos.filter(isOn).map((cost) => (
          <div key={cost.id} className="cartao flex flex-col gap-3 md:last:odd:col-span-2" data-field={proFieldId(cost.id)}>
            <h3 className="text-[16px] font-semibold">{t(cost.label)}</h3>
            <CostBody cost={cost} calc={calc} hasError={state.errors.includes(proFieldId(cost.id))} onOpenSettings={onOpenSettings} />
          </div>
        ))}
      </div>
    </>
  );
  return (
    <>
      <div role="group" aria-labelledby="custos-produto" className="relative flex flex-col gap-3">
        <div className="flex items-center">
          <h3 id="custos-produto" className="label">{t("Custos do produto")}</h3>
          {botaoDica("produto", t("O que são custos do produto?"), "-my-3 w-11 text-ink-3")}
        </div>
        {balao("produto", t("O que você gasta para fazer a peça e deixar pronta. O filamento e a energia já entram sozinhos."))}
        {grupo(PRO_COSTS.filter((c) => !COMPANY_COST_IDS.includes(c.id)))}
      </div>
      <div role="group" aria-labelledby="custos-empresa" className="relative flex flex-col gap-3">
        <div className="flex items-center">
          <h3 id="custos-empresa" className="label">{t("Custos da empresa")}</h3>
          {botaoDica("empresa", t("O que são custos da empresa?"), "-my-3 w-11 text-ink-3")}
        </div>
        {balao("empresa", t("É o que você paga para vender e manter o negócio, mesmo sem estar na peça: taxa do cartão ou do marketplace, frete, comissão, impostos e custos fixos, como aluguel, internet, assinaturas, ferramentas e divulgação. Saem de cada venda, por isso quase todos são uma % do preço."))}
        {demais && <p className="error-text" role="alert">{t("As porcentagens somam quase todo o preço ou mais: diminua alguma.")}</p>}
        {grupo(PRO_COSTS.filter((c) => COMPANY_COST_IDS.includes(c.id)))}
      </div>
    </>
  );
}

function CostBody({ cost, calc, hasError, onOpenSettings }: { cost: ProCost; calc: Calculator; hasError: boolean; onOpenSettings: () => void }) {
  const { state, settings, set } = calc;
  const v = state.values;
  const fieldId = proFieldId(cost.id);
  const errorText = hasError ? (cost.errorText ? t(cost.errorText) : t("Informe o valor de {custo}.", { custo: t(cost.label).toLowerCase() })) : null;

  if (cost.id === "shopee") return <ShopeeBody calc={calc} error={errorText} />;
  if (cost.id === "meli") return <MeliBody calc={calc} error={errorText} />;

  let hint: React.ReactNode; // só o que depende dos números; a explicação do custo fica no "i"
  if (cost.id === "wear") {
    const d = computeAutoWearValue(v);
    if (d) {
      hint = t("Estimativa: {moeda} {preco} (preço médio) ÷ {vida}h (vida útil) × {horas}h{minutos}{pecas} = {valor}{porPeca}. Pode editar.", {
        moeda: simboloMoeda(),
        preco: d.printer.avgPurchasePrice.toLocaleString("pt-BR", { maximumFractionDigits: 0 }),
        vida: d.printer.avgLifespanHours.toLocaleString("pt-BR"),
        horas: d.hours,
        minutos: String(d.minutes).padStart(2, "0"),
        pecas: d.qty > 1 ? t(" ÷ {n} peças", { n: d.qty }) : "",
        valor: brl(d.value),
        porPeca: d.qty > 1 ? t(" por peça") : "",
      });
    } else if (v.printerSelect === "custom" && !(parseFloat(String(v.customPrinterPrice)) > 0)) {
      hint = t("Pra calcular sozinho, informe quanto a impressora custou (em “Outra impressora”), ou digite o valor.");
    }
  }
  if (cost.id === "shipping" && v[proToggleId("meli")] && state.meliTier === null) {
    hint = t("O envio do Mercado Livre já está na taxa: não some aqui de novo.");
  }
  if (cost.id === "card" && (v[proToggleId("shopee")] || v[proToggleId("meli")])) {
    hint = t("A Shopee e o Mercado Livre já cobram o pagamento na taxa deles: não some aqui de novo.");
  }
  if (cost.id === "labor") {
    const { rate, isDefault } = getEffectiveHourlyRate(settings);
    const minutes = parseFloat(String(v[fieldId])) || 0;
    const qty = getPlateQty(v);
    const total = brl((rate / 60) * minutes / qty);
    // várias peças na mesa: o preparo é da mesa inteira e se divide entre elas
    const perPlate = qty > 1 ? t(" ÷ {n} peças", { n: qty }) : null;
    hint = isDefault ? (
      <>
        {t("{min}min × {taxa}/h", { min: minutes, taxa: brl(rate) })}{perPlate} = <strong className="font-medium text-ink-2">{total}</strong>. {t("Usando o valor-hora padrão de {taxa}, que pode estar longe da sua realidade.", { taxa: brl(rate) })}{" "}
        <button type="button" onClick={onOpenSettings} className="inline-flex items-center gap-1 font-medium text-accent-text underline-offset-4 hover:underline">
          <GearSix size={14} aria-hidden="true" />{t("Configurar meu valor-hora")}
        </button>
      </>
    ) : (
      <>{t("{min}min × {taxa}/h (seu valor-hora)", { min: minutes, taxa: brl(rate) })}{perPlate} = <strong className="font-medium text-ink-2">{total}</strong> {t("de mão de obra")}{qty > 1 ? t(" por peça") : ""}.</>
    );
  }

  const prefix = cost.unit === "currency" ? simboloMoeda() : undefined;
  const suffix = cost.unit === "percent" ? "%" : cost.unit === "laborMinutes" ? "min" : undefined;
  const sugestao = (n: number) => prefix ? brl(n) : `${String(n).replace(".", ",")}${suffix === "min" ? " min" : "%"}`;

  return (
    <>
      <InputField
        id={fieldId}
        label={cost.id === "labor" && getPlateQty(v) > 1 ? t("Tempo de preparo da mesa") : cost.fieldLabel ? t(cost.fieldLabel) : cost.fieldLabel}
        ariaLabel={cost.fieldLabel ? undefined : t(cost.label)}
        value={String(v[fieldId] ?? "")}
        onChange={(x) => set(fieldId, x)}
        prefix={prefix}
        suffix={suffix}
        placeholder={cost.placeholder}
        kind={cost.unit === "laborMinutes" ? "decimal" : "decimal"}
        error={errorText}
        hint={cost.shortcuts ? undefined : hint}
      />
      {cost.shortcuts && (
        <>
          <div className="flex flex-wrap gap-2">
            {cost.shortcuts.map((s) => (
              <button key={s} type="button" className="chip" aria-pressed={String(v[fieldId]).trim() === String(s)}
                onClick={() => set(fieldId, String(s))}>{sugestao(s)}</button>
            ))}
          </div>
          {hint && <p className="hint">{hint}</p>}
        </>
      )}
    </>
  );
}

/** Cartão de faixa (Shopee / Mercado Livre). */
function TierOption({ active, onClick, title, detail }: { active: boolean; onClick: () => void; title: string; detail?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className="flex min-h-[52px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all active:scale-[0.99]"
      style={{
        background: active ? "var(--accent-soft)" : "var(--surface)",
        boxShadow: active ? "inset 0 0 0 1.5px var(--accent)" : "inset 0 0 0 1px var(--line)",
      }}>
      <span className="relative flex size-[18px] shrink-0 items-center justify-center rounded-full"
        style={{ boxShadow: `inset 0 0 0 ${active ? 5 : 1.5}px ${active ? "var(--accent)" : "var(--line-strong)"}` }} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-medium">{title}</span>
        {detail && <span className="block text-[13px] text-ink-3">{detail}</span>}
      </span>
    </button>
  );
}

function FeeSummary({ fee }: { fee: { feeValue: number; finalPrice: number } | null }) {
  if (!fee || !(fee.feeValue > 0)) return null;
  return (
    <p className="hint">
      {t("Taxa de")} <strong className="num font-medium text-ink">{brl(Number(fee.feeValue.toFixed(2)))}</strong>{t(", já embutida no preço.")}
    </p>
  );
}

function CustomRate({ prefix, calc, pctPlaceholder }: { prefix: "proShopee" | "proMeli"; calc: Calculator; pctPlaceholder: string }) {
  const { state, set } = calc;
  return (
    <div className="grid grid-cols-2 gap-3">
      <InputField id={`${prefix}CustomPct`} label={t("Comissão")} suffix="%" placeholder={pctPlaceholder}
        value={String(state.values[`${prefix}CustomPct`] ?? "")} onChange={(x) => set(`${prefix}CustomPct`, x)} />
      <InputField id={`${prefix}CustomFixed`} label={t("Valor fixo")} prefix={simboloMoeda()} placeholder="4,50"
        value={String(state.values[`${prefix}CustomFixed`] ?? "")} onChange={(x) => set(`${prefix}CustomFixed`, x)} />
    </div>
  );
}

/** Nome da faixa: "Abaixo de R$ 9,00", "De R$ 9,00 a R$ 79,99", "A partir de R$ 200,00". */
const tierName = ({ min, max }: FeeTier) =>
  min === 0 ? t("Abaixo de {valor}", { valor: brl(max, "BRL") })
    : max === Infinity ? t("A partir de {valor}", { valor: brl(min, "BRL") })
    : t("De {min} a {max}", { min: brl(min, "BRL"), max: brl(max - 0.01, "BRL") });

function ShopeeBody({ calc, error }: { calc: Calculator; error: string | null }) {
  const { state, settings, setShopeeTier } = calc;
  const fee = computeShopeeFee(state.values, state.mode, settings, state.shopeeTier);
  const auto = computeShopeeFee(state.values, state.mode, settings, null)?.tier ?? SHOPEE_TIERS[0];
  const rate = auto.min === 0 ? t("20% + metade do preço") : t("{pct}% + {valor} fixo", { pct: auto.commissionPct, valor: brl(auto.fixedFee, "BRL") });
  return (
    <>
      <div className="flex flex-col gap-2" role="group" aria-label={t("Faixa de preço da Shopee")}>
        <TierOption active={state.shopeeTier === null} onClick={() => setShopeeTier(null)}
          title={t("Automática, pelo preço")} detail={`${tierName(auto)}: ${rate}`} />
        <TierOption active={state.shopeeTier === "custom"} onClick={() => setShopeeTier("custom")} title={t("Personalizado")} />
      </div>
      {state.shopeeTier === "custom" && <CustomRate prefix="proShopee" calc={calc} pctPlaceholder="20" />}
      {error ? <p className="error-text" role="alert">{error}</p> : <FeeSummary fee={fee} />}
    </>
  );
}

/** Comissão do Mercado Livre pela categoria: sem escolha vale a maior. */
function MeliComissao({ calc }: { calc: Calculator }) {
  const { state, set } = calc;
  const [open, setOpen] = useState(false);
  const { adType, commissionPct, chosen } = getMeliAdTypeRate(state.values);
  const extra = adType === "premium" ? MELI_PREMIUM_EXTRA : 0;
  const pct = (n: number) => `${n.toLocaleString("pt-BR")}%`;
  return (
    <div>
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1">
          <span className="num block text-[14.5px] font-medium">{t("Comissão: {pct}", { pct: pct(commissionPct) })}</span>
          <span className="block text-[13px] text-ink-3">{chosen ? t("Da categoria, escolhida por você") : t("A maior; a sua categoria pode ser menos")}</span>
        </p>
        <button type="button" className="link-acao shrink-0" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t("Fechar") : t("Mudar comissão")}
        </button>
      </div>
      {open && (
        <>
          <div className="mt-2.5 grid grid-cols-3 gap-2" role="group" aria-label={t("Comissão da categoria")}>
            {MELI_CLASSICO_OPTIONS.map((n) => (
              <button key={n} type="button" className="chip justify-center !px-0" aria-pressed={chosen === n}
                onClick={() => set("proMeliPct", chosen === n ? "" : String(n))}>{pct(n + extra)}</button>
            ))}
          </div>
          <a className="link-acao mt-2 inline-block" href="https://www.mercadolivre.com.br/landing/custos-de-venda/tarifas-de-venda" target="_blank" rel="noopener noreferrer">
            {t("Ver a da minha categoria no Mercado Livre")}
          </a>
        </>
      )}
    </div>
  );
}

/** "300 g", "1,5 kg" */
const weightLabel = (kg: number) => kg < 1 ? `${Math.round(kg * 1000)} g` : `${kg.toLocaleString("pt-BR")} kg`;

/** Envio pago pelo vendedor: sai do peso da peça, e "Mudar peso" troca. */
function MeliShipping({ calc, value }: { calc: Calculator; value: number }) {
  const { state, set } = calc;
  const [open, setOpen] = useState(false);
  const { maxKg, chosen } = getMeliShipping(state.values);
  const peso = weightLabel(maxKg);
  return (
    <div>
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1">
          <span className="num block text-[14.5px] font-medium">{t("Envio: {valor}", { valor: brl(value, "BRL") })}</span>
          <span className="block text-[13px] text-ink-3">
            {chosen ? t("Pacote de até {peso}, escolhido por você", { peso }) : t("Pacote de até {peso}, pelo peso da peça", { peso })}
          </span>
        </p>
        <button type="button" className="link-acao shrink-0" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t("Fechar") : t("Mudar peso")}
        </button>
      </div>
      {open && (
        <>
          <div className="mt-2.5 grid grid-cols-3 gap-2" role="group" aria-label={t("Peso do pacote pronto")}>
            {MELI_WEIGHT_OPTIONS.map((kg) => {
              const on = chosen && maxKg === kg;
              return (
                <button key={kg} type="button" className="chip justify-center !px-0" aria-pressed={on}
                  onClick={() => set("proMeliWeight", on ? "" : String(kg))}>{t("até {peso}", { peso: weightLabel(kg) })}</button>
              );
            })}
          </div>
          <p className="hint mt-2">{t("Caixa grande e leve paga pelo tamanho: altura × largura × profundidade (cm) ÷ 6000 = kg.")}</p>
          <p className="hint mt-1">{t("Vale para Full, Coleta e Agências, com reputação verde ou sem reputação. Nos outros casos, use Personalizado.")}</p>
        </>
      )}
    </div>
  );
}

function MeliBody({ calc, error }: { calc: Calculator; error: string | null }) {
  const { state, settings, set, setMeliTier } = calc;
  const { adType, commissionPct } = getMeliAdTypeRate(state.values);
  const fee = computeMeliFee(state.values, state.mode, settings, state.meliTier);
  const auto = computeMeliFee(state.values, state.mode, settings, null);
  return (
    <>
      <div className="versoes" role="radiogroup" aria-label={t("Tipo de anúncio")}>
        {(["classico", "premium"] as const).map((ad) => (
          <button key={ad} type="button" role="radio" aria-checked={adType === ad} onClick={() => set("proMeliAdType", ad)}>
            {ad === "classico" ? t("Clássico") : t("Premium")}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2" role="group" aria-label={t("Faixa de preço do Mercado Livre")}>
        <TierOption active={state.meliTier === null} onClick={() => setMeliTier(null)}
          title={t("Automática, pelo preço")} detail={auto ? `${tierName(auto.tier)}: ${t("{pct}% + envio", { pct: commissionPct.toLocaleString("pt-BR") })}` : undefined} />
        <TierOption active={state.meliTier === "custom"} onClick={() => setMeliTier("custom")} title={t("Personalizado")} />
      </div>
      {state.meliTier === "custom" && <CustomRate prefix="proMeli" calc={calc} pctPlaceholder="19" />}
      {state.meliTier === null && <MeliComissao calc={calc} />}
      {/* na faixa mais barata o envio é metade do preço, e não um valor fixo */}
      {state.meliTier === null && auto && auto.finalPrice > 0 && <MeliShipping calc={calc} value={auto.tier.fixedFee || auto.finalPrice / 2} />}
      {error ? <p className="error-text" role="alert">{error}</p> : <FeeSummary fee={fee} />}
    </>
  );
}
