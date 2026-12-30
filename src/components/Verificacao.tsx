/* Turnstile (Cloudflare, grátis): confirma que quem pede o código é uma pessoa.
   Quase sempre passa sozinho, sem aparecer nada; se a Cloudflare desconfiar, mostra uma caixa para tocar.
   A chave do site é a mesma da Malha (mesmo domínio); o segredo fica só no Worker dela. */
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";

declare global {
  interface Window { turnstile?: { render: (el: HTMLElement, o: object) => string; reset: (id: string) => void; remove: (id: string) => void } }
}
export interface Verificador { pegar: () => Promise<string> }

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let carga: Promise<void> | null = null;
const carregar = () => (carga ??= new Promise<void>((ok, falhou) => {
  const s = Object.assign(document.createElement("script"), { src: SCRIPT, async: true, onload: () => ok() });
  s.onerror = () => { carga = null; s.remove(); falhou(new Error("turnstile")); };
  document.head.appendChild(s);
}));

export function Verificacao({ ref }: { ref: Ref<Verificador> }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [visivel, setVisivel] = useState(false);
  const estado = useRef({ token: "", id: "", parado: false });
  useEffect(() => {
    let vivo = true;
    const e = estado.current;
    Object.assign(e, { token: "", id: "", parado: false });
    carregar().then(() => {
      if (!vivo || !caixa.current) return;
      e.id = window.turnstile!.render(caixa.current, {
        sitekey: location.hostname === "localhost" ? "1x00000000000000000000AA" : "0x4AAAAAAGx8wI8NQgxWpBzg",
        appearance: "interaction-only",
        size: window.innerWidth < 360 ? "compact" : "flexible", // o normal tem 300 px e não cabe
        theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
        callback: (t: string) => { e.token = t; e.parado = false; },
        "expired-callback": () => { e.token = ""; },
        "error-callback": () => { e.token = ""; e.parado = true; },
        "before-interactive-callback": () => { e.parado = true; setVisivel(true); }, // espera a pessoa tocar na caixa
      });
    }).catch(() => { e.parado = true; });
    return () => { vivo = false; if (e.id) window.turnstile?.remove(e.id); };
  }, []);
  useImperativeHandle(ref, () => ({
    /** Espera a verificação automática (até 8 s). Vazio: o servidor recusa e a tela pede para confirmar. */
    pegar: async () => {
      const e = estado.current;
      for (let i = 0; i < 32 && !e.token && !e.parado; i++) await new Promise((r) => setTimeout(r, 250));
      const t = e.token;
      e.token = "";
      if (t && e.id) window.turnstile?.reset(e.id); // cada um vale uma vez
      return t;
    },
  }), []);
  // sem a caixa à mostra, não deixa um espaço vazio no formulário
  return <div ref={caixa} className={visivel ? undefined : "-mt-4"} />;
}
