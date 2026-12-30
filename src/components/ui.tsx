/* Componentes base da interface: campo, interruptor, seção, gaveta e preço animado. */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { Drawer } from "vaul";
import { X } from "@phosphor-icons/react";
import { useReducedMotion } from "motion/react";
import { brl } from "../lib/calc";
import { mascararWhatsApp } from "../lib/cliente";
import { t } from "../lib/i18n";

/** true em telas de computador (layout em duas colunas). */
export function useIsDesktop() {
  const query = "(min-width: 1024px)";
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return match;
}

// ---------------------------------------------------------
// CAMPO NUMÉRICO / TEXTO
// ---------------------------------------------------------
interface InputFieldProps {
  id: string;
  label?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  /** "decimal" (vírgula), "numeric" (inteiro) ou texto livre */
  kind?: "decimal" | "numeric" | "text" | "tel" | "email";
  hint?: ReactNode;
  error?: string | null;
  disabled?: boolean;
  ariaLabel?: string;
  autoComplete?: string;
}

export function InputField({
  id, label, value, onChange, prefix, suffix, placeholder, kind = "decimal", hint, error, disabled, ariaLabel, autoComplete = "off",
}: InputFieldProps) {
  // erro só com espaço = campo em vermelho, sem texto (a mensagem fica embaixo do par de campos)
  // enquanto digita, mostra o texto como foi escrito: trocar "1." por "1," na hora fazia "1.500" virar 1,5
  const [draft, setDraft] = useState<string | null>(null);
  const errorText = error && error.trim() ? error : null;
  // número de exemplo sem o "Ex.:" parecia um valor já preenchido
  const exemplo = placeholder && /^\d/.test(placeholder) ? t("Ex.: {valor}", { valor: placeholder }) : placeholder;
  const describedBy = [hint ? `${id}-hint` : "", errorText ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex min-w-0 flex-col gap-2" data-field={id}>
      {label && <label htmlFor={id} className="label">{label}</label>}
      <div className="field-box" data-invalid={!!error} data-disabled={!!disabled}>
        {prefix && <span className="affix">{prefix}</span>}
        <input
          id={id}
          className={kind === "text" || kind === "tel" || kind === "email" ? "text" : undefined}
          type={kind === "email" ? "email" : "text"}
          inputMode={kind === "decimal" ? "decimal" : kind === "numeric" ? "numeric" : kind === "tel" || kind === "email" ? kind : "text"}
          autoComplete={autoComplete}
          enterKeyHint="next"
          value={kind === "decimal" ? draft ?? value.replace(".", ",") : value}
          placeholder={exemplo}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-invalid={!!error || undefined}
          aria-describedby={describedBy}
          onChange={(e) => {
            if (kind === "decimal") setDraft(e.target.value.replace(/[^\d.,]/g, ""));
            // no meio do número, formata só ao sair: mudar o texto na hora joga o cursor para o fim
            const { value: texto, selectionStart } = e.target;
            onChange(kind === "tel" && selectionStart === texto.length ? mascararWhatsApp(texto) : texto);
          }}
          onBlur={() => { setDraft(null); if (kind === "tel") onChange(mascararWhatsApp(value)); }}
        />
        {suffix && <span className="affix">{suffix}</span>}
      </div>
      {errorText && <p id={`${id}-error`} className="error-text" role="alert">{errorText}</p>}
      {hint && !error && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}

// ---------------------------------------------------------
// INTERRUPTOR
// ---------------------------------------------------------
export function Switch({ id, checked, onChange, label }: { id?: string; checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <SwitchPrimitive.Root id={id} className="switch-root" checked={checked} onCheckedChange={onChange} aria-label={label}>
      <SwitchPrimitive.Thumb className="switch-thumb" />
    </SwitchPrimitive.Root>
  );
}

// ---------------------------------------------------------
// SEÇÃO DO FORMULÁRIO
// ---------------------------------------------------------
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="flex min-w-0 flex-col gap-4" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-[20px] font-bold leading-tight">{title}</h2>
      {children}
    </section>
  );
}

/** Teclado do celular: ele cobre a página sem encolher o que é `fixed`. `altura` é o quanto cobre;
    `base` desconta o que o iPhone rolou a tela para mostrar o campo. */
function useTeclado(ativo: boolean) {
  const [teclado, setTeclado] = useState({ altura: 0, base: 0 });
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !ativo) return;
    const medir = () => {
      const coberto = Math.round(window.innerHeight - vv.height);
      // menos de 150px é a barra do navegador; com zoom, a área menor não é teclado
      const altura = coberto > 150 && vv.scale < 1.01 ? coberto : 0;
      const base = altura ? Math.max(0, Math.round(altura - vv.offsetTop)) : 0;
      setTeclado((t) => (t.altura === altura && t.base === base ? t : { altura, base }));
    };
    medir();
    vv.addEventListener("resize", medir);
    vv.addEventListener("scroll", medir);
    return () => {
      vv.removeEventListener("resize", medir);
      vv.removeEventListener("scroll", medir);
      setTeclado({ altura: 0, base: 0 });
    };
  }, [ativo]);
  return teclado;
}

// ---------------------------------------------------------
// GAVETA: de baixo no celular, da direita no computador
// ---------------------------------------------------------
export function Sheet({ open, onOpenChange, title, description, children, footer, busca }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode;
  /** lista com busca: altura fixa no celular, para a janela não encolher enquanto a pessoa digita */
  busca?: boolean;
}) {
  const desktop = useIsDesktop();
  const teclado = useTeclado(open && !desktop);
  // celular pequeno digitando: a explicação sai para o resultado caber acima do teclado
  const apertado = teclado.altura > 0 && window.innerHeight - teclado.altura < 360;
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} direction={desktop ? "right" : "bottom"} repositionInputs={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-overlay" />
        <Drawer.Content className={`sheet-content ${desktop ? "sheet-right" : "sheet-bottom"}`} data-busca={busca || undefined}
          style={{ "--teclado": `${teclado.altura}px`, "--teclado-base": `${teclado.base}px` } as CSSProperties} aria-describedby={undefined}>
          {!desktop && <div className="sheet-handle" aria-hidden="true" />}
          <div className="flex items-start gap-3 px-5 pb-3 pt-3 sm:px-6 sm:pt-5">
            <div className="min-w-0 flex-1">
              <Drawer.Title className="text-[19px] font-semibold tracking-[-0.015em]">{title}</Drawer.Title>
              {description && !apertado && <Drawer.Description className="hint mt-1">{description}</Drawer.Description>}
            </div>
            <Drawer.Close className="icon-btn -mr-2 -mt-1" aria-label={t("Fechar")}>
              <X size={20} />
            </Drawer.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 sm:px-6" data-vaul-no-drag={desktop || undefined}>
            {children}
          </div>
          {footer && (
            <div className="border-t border-line px-5 py-3 sm:px-6" style={{ paddingBottom: "max(12px, var(--safe-b))" }}>
              {footer}
            </div>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

// ---------------------------------------------------------
// PREÇO ANIMADO (conta até o valor novo)
// ---------------------------------------------------------
export function AnimatedPrice({ value, className, id }: { value: number; className?: string; id?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  const reduce = useReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const from = prev.current;
    prev.current = value;
    if (reduce || from === value) { node.textContent = brl(value); return; }
    // conta até o valor novo (curva que desacelera no fim); só mexe no texto
    const start = performance.now();
    const duration = 550;
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 4);
      node.textContent = brl(p < 1 ? from + (value - from) * eased : value);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); node.textContent = brl(value); };
  }, [value, reduce]);

  return <span ref={ref} id={id} className={className} data-value={value}>{brl(value)}</span>;
}
