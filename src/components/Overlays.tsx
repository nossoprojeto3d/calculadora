/* Avisos: toast rápido, popup de apoio (1x por semana), instruções de instalação no iPhone e banner de instalar. */
import { useEffect, useRef, useState, useLayoutEffect, type CSSProperties } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { DeviceMobile, Export, Heart, InstagramLogo, X } from "@phosphor-icons/react";
import type { Toast } from "../lib/useCalculator";
import { KEYS, read, write } from "../lib/storage";
import { t } from "../lib/i18n";

export function QuickToast({ toast }: { toast: Toast }) {
  const reduce = useReducedMotion();
  const [visible, setVisible] = useState<Toast>(null);
  useEffect(() => {
    if (!toast) return;
    setVisible(toast);
    const timer = setTimeout(() => setVisible(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <div className="pointer-events-none fixed inset-x-0 flex justify-center px-4 lg:right-[420px]"
      style={{ bottom: "calc(var(--dock-h) + 16px + var(--safe-b))", zIndex: "var(--z-toast)" }} role="status" aria-live="polite">
      <AnimatePresence>
        {visible && (
          <m.div key={visible.at}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: reduce ? 0 : 8 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="max-w-[440px] rounded-2xl bg-ink px-4 py-3 text-[14px] font-medium text-bg shadow-xl">
            {visible.text}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function CenterDialog({ open, onOpenChange, title, children, labelledIcon }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; children: React.ReactNode; labelledIcon?: React.ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-overlay" />
        <Dialog.Content aria-describedby={undefined}
          className="bezel fixed left-1/2 top-1/2 z-[60] w-[min(400px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 outline-none">
          <div className="bezel-core relative px-6 pb-6 pt-7 text-center">
            <Dialog.Close className="icon-btn absolute right-2 top-2" aria-label={t("Fechar")}><X size={18} /></Dialog.Close>
            {labelledIcon && (
              <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">{labelledIcon}</span>
            )}
            <Dialog.Title className="text-[19px] font-semibold tracking-[-0.015em]">{title}</Dialog.Title>
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function SupportDialog({ open, onOpenChange, instagram }: { open: boolean; onOpenChange: (o: boolean) => void; instagram: string }) {
  return (
    <CenterDialog open={open} onOpenChange={onOpenChange} title={t("Gostou da calculadora?")} labelledIcon={<Heart size={22} weight="fill" />}>
      <p className="mx-auto mt-2 max-w-[32ch] text-[15px] leading-[1.5] text-ink-2">
        {t("Ela é 100% gratuita, feita com carinho pra comunidade 3D. Se quiser apoiar, siga a gente no Instagram.")}
      </p>
      <div className="mt-6 flex flex-col gap-2">
        <a className="btn btn-primary" href={instagram} data-link="apoio" target="_blank" rel="noopener noreferrer" onClick={() => onOpenChange(false)}>
          <InstagramLogo size={19} weight="bold" aria-hidden="true" />{t("Seguir @nossoprojeto3d")}
        </a>
        <button type="button" className="btn min-h-[44px] text-ink-3 hover:text-ink" onClick={() => onOpenChange(false)}>{t("Agora não")}</button>
      </div>
    </CenterDialog>
  );
}

export function IosInstallDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <CenterDialog open={open} onOpenChange={onOpenChange} title={t("Instalar na tela de início")} labelledIcon={<DeviceMobile size={22} />}>
      <ol className="mt-4 flex flex-col gap-3 text-left text-[15px] text-ink-2">
        <li className="flex gap-3"><span className="num text-accent-text">1</span><span>{t("Toque em")} <strong className="font-medium text-ink">{t("compartilhar")}</strong> <Export size={15} className="inline align-[-2px]" aria-label={t("ícone de compartilhar")} /> {t("na barra do Safari.")}</span></li>
        <li className="flex gap-3"><span className="num text-accent-text">2</span><span>{t("Escolha")} <strong className="font-medium text-ink">{t("Adicionar à Tela de Início")}</strong>.</span></li>
        <li className="flex gap-3"><span className="num text-accent-text">3</span><span>{t("Toque em")} <strong className="font-medium text-ink">{t("Adicionar")}</strong>.</span></li>
      </ol>
      <button type="button" className="btn btn-secondary mt-6 w-full" onClick={() => onOpenChange(false)}>{t("Entendi")}</button>
    </CenterDialog>
  );
}

// ---------------------------------------------------------
// DICA DAS CONFIGURAÇÕES: balão na engrenagem para quem nunca a abriu
// ---------------------------------------------------------
export function useDicaConfig() {
  const [visivel, setVisivel] = useState(false);
  useEffect(() => {
    if (read(KEYS.settingsSeen) || read(KEYS.settings)) return;
    // um aviso por vez: espera a resposta ao de cookies
    const id = setInterval(() => {
      if (document.getElementById("np3d-cookies")) return;
      clearInterval(id);
      if (!read(KEYS.settingsSeen)) setVisivel(true);
    }, 1500);
    return () => clearInterval(id);
  }, []);
  return {
    visivel,
    /** some só nesta visita */
    esconder: () => setVisivel(false),
    /** não aparece mais */
    dispensar: () => { setVisivel(false); write(KEYS.settingsSeen, "1"); },
  };
}

export function DicaConfig({ onAbrir, onFechar, onFora }: { onAbrir: () => void; onFechar: () => void; onFora: () => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const inicio = useRef(window.scrollY);
  // a seta aponta para a engrenagem, que fica antes do botão da conta (de largura variável)
  const [seta, setSeta] = useState(15);
  useLayoutEffect(() => {
    const g = document.getElementById("configBtn")?.getBoundingClientRect(), c = caixa.current?.getBoundingClientRect();
    if (g && c) setSeta(c.right - (g.left + g.width / 2) - 7);
  }, []);
  useEffect(() => {
    // rolou a página: sai da frente do formulário
    const rolou = () => { if (Math.abs(window.scrollY - inicio.current) > 48) onFora(); };
    window.addEventListener("scroll", rolou, { passive: true });
    const tocou = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) onFora(); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar(); };
    document.addEventListener("pointerdown", tocou);
    document.addEventListener("keydown", tecla);
    return () => { window.removeEventListener("scroll", rolou); document.removeEventListener("pointerdown", tocou); document.removeEventListener("keydown", tecla); };
  });
  return (
    <div ref={caixa} className="dica-config" role="status" style={{ "--seta": `${seta}px` } as CSSProperties}>
      <div className="flex items-start gap-1">
        <p className="flex-1 pt-2 text-[15px] font-semibold leading-tight">{t("Deixe a calculadora do seu jeito")}</p>
        <button type="button" className="flex size-9 shrink-0 items-center justify-center rounded-full" aria-label={t("Fechar aviso")} onClick={onFechar}>
          <X size={15} aria-hidden="true" />
        </button>
      </div>
      <p className="pr-3 text-[14px] leading-[1.4]">{t("Salve sua impressora, o preço do kWh e o seu lucro nas Configurações. Eles já vêm preenchidos na próxima vez.")}</p>
      <button type="button" className="min-h-[44px] text-[14.5px] font-semibold underline underline-offset-4" onClick={onAbrir}>{t("Abrir Configurações")}</button>
    </div>
  );
}
