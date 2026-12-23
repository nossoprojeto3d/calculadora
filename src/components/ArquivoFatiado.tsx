/* Abre o .3mf fatiado ou o .gcode e preenche tempo e peso. O arquivo não sai do aparelho. */
import { useRef, useState } from "react";
import { FileArrowUp } from "@phosphor-icons/react";
import { formatDuration, formatGrams } from "../lib/calc";
import { ErroFatiador, lerFatiado, somarMesas, type Mesa } from "../lib/fatiador";
import { track } from "../lib/storage";
import { t } from "../lib/i18n";
import type { Calculator } from "../lib/useCalculator";

const resumo = (m: Mesa) => [
  formatDuration(Math.ceil(m.segundos / 60)),
  m.gramas > 0 && `${formatGrams(m.gramas)} g`,
].filter(Boolean).join(" · ");

type Estado = { tipo: "inicio" | "lendo" } | { tipo: "erro"; texto: string } | { tipo: "escolher"; mesas: Mesa[] } | { tipo: "pronto"; mesa: Mesa };

export function ArquivoFatiado({ calc }: { calc: Calculator }) {
  const input = useRef<HTMLInputElement>(null);
  const [estado, setEstado] = useState<Estado>({ tipo: "inicio" });
  const [arrastando, setArrastando] = useState(false);

  const usar = (mesa: Mesa) => {
    calc.applySliced(mesa);
    setEstado({ tipo: "pronto", mesa });
    track("arquivo_fatiado");
  };
  const abrir = async (arquivo: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!arquivo) return;
    setEstado({ tipo: "lendo" });
    try {
      const mesas = await lerFatiado(arquivo);
      if (mesas.length === 1) usar(mesas[0]); else setEstado({ tipo: "escolher", mesas });
    } catch (e) {
      setEstado({
        tipo: "erro",
        texto: e instanceof ErroFatiador && e.motivo === "naoFatiado"
          ? t("Esse arquivo é o projeto e ainda não tem tempo nem peso. Fatie e digite aqui os dois números que o fatiador mostra.")
          : t("Não achei tempo e peso nesse arquivo. Use o .3mf fatiado ou o .gcode que vai para a impressora."),
      });
    }
  };

  return (
    <div className="arquivo" data-arrastando={arrastando || undefined}
      onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
      onDragLeave={() => setArrastando(false)}
      onDrop={(e) => { e.preventDefault(); setArrastando(false); abrir(e.dataTransfer.files[0]); }}>
      <button type="button" className="link-acao" disabled={estado.tipo === "lendo"} onClick={() => input.current?.click()}>
        <FileArrowUp size={18} aria-hidden="true" />{estado.tipo === "lendo" ? t("Lendo o arquivo…") : estado.tipo === "pronto" ? t("Trocar arquivo") : t("Preencher com arquivo fatiado")}
      </button>
      {/* sem "accept": o iPhone não conhece .3mf nem .gcode e deixaria os arquivos apagados */}
      <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label={t("Arquivo do fatiador")} onChange={(e) => abrir(e.target.files?.[0])} />
      {estado.tipo === "erro" && <p className="hint" role="alert">{estado.texto}</p>}
      {estado.tipo === "pronto" && (
        <p className="hint" role="status">
          {t("Preenchido:")} <strong className="font-semibold text-ink">{resumo(estado.mesa)}</strong>.{" "}
          {!estado.mesa.gramas ? t("Esse fatiador não grava o peso: preencha o peso à mão.")
            : t("Confira a impressora e o filamento: eles não mudam com o arquivo.")}
        </p>
      )}
      {estado.tipo === "escolher" && (
        <div className="mt-1 flex flex-col gap-2" role="group" aria-label={t("Escolha a mesa")}>
          <p className="text-[14px] font-medium text-ink-2">{t("O arquivo tem {n} mesas. Qual você quer calcular?", { n: estado.mesas.length })}</p>
          <div className="flex flex-wrap gap-2">
            {estado.mesas.map((m, i) => (
              <button key={i} type="button" className="chip" onClick={() => usar(m)}><strong className="font-semibold">{t("Mesa {n}", { n: i + 1 })}</strong> {resumo(m)}</button>
            ))}
            <button type="button" className="chip" onClick={() => usar(somarMesas(estado.mesas))}><strong className="font-semibold">{t("Todas juntas")}</strong> {resumo(somarMesas(estado.mesas))}</button>
          </div>
        </div>
      )}
    </div>
  );
}
