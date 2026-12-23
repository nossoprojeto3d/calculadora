/* Outras cores da mesma impressão e a purga (material perdido na troca de cor). */
import { Plus, Trash } from "@phosphor-icons/react";
import { EXTRA_FILAMENTS_MAX, getExtraFilaments, simboloMoeda, type ExtraFilament } from "../lib/calc";
import { t } from "../lib/i18n";
import type { Calculator } from "../lib/useCalculator";
import { InputField } from "./ui";

export function Cores({ calc }: { calc: Calculator }) {
  const { state, set, setExtraFilaments } = calc;
  const lista = getExtraFilaments(state.values);
  const mudar = (i: number, campo: Partial<ExtraFilament>) => setExtraFilaments(lista.map((x, j) => (j === i ? { ...x, ...campo } : x)));
  const erro = state.errors.includes("extraFilaments");
  const precoPrincipal = String(state.values.pricePerKg ?? "").replace(".", ",");

  return (
    <div id="extraFilaments" tabIndex={-1} data-field="extraFilaments" className="flex flex-col gap-3 outline-none">
      {lista.map((x, i) => (
        <div key={i} className="flex flex-col gap-2" role="group" aria-label={t("Cor {n}", { n: i + 2 })}>
          <span className="flex items-center gap-2 text-[14.5px] font-medium text-ink-2">
            {x.cor && <span className="size-4 rounded-full" style={{ background: x.cor, boxShadow: "0 0 0 1px var(--line-strong)" }} aria-hidden="true" />}
            {t("Cor {n}", { n: i + 2 })}
          </span>
          <div className="grid grid-cols-[1fr_1.35fr_44px] items-start gap-2">
            <InputField id={`extraG${i}`} ariaLabel={t("Peso da cor {n}", { n: i + 2 })} suffix="g" placeholder="10" value={x.g}
              onChange={(g) => mudar(i, { g })} error={erro && !(Number(x.g) > 0) ? " " : null} />
            <InputField id={`extraKg${i}`} ariaLabel={t("Preço por kg da cor {n}", { n: i + 2 })} prefix={simboloMoeda()} suffix="/kg"
              placeholder={precoPrincipal || "109,90"} value={x.kg} onChange={(kg) => mudar(i, { kg })} />
            <button type="button" className="icon-btn mt-1 hover:text-danger" aria-label={t("Remover cor {n}", { n: i + 2 })}
              onClick={() => setExtraFilaments(lista.filter((_, j) => j !== i))}><Trash size={18} /></button>
          </div>
        </div>
      ))}
      {erro && <p className="error-text" role="alert">{t("Informe o peso de cada cor, ou remova a que não usou.")}</p>}
      {lista.length > 0 && (
        <InputField id="purgeGrams" label={<>{t("Purga")} <span className="optional">{t("opcional")}</span></>} suffix="g" placeholder="0"
          value={String(state.values.purgeGrams ?? "")} onChange={(x) => set("purgeGrams", x)}
          hint={t("Material perdido na troca de cor. Se o peso veio do arquivo fatiado, a purga já está nele: deixe vazio. Cor sem preço usa o da principal.")} />
      )}
      {lista.length < EXTRA_FILAMENTS_MAX && (
        <button type="button" className="chip self-start" onClick={() => setExtraFilaments([...lista, { g: "", kg: "", cor: "" }])}>
          <Plus size={15} weight="bold" aria-hidden="true" />{t("Adicionar cor")}
        </button>
      )}
    </div>
  );
}
