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
  m.filamentos.length > 0 && `${formatGrams(m.filamentos.reduce((s, f) => s + f.g, 0))} g`,
  m.filamentos.length > 1 && t("{n} cores", { n: m.filamentos.length }),
].filter(Boolean).join(" · ");

type Estado = { tipo: "inicio" | "lendo" } | { tipo: "erro"; texto: string } | { tipo: "escolher"; mesas: Mesa[] } | { tipo: "pronto"; mesa: Mesa };

export function ArquivoFatiado({ calc }: { calc: Calculator }) {
  const input = useRef<HTMLInputElement>(null);
  const [estado, setEstado] = useState<Estado>({ tipo: "inicio" });
  const [arrastando, setArrastando] = useState(false);

  const usar = (mesa: Mesa) => {
    calc.applySliced(mesa);
    setEstado({ tipo: "pronto", mesa });
    track("arquivo_fatiado", { cores: mesa.filamentos.length });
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
          ? t("Esse arquivo ainda não foi fatiado. No Bambu Studio ou OrcaSlicer, fatie e use Arquivo → Exportar → Exportar arquivo fatiado.")
          : t("Não achei tempo e peso nesse arquivo. Use o .3mf fatiado ou o .gcode que vai para a impressora."),
      });
    }
  };

  return (
    <div className="arquivo" data-arrastando={arrastando || undefined}
      onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
      onDragLeave={() => setArrastando(false)}
      onDrop={(e) => { e.preventDefault(); setArrastando(false); abrir(e.dataTransfer.files[0]); }}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-[180px] flex-1">
          <p className="text-[16px] font-semibold">{t("Abrir arquivo do fatiador")}</p>
          <p className="hint" role="status">
            {estado.tipo === "lendo" ? t("Lendo o arquivo…")
              : estado.tipo === "pronto" ? <>{t("Preenchido:")} <strong className="font-semibold text-ink">{resumo(estado.mesa)}</strong></>
              : t("Tempo e peso preenchidos sozinhos, de .3mf ou .gcode. O arquivo não sai do seu aparelho.")}
          </p>
        </div>
        <button type="button" className="btn btn-secondary min-h-[44px] px-4 text-[15px]" disabled={estado.tipo === "lendo"} onClick={() => input.current?.click()}>
          <FileArrowUp size={18} aria-hidden="true" />{estado.tipo === "pronto" ? t("Trocar arquivo") : t("Escolher arquivo")}
        </button>
        {/* sem "accept": o iPhone não conhece .3mf nem .gcode e deixaria os arquivos apagados */}
        <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label={t("Arquivo do fatiador")} onChange={(e) => abrir(e.target.files?.[0])} />
      </div>
      {estado.tipo === "erro" && <p className="error-text mt-2" role="alert">{estado.texto}</p>}
      {estado.tipo === "pronto" && (
        <p className="hint mt-1">
          {estado.mesa.filamentos.length === 0 ? t("Esse fatiador não grava o peso: preencha o peso à mão.")
            : estado.mesa.filamentos.length > 1 ? t("A purga da troca de cor já está nesse peso. Confira o preço de cada cor.")
            : t("Confira a impressora e o filamento: eles não mudam com o arquivo.")}
        </p>
      )}
      {estado.tipo === "escolher" && (
        <div className="mt-3 flex flex-col gap-2" role="group" aria-label={t("Escolha a mesa")}>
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
