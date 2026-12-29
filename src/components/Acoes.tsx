/* Compartilhar o orçamento: estado único usado pela etiqueta (computador) e pela barra fixa (celular). */
import { useEffect, useState } from "react";
import { BookmarkSimple, Check, Copy, FilePdf, WhatsappLogo } from "@phosphor-icons/react";
import { buildWhatsAppText, whatsAppHref } from "../lib/calc";
import { buildClientWhatsAppText, clientWhatsAppHref, getClientDetails } from "../lib/cliente";
import { exportClientPdf, exportPdf } from "../lib/pdf";
import { KEYS, read, track, write } from "../lib/storage";
import { t } from "../lib/i18n";
import type { Calculator } from "../lib/useCalculator";

export type ExportVersion = "cliente" | "completo";

export function useCompartilhar(calc: Calculator) {
  const { result: r, settings, state, saveBudget, storeLogo, productPhoto, complete } = calc;
  // pronto pra compartilhar: com preço e sem custo PRO ligado vazio
  const ready = !!r && complete;
  const [copied, setCopied] = useState(false);
  const [pdfState, setPdfState] = useState<"idle" | "busy" | "error">("idle");
  // versão do orçamento pra exportar: para o cliente ou completa (padrão); lembra a última escolha
  const [version, setVersionState] = useState<ExportVersion>(() => (read(KEYS.exportMode) === "cliente" ? "cliente" : "completo"));
  const setVersion = (v: ExportVersion) => { setVersionState(v); write(KEYS.exportMode, v); };
  const forClient = version === "cliente";
  const details = r ? getClientDetails(state.values, r.calculatedAt) : null;

  useEffect(() => { setPdfState((s) => (s === "error" ? "idle" : s)); }, [r]);

  const copy = async () => {
    if (!r || !ready) return;
    track("orcamento_copiado", { modo: state.mode, versao: version });
    const text = forClient ? buildClientWhatsAppText(r, details!, settings) : buildWhatsAppText(r, settings);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    saveBudget({ silent: true });
    setTimeout(() => setCopied(false), 2200);
  };

  const pdf = async () => {
    if (!r || !ready) return;
    setPdfState("busy");
    try {
      if (forClient) await exportClientPdf(r, details!, settings, storeLogo, productPhoto);
      else await exportPdf(r, settings);
      track("pdf_exportado", { modo: state.mode, versao: version, foto: forClient && !!productPhoto });
      saveBudget({ silent: true });
      setPdfState("idle");
    } catch {
      setPdfState("error");
    }
  };

  const href = ready ? (forClient ? clientWhatsAppHref(r!, details!, settings) : whatsAppHref(r!, settings)) : undefined;
  return { ready, version, setVersion, forClient, copied, copy, pdfState, pdf, href };
}

export type Compartilhar = ReturnType<typeof useCompartilhar>;

export function Acoes({ calc, share }: { calc: Calculator; share: Compartilhar }) {
  const { state, budgetId, saveBudget } = calc;
  const { ready, version, forClient, copied, copy, pdfState, pdf, href } = share;
  return (
    <>
      <div className="acoes">
        <a className="btn btn-primary rp-btn" href={href} target="_blank" rel="noopener noreferrer" role="link"
          data-evento="clique_whatsapp" data-link="orcamento" data-modo={state.mode} data-versao={version}
          aria-disabled={!ready} onClick={() => saveBudget({ silent: true })}>
          <WhatsappLogo size={20} weight="fill" aria-hidden="true" />
          {forClient ? t("Enviar ao cliente") : t("Enviar no WhatsApp")}
        </a>
        <button type="button" className="btn btn-secondary rp-btn" disabled={!ready} onClick={copy}
          aria-label={copied ? t("Copiado") : t("Copiar")} title={t("Copiar")}>
          {copied ? <Check size={19} weight="bold" className="text-accent-text" aria-hidden="true" /> : <Copy size={19} aria-hidden="true" />}
        </button>
        <button type="button" className="btn btn-secondary rp-btn" disabled={!ready || pdfState === "busy"} onClick={pdf}
          aria-label={pdfState === "busy" ? t("Gerando PDF") : "PDF"} title={t("Baixar PDF")}>
          <FilePdf size={19} aria-hidden="true" />
        </button>
        <button type="button" className="btn btn-secondary rp-btn" disabled={!ready} onClick={() => { track("orcamento_salvo", { modo: state.mode }); saveBudget(); }}
          aria-label={budgetId ? t("Salvo") : t("Salvar")} title={budgetId ? t("Salvo em Meus orçamentos") : t("Salvar em Meus orçamentos")}>
          <BookmarkSimple size={19} weight={budgetId ? "fill" : "regular"} className={budgetId ? "text-accent-text" : undefined} aria-hidden="true" />
        </button>
      </div>
      {pdfState === "error" && (
        <p className="error-text" role="alert">{t("Não foi possível gerar o PDF. Verifique sua internet e tente de novo.")}</p>
      )}
    </>
  );
}
