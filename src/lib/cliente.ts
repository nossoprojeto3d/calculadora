/* =========================================================
   ORÇAMENTO PARA O CLIENTE
   Versão que a pessoa manda direto pro cliente: só o preço final e o que
   interessa pra quem compra (peça, material, prazo, validade, observações),
   com a assinatura da loja. Nunca mostra custos, lucro, taxas ou valor-hora.
   A versão completa (calc.ts → buildWhatsAppText) continua igual à V3.
   ========================================================= */

import { idiomaAtivo, t } from "./i18n";
import { brl, buildStoreSignatureLine, piecesLabel, type CalcResult, type FormValues, type StoreSettings } from "./calc";

export interface ClientDetails {
  clientName: string;
  deliveryTime: string;
  /** data até quando o orçamento vale (null = sem validade) */
  validUntil: Date | null;
  notes: string;
}

export function getClientDetails(v: FormValues, calculatedAt: Date): ClientDetails {
  const days = parseInt(String(v.validityDays ?? ""), 10);
  const validUntil = days > 0 ? new Date(calculatedAt.getTime() + days * 86400000) : null;
  return {
    clientName: String(v.clientName ?? "").trim(),
    deliveryTime: String(v.deliveryTime ?? "").trim(),
    validUntil,
    notes: String(v.notes ?? "").trim(),
  };
}

export const formatDate = (d: Date) => d.toLocaleDateString("pt-BR");

/** A loja já tem nome ou logo pra assinar o orçamento? */
export const hasStoreBranding = (s: StoreSettings, logo: string | null) => !!(s.storeName.trim() || logo);

export function buildClientWhatsAppText(r: CalcResult, d: ClientDetails, settings: StoreSettings) {
  const lines = [
    d.clientName ? `${t("Olá, {nome}! Segue o orçamento", { nome: d.clientName })} 😊` : `${t("Olá! Segue o orçamento")} 😊`,
    ``,
    `🧾 *${t(r.jobName)}*`,
    `🧵 ${t("Material")}: ${t(r.materialName)}`,
  ];
  if (r.quantity > 1) lines.push(`🔢 ${t("Quantidade")}: ${piecesLabel(r.quantity)}`);
  if (d.deliveryTime) lines.push(`📅 ${t("Prazo")}: ${d.deliveryTime}`);
  if (r.quantity > 1) lines.push(``, `💵 ${t("Valor por peça")}: ${brl(r.finalPrice)}`, `💰 *${t("Total")}: ${brl(r.plateTotal)}*`);
  else lines.push(``, `💰 *${t("Valor")}: ${brl(r.finalPrice)}*`);
  if (d.validUntil) lines.push(`⏳ ${t("Válido até {data}", { data: formatDate(d.validUntil) })}`);
  if (d.notes) lines.push(``, `📝 ${d.notes}`);

  const signature = buildStoreSignatureLine(settings);
  if (signature) lines.push(``, signature);
  return lines.join("\n");
}

/** api.whatsapp.com direto (não wa.me): o redirecionamento do wa.me troca os emojis por "�". */
export const clientWhatsAppHref = (r: CalcResult, d: ClientDetails, settings: StoreSettings) =>
  `https://api.whatsapp.com/send?text=${encodeURIComponent(buildClientWhatsAppText(r, d, settings))}`;

/**
 * "62993152843" vira "(62) 99315-2843". Só com o app em português do Brasil, e
 * deixa como está o que não é um número brasileiro (texto junto, outro país).
 */
export function mascararWhatsApp(texto: string) {
  if (idiomaAtivo() !== "pt-BR" || /[^\d\s()+.-]/.test(texto)) return texto;
  let n = texto.replace(/\D/g, "").replace(/^0+/, "");
  if (n.length >= 12 && n.startsWith("55")) n = n.slice(2);
  else if (texto.trim().startsWith("+")) return texto;
  if (n.length > 11) return texto;
  if (n.length < 3) return n;
  const meio = n[2] === "9" || n.length === 11 ? 7 : 6; // celular 5-4, fixo 4-4
  return `(${n.slice(0, 2)}) ${n.slice(2, meio)}${n.length > meio ? `-${n.slice(meio)}` : ""}`;
}
