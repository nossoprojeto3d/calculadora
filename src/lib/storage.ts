/* =========================================================
   ARMAZENAMENTO NO APARELHO (localStorage)
   Mesmas chaves da V3: quem já usa mantém orçamentos, configurações,
   tema e modo. Nada vai para servidor.
   ========================================================= */

import { defaultStoreSettings, formatPrintTime, moedaAtiva, type CalcResult, type Moeda, type Mode, type StoreSettings } from "./calc";
import { mascararWhatsApp } from "./cliente";
import type { SavedFormState } from "./form";
import { t, localeDatas } from "./i18n";

export const KEYS = {
  settings: "np3d_store_settings",
  mode: "np3d_mode",
  theme: "np3d_theme",
  customPrinter: "np3d_custom_printer",
  history: "np3d_history",
  installDismissed: "np3d_install_banner_dismissed",
  kwhConfirmed: "np3d_kwh_confirmed",
  settingsSeen: "np3d_settings_seen",
  freePopup: "np3d_free_popup_last_shown",
  legacyDraft: "np3d_draft",
  storeLogo: "np3d_store_logo",
  exportMode: "np3d_export_mode",
  lang: "np3d_lang",
} as const;

export function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* armazenamento cheio ou bloqueado */ }
}
export function remove(key: string) {
  try { localStorage.removeItem(key); } catch { /* sem problema */ }
}
function readJson<T>(key: string): T | null {
  try { return JSON.parse(read(key) || "null"); } catch { return null; }
}

export function loadStoreSettings(): StoreSettings {
  const s = { ...defaultStoreSettings(), ...(readJson<Partial<StoreSettings>>(KEYS.settings) || {}) };
  // números salvos antes da máscara também saem formatados no orçamento
  return { ...s, whatsapp: mascararWhatsApp(s.whatsapp || "") };
}
export function saveStoreSettings(s: StoreSettings) { write(KEYS.settings, JSON.stringify(s)); }

export function loadMode(): Mode { return read(KEYS.mode) === "profissional" ? "profissional" : "basico"; }

export function loadCustomPrinter(): { power?: string; price?: string } {
  return readJson(KEYS.customPrinter) || {};
}
export function saveCustomPrinter(power: string, price: string) {
  write(KEYS.customPrinter, JSON.stringify({ power: power.trim(), price: price.trim() }));
}

// ---------------------------------------------------------
// LOGO DA LOJA (vai no PDF do cliente). Fica só no aparelho, como imagem
// reduzida (no máximo 480px) pra não pesar no armazenamento.
// ---------------------------------------------------------
export const loadStoreLogo = () => read(KEYS.storeLogo);
export function saveStoreLogo(dataUrl: string | null) {
  if (dataUrl) write(KEYS.storeLogo, dataUrl); else remove(KEYS.storeLogo);
}

export function readLogoFile(file: File, maxSide = 480): Promise<string> {
  return readImageFile(file, maxSide, "image/png");
}

// ---------------------------------------------------------
// FOTO DA PEÇA (vai no PDF do cliente). Fica só na memória da página, não
// no aparelho: foto pesa e cada abertura começa um orçamento novo.
// Reduzida pra no máximo 1600px, em JPEG (fundo branco onde for transparente).
// ---------------------------------------------------------
export function readPhotoFile(file: File, maxSide = 1600): Promise<string> {
  return readImageFile(file, maxSide, "image/jpeg");
}

function readImageFile(file: File, maxSide: number, type: "image/png" | "image/jpeg"): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) { reject(new Error(t("Não é uma imagem."))); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d")!;
      if (type === "image/jpeg") {
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL(type, 0.88));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(t("Não foi possível ler a imagem."))); };
    img.src = url;
  });
}

// ---------------------------------------------------------
// MEUS ORÇAMENTOS (até 60, mais recente primeiro)
// ---------------------------------------------------------
export const HISTORY_LIMIT = 60;

export interface SavedBudget {
  id: string;
  savedAt: number;
  name: string;
  price: number;
  printerName: string;
  materialName: string;
  time: string;
  grams: number;
  /** peças na mesa (orçamentos antigos não têm: 1) */
  qty?: number;
  proMode: boolean;
  /** nome do cliente, se informado */
  client?: string;
  /** moeda em que foi salvo (orçamentos antigos não têm: Real) */
  moeda?: Moeda;
  state: SavedFormState;
}

export function loadHistory(): SavedBudget[] {
  const list = readJson<SavedBudget[]>(KEYS.history);
  return Array.isArray(list) ? list : [];
}
export function storeHistory(list: SavedBudget[]) {
  write(KEYS.history, JSON.stringify(list.slice(0, HISTORY_LIMIT)));
}

export const newBudgetId = () => `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function budgetEntry(id: string, r: CalcResult, state: SavedFormState): SavedBudget {
  return {
    id,
    savedAt: Date.now(),
    name: r.jobName,
    price: r.finalPrice,
    printerName: r.printerName,
    materialName: r.materialName,
    time: formatPrintTime(r.hours, r.minutes),
    grams: r.grams,
    qty: r.quantity > 1 ? r.quantity : undefined,
    proMode: r.proMode,
    client: String(state.values.clientName ?? "").trim() || undefined,
    moeda: moedaAtiva() === "BRL" ? undefined : moedaAtiva(),
    state,
  };
}

/** "hoje, 14:32" ou "03 out" */
export function formatSavedDate(timestamp: number) {
  const date = new Date(timestamp);
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? t("hoje, {hora}", { hora: date.toLocaleTimeString(localeDatas(), { hour: "2-digit", minute: "2-digit" }) })
    : date.toLocaleDateString(localeDatas(), { day: "2-digit", month: "short" }).replace(".", "");
}

/** Evento de uso (medicao.js). Nunca envia preços nem textos digitados. */
export function track(event: string, params?: Record<string, string | number | boolean>) {
  const w = window as unknown as { np3dTrack?: (e: string, p?: object) => void };
  // `pagina` separa os projetos no Analytics (os links já mandam sozinhos)
  if (w.np3dTrack) w.np3dTrack(event, { ...params, pagina: "calculadora" });
}
