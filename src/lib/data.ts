/* =========================================================
   DADOS DA CALCULADORA
   Copiados sem alteração do script.js da V3 (impressoras, filamentos,
   custos profissionais e taxas dos marketplaces). Os valores são médias
   aproximadas de mercado. As taxas da Shopee e do Mercado Livre mudam com
   o tempo: confira no site oficial antes de alterar.
   ========================================================= */

export interface Printer {
  id: string;
  brand: string;
  name: string;
  /** potência (W) do cálculo de energia: consumo médio em PLA + 50% de folga, de 5 em 5 W */
  power: number;
  desc: string;
  /** preço médio de mercado (R$), usado no desgaste automático */
  avgPurchasePrice: number;
  /** vida útil estimada (horas), usada no desgaste automático */
  avgLifespanHours: number;
}

export const PRINTERS: Printer[] = [
  { id: "a1-combo",   brand: "Bambu Lab", name: "Bambu Lab A1 Combo",   power: 145,  desc: "145W · Multicolor com AMS",                avgPurchasePrice: 4400,  avgLifespanHours: 8000 },
  { id: "a1", brand: "Bambu Lab", name: "Bambu Lab A1", power: 145, desc: "145W · Sem AMS, uma cor por vez", avgPurchasePrice: 3500, avgLifespanHours: 8000 },
  { id: "a1-mini",    brand: "Bambu Lab", name: "Bambu Lab A1 Mini",    power: 120,  desc: "120W · Compacta, ideal para peças pequenas", avgPurchasePrice: 2900,  avgLifespanHours: 8000 },
  { id: "a2l",        brand: "Bambu Lab", name: "Bambu Lab A2L",        power: 220, desc: "220W · Grande formato, estrutura aberta com kit de corte opcional", avgPurchasePrice: 5500,  avgLifespanHours: 8500 },
  { id: "p1p",        brand: "Bambu Lab", name: "Bambu Lab P1P",        power: 165,  desc: "165W · Estrutura aberta, alta velocidade",  avgPurchasePrice: 4800,  avgLifespanHours: 10000 },
  { id: "p1s",        brand: "Bambu Lab", name: "Bambu Lab P1S",        power: 160,  desc: "160W · Câmara fechada, alta velocidade",    avgPurchasePrice: 7500,  avgLifespanHours: 10000 },
  { id: "p2s",        brand: "Bambu Lab", name: "Bambu Lab P2S",        power: 300,  desc: "300W · Sucessora da P1S, extrusora servo e detecção de falhas por IA", avgPurchasePrice: 6500,  avgLifespanHours: 10000 },
  { id: "x1-carbon",  brand: "Bambu Lab", name: "Bambu Lab X1 Carbon",  power: 160, desc: "160W · Topo de linha, lidar ativo",        avgPurchasePrice: 13000, avgLifespanHours: 12000 },
  { id: "x2d",        brand: "Bambu Lab", name: "Bambu Lab X2D",        power: 375, desc: "375W · Sucessora da X1 Carbon, dupla extrusora e câmara aquecida", avgPurchasePrice: 8500,  avgLifespanHours: 12000 },
  { id: "h2s",        brand: "Bambu Lab", name: "Bambu Lab H2S",        power: 300, desc: "300W · Grande formato, bico único, linha profissional H", avgPurchasePrice: 15000, avgLifespanHours: 12000 },
  { id: "h2d",        brand: "Bambu Lab", name: "Bambu Lab H2D",        power: 300, desc: "300W · Dupla extrusora, plataforma de manufatura pessoal, corte e gravação opcionais", avgPurchasePrice: 22500, avgLifespanHours: 13000 },
  { id: "h2c",        brand: "Bambu Lab", name: "Bambu Lab H2C",        power: 300, desc: "300W · Topo de linha, 6 bicos intercambiáveis (sistema Vortek)", avgPurchasePrice: 29000, avgLifespanHours: 13000 },

  { id: "cr-k1c",          brand: "Creality", name: "Creality K1C",           power: 220,  desc: "220W · Câmara fechada, bico endurecido",       avgPurchasePrice: 3500, avgLifespanHours: 8000 },
  { id: "cr-k1-max",       brand: "Creality", name: "Creality K1 Max",        power: 265, desc: "265W · Grande formato, câmara fechada",       avgPurchasePrice: 5500, avgLifespanHours: 8000 },
  { id: "cr-k2-plus",      brand: "Creality", name: "Creality K2 Plus Combo", power: 375, desc: "375W · Grande formato, multicolor com CFS",   avgPurchasePrice: 9500, avgLifespanHours: 10000 },
  { id: "cr-sparkx-i7", brand: "Creality", name: "Creality SPARKX i7 Combo", power: 195, desc: "195W · Multicolor com 4 cores", avgPurchasePrice: 4200, avgLifespanHours: 8000 },

  { id: "el-centauri",     brand: "Elegoo", name: "Elegoo Centauri Carbon", power: 240, desc: "240W · CoreXY, câmara fechada",                avgPurchasePrice: 2700, avgLifespanHours: 8000 },
  { id: "el-centauri2", brand: "Elegoo", name: "Elegoo Centauri Carbon 2 Combo", power: 185, desc: "185W · Câmara fechada, multicolor com CANVAS", avgPurchasePrice: 4500, avgLifespanHours: 8000 },

  { id: "pr-mk4s",     brand: "Prusa", name: "Prusa MK4S",     power: 120, desc: "120W · Referência em confiabilidade",  avgPurchasePrice: 7500,  avgLifespanHours: 12000 },
  { id: "pr-core-one", brand: "Prusa", name: "Prusa CORE One", power: 135, desc: "135W · CoreXY, câmara fechada",        avgPurchasePrice: 10500, avgLifespanHours: 12000 },

  { id: "ac-kobra3",   brand: "Anycubic", name: "Anycubic Kobra 3 Combo",  power: 310, desc: "310W · Multicolor com ACE Pro",       avgPurchasePrice: 3300, avgLifespanHours: 7000 },
  { id: "ac-kobra-s1", brand: "Anycubic", name: "Anycubic Kobra S1 Combo", power: 270, desc: "270W · Câmara fechada, multicolor",   avgPurchasePrice: 4500, avgLifespanHours: 8000 },
  { id: "ac-kobra-x", brand: "Anycubic", name: "Anycubic Kobra X", power: 190, desc: "190W · Multicolor com 4 cores", avgPurchasePrice: 3400, avgLifespanHours: 7000 },

  { id: "ff-ad5m",     brand: "Flashforge", name: "Flashforge Adventurer 5M",     power: 195, desc: "195W · CoreXY compacta",          avgPurchasePrice: 2500, avgLifespanHours: 7000 },
  { id: "ff-ad5x", brand: "Flashforge", name: "Flashforge AD5X", power: 175, desc: "175W · CoreXY, multicolor com 4 cores", avgPurchasePrice: 3400, avgLifespanHours: 7000 },

  { id: "sm-u1",       brand: "Snapmaker", name: "Snapmaker U1", power: 230, desc: "230W · Multicolor com 4 cabeças de impressão", avgPurchasePrice: 10000, avgLifespanHours: 10000 },

];

// "Outra impressora": potência (e, opcionalmente, o preço pago) informados
// pela pessoa. A vida útil usa um padrão genérico.
export const CUSTOM_PRINTER_ID = "custom";

/**
 * Saíram da lista em 23/12/2026 por não terem consumo confirmado. Orçamentos e
 * configurações que ainda citam uma delas abrem como "Outra impressora" com a
 * última estimativa de potência (W) e o preço médio (R$).
 */
export const RETIRED_PRINTERS: Record<string, { power: string; price: string }> = {
  "cr-ender3-v3-se": { power: "205", price: "1500" },
  "cr-ender3-v3-ke": { power: "235", price: "2000" },
  "el-neptune4": { power: "240", price: "1500" },
  "el-neptune4-pro": { power: "240", price: "1900" },
  "ff-ad5m-pro": { power: "195", price: "3300" },
  "qd-q1-pro": { power: "300", price: "3300" },
  "sv-sv06": { power: "165", price: "1400" },
};
export const CUSTOM_PRINTER_LIFESPAN_HOURS = 8000;

// kWh residencial com impostos (R$), usado na dica e no exemplo; abaixo de
// KWH_LOW a pessoa provavelmente digitou a tarifa sem impostos.
export const KWH_REFERENCE = "1.10";
export const KWH_LOW = 0.9;

// Energia além da potência × horas (as fontes estão no CLAUDE.md)
export const ENERGY = {
  /** kWh para aquecer mesa e bico, uma vez por mesa impressa */
  heatUpKwh: 0.1,
  /** multiplica a potência das impressoras da lista nos materiais com `hot` */
  hotFactor: 1.5,
};

/** Peça que falha também gasta a máquina. A V3 não contava: a comparação com ela desliga aqui. */
export const FAILURE = { countsWear: true };

export interface Material {
  id: string;
  group: string;
  name: string;
  pricePerKg: number | null;
  /** pede mesa e câmara mais quentes: gasta mais energia que o PLA */
  hot?: true;
}

// Filamentos (preço médio por kg em R$), agrupados por tipo.
// "Outro" fica sempre por último: é a opção de personalizar.
export const MATERIALS: Material[] = [
  { id: "pla-basic",   group: "PLA",        name: "PLA Basic",   pricePerKg: 109.90 },
  { id: "pla-matte",   group: "PLA",        name: "PLA Matte",   pricePerKg: 119.90 },
  { id: "silk-pla",    group: "PLA",        name: "PLA Silk",    pricePerKg: 129.90 },
  { id: "pla-cf",      group: "PLA",        name: "PLA-CF (fibra de carbono)", pricePerKg: 179.90 },
  { id: "petg-basic",  group: "Engenharia", name: "PETG Basic",  pricePerKg: 109.90 },
  { id: "petg-cf",     group: "Engenharia", name: "PETG-CF",     pricePerKg: 169.90 },
  { id: "abs",         group: "Engenharia", name: "ABS",         pricePerKg: 99.90, hot: true },
  { id: "asa",         group: "Engenharia", name: "ASA",         pricePerKg: 129.90, hot: true },
  { id: "pc",          group: "Engenharia", name: "PC (policarbonato)", pricePerKg: 199.90, hot: true },
  { id: "pa-nylon",    group: "Engenharia", name: "PA / Nylon",  pricePerKg: 249.90, hot: true },
  { id: "tpu-95a",     group: "Flexível",   name: "TPU 95A",     pricePerKg: 149.90 },
  { id: "outro",       group: "Outro",      name: "Outro (personalizado)", pricePerKg: null },
];

// Valor-hora usado no cálculo de "Mão de obra" quando a pessoa ainda não
// configurou o próprio valor-hora nas Configurações da loja.
export const DEFAULT_HOURLY_RATE = 30;

// Nome usado no orçamento quando a pessoa não dá nome à peça.
export const DEFAULT_JOB_NAME = "Peça personalizada";

export type ProCostId =
  | "wear" | "labor" | "failure" | "packaging" | "materials"
  | "shopee" | "meli" | "shipping" | "card" | "commission" | "fixed" | "taxes";

export interface ProCost {
  id: ProCostId;
  label: string;
  /** "currency" soma direto em R$; "percent" incide sobre filamento + energia + desgaste;
   *  "laborMinutes" vira R$ com o valor-hora ((valor-hora ÷ 60) × minutos) */
  unit: "currency" | "percent" | "laborMinutes";
  placeholder: string;
  /** usado só no texto do WhatsApp */
  emoji: string;
  /** explicação do "i": o que é e quando ligar */
  hint: string;
  fieldLabel?: string;
  errorText?: string;
  /** botões de sugestão, na unidade do custo; nada vem preenchido */
  shortcuts?: number[];
}

// Custos do modo Profissional. A ordem é a mesma da V3: ela define a ordem
// das linhas no orçamento (WhatsApp e PDF) e na composição do preço.
export const PRO_COSTS: ProCost[] = [
  { id: "wear",      label: "Desgaste da máquina", unit: "currency", placeholder: "5,00", emoji: "🔧",
    hint: "Um pouquinho do preço da impressora em cada peça: bico, correias e a própria máquina gastam com o uso. Ligue para ter dinheiro quando precisar de manutenção ou de outra impressora. Calculamos sozinho pelo preço e pela vida útil dela." },
  { id: "labor",     label: "Mão de obra",         unit: "laborMinutes", fieldLabel: "Tempo de preparo",
    errorText: "Informe o tempo de preparo, em minutos.", placeholder: "15", emoji: "🧑‍🔧",
    hint: "O seu tempo de trabalho: fatiar, preparar a mesa, tirar suportes, lixar, pintar e montar. Some os minutos da mesa inteira, sem contar a impressão. Ligue se você quer receber pelo trabalho além do lucro.",
    shortcuts: [5, 15, 30] },
  { id: "failure",   label: "Margem de falha",     unit: "percent",  placeholder: "10", emoji: "⚠️",
    hint: "Uma reserva para as peças que dão errado e vão para o lixo. É uma % sobre filamento, energia e desgaste (se ligado). O comum é 5% a 15%: use mais em peça alta, fina ou demorada.",
    shortcuts: [5, 10, 15] },
  { id: "packaging", label: "Embalagem",           unit: "currency", placeholder: "3,00", emoji: "🎁",
    hint: "Tudo o que você gasta para embalar uma peça: caixa, sacola, plástico bolha, fita e etiqueta. Ligue se a peça sai embalada.",
    shortcuts: [2, 3.5, 6] },
  { id: "materials", label: "Materiais e insumos", unit: "currency", placeholder: "5,00", emoji: "🧲",
    hint: "O que vai na peça além do filamento: argola, ímã, parafuso, cola, tinta, NFC. Coloque o valor gasto em cada peça.",
    shortcuts: [1, 3, 5] },
  { id: "shopee",    label: "Taxa Shopee",         unit: "currency", placeholder: "4,00", emoji: "🛒",
    hint: "O que a Shopee desconta de cada venda: comissão + valor fixo, pela faixa do preço. Ligue só se for vender lá. Vende como CPF e passou de 450 pedidos em 90 dias? São mais R$ 3 por item: use Personalizado." },
  { id: "meli",      label: "Taxa Mercado Livre",  unit: "currency", placeholder: "10,00", emoji: "🛍️",
    hint: "O que o Mercado Livre desconta de cada venda: comissão + envio. Ligue só se for vender lá. A comissão muda por categoria: 11,5% no Clássico para enfeites, vasos e bonecos, 14% para chaveiros, e 5 pontos a mais no Premium. Sem escolher, usamos a maior, para não faltar no seu lucro." },
  { id: "shipping",  label: "Frete",               unit: "currency", placeholder: "15,00", emoji: "🚚",
    hint: "O envio que sai do seu bolso, por peça. Entra no preço, mas não gera lucro. Não ligue se o cliente paga o frete à parte.",
    shortcuts: [10, 20, 30] },
  { id: "card",      label: "Taxa do cartão",      unit: "percent",  placeholder: "5", emoji: "💳",
    hint: "O que a maquininha ou o link de pagamento desconta da venda. Muda no débito, no crédito e no parcelado: confira a sua. Não ligue se o cliente paga no Pix ou em dinheiro.",
    shortcuts: [2, 5, 10] },
  { id: "commission", label: "Comissão de venda", unit: "percent",  placeholder: "10", emoji: "🤝",
    hint: "A parte de quem vende por você: loja parceira, vendedor ou afiliado. É uma % do preço combinada antes. Ligue só quando outra pessoa fizer a venda.",
    shortcuts: [5, 10, 30] },
  { id: "fixed",     label: "Custos fixos",        unit: "percent",  placeholder: "5", emoji: "🏠",
    hint: "As contas que chegam todo mês, vendendo ou não: internet, aluguel, assinaturas, ferramentas e divulgação. Para achar a sua %: contas do mês ÷ vendas do mês × 100. Exemplo: R$ 200 de contas e R$ 2.000 de vendas = 10%.",
    shortcuts: [5, 10, 15] },
  { id: "taxes",     label: "Impostos",            unit: "percent",  placeholder: "6", emoji: "🏛️",
    hint: "O imposto que a empresa paga sobre a venda. No Simples, começa em 4% (comércio) ou 4,5% (indústria). No MEI: guia do mês ÷ vendas do mês × 100. Na dúvida, pergunte ao seu contador.",
    shortcuts: [4, 4.5, 6] },
];

// Custos que entram na base da margem de lucro (geram lucro proporcional).
// Os demais (Shopee, Mercado Livre, Frete, Cartão, Comissão, Custos fixos, Impostos) só são repassados.
export const GROUP1_PRO_COST_IDS: ProCostId[] = ["wear", "labor", "failure", "packaging", "materials"];

// Custo da empresa: o que vender e manter o negócio cobram. O resto é custo do produto.
export const COMPANY_COST_IDS: ProCostId[] = ["shopee", "meli", "shipping", "card", "commission", "fixed", "taxes"];

// ---------------------------------------------------------
// SHOPEE: comissão + taxa fixa pela faixa do preço (tabela CNPJ, em vigor
// desde 01/10/2026). CPF com mais de 450 pedidos em 90 dias paga mais R$ 3.
// Fonte: https://seller.shopee.com.br/edu/article/18483 (lida em 29/12/2026)
// ---------------------------------------------------------
export interface FeeTier { min: number; max: number; commissionPct: number; fixedFee: number }

export const SHOPEE_TIERS: FeeTier[] = [
  // abaixo de R$ 9 a taxa fixa é metade do preço: 20% + 50%
  { min: 0,   max: 9,        commissionPct: 70, fixedFee: 0 },
  { min: 9,   max: 80,       commissionPct: 20, fixedFee: 4.5 },
  { min: 80,  max: 100,      commissionPct: 14, fixedFee: 16 },
  { min: 100, max: 200,      commissionPct: 14, fixedFee: 20 },
  { min: 200, max: Infinity, commissionPct: 14, fixedFee: 26 },
];

// ---------------------------------------------------------
// MERCADO LIVRE: comissão do tipo de anúncio + envio por peso e preço. Desde
// 02/03/2026 o envio substitui o custo fixo por venda abaixo de R$ 79.
// Vale para reputação verde ou sem reputação, em Full, Coleta e Agências.
// Tabela oficial, conferida linha a linha em 29/12/2026:
// https://www.mercadolivre.com.br/ajuda/40538
// ---------------------------------------------------------
/**
 * Comissão do Clássico, que muda por categoria; o Premium cobra 5 pontos a mais.
 * Conferido em 29/12/2026 em mercadolivre.com.br/landing/custos-de-venda/tarifas-de-venda:
 * vasos, bonecos e lembrancinhas 11,5%; chaveiros 14%. Sem escolha vale a maior,
 * para o lucro nunca sair menor que o prometido.
 */
export const MELI_CLASSICO_OPTIONS = [10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14];
export const MELI_PREMIUM_EXTRA = 5;

/** Onde começa cada coluna de preço de MELI_SHIPPING. */
export const MELI_PRICE_STARTS = [0, 19, 49, 79, 100, 120, 150, 200];

/** Folga da embalagem somada ao peso da peça, em gramas. */
export const MELI_PACKAGING_GRAMS = 100;

/** Pesos oferecidos em "Mudar peso", em kg (cada um é uma linha da tabela). */
export const MELI_WEIGHT_OPTIONS = [0.3, 0.5, 1, 2, 3, 5, 10, 20, 30];

// shortcut: acima de 30 kg usa a última linha, ampliar se alguém vender peça tão pesada
export const MELI_SHIPPING: { maxKg: number; fees: number[] }[] = [
  { maxKg: 0.3, fees: [5.65, 6.85, 8.15, 12.95, 14.95, 16.95, 19.05, 21.65] },
  { maxKg: 0.5, fees: [5.95, 6.95, 8.25, 13.85, 16.15, 18.15, 20.45, 23.25] },
  { maxKg: 1, fees: [6.05, 7.15, 8.45, 14.45, 16.85, 19.05, 21.35, 24.45] },
  { maxKg: 1.5, fees: [6.15, 7.35, 8.65, 14.75, 17.15, 19.45, 21.75, 25.45] },
  { maxKg: 2, fees: [6.25, 7.45, 8.75, 15.05, 17.65, 19.85, 22.25, 25.55] },
  { maxKg: 3, fees: [6.35, 8.65, 9.15, 16.45, 19.15, 21.65, 24.35, 27.05] },
  { maxKg: 4, fees: [6.45, 8.75, 9.75, 17.85, 20.75, 23.35, 26.35, 29.25] },
  { maxKg: 5, fees: [6.55, 8.85, 10.25, 19.75, 22.85, 26.05, 29.25, 32.45] },
  { maxKg: 6, fees: [6.65, 8.95, 10.35, 25.95, 29.15, 33.35, 36.45, 40.85] },
  { maxKg: 7, fees: [6.75, 9.05, 10.45, 27.55, 31.65, 36.75, 40.85, 45.25] },
  { maxKg: 8, fees: [6.85, 9.25, 10.55, 29.45, 34.35, 39.25, 44.15, 49.35] },
  { maxKg: 9, fees: [6.95, 9.35, 10.65, 30.25, 35.25, 40.35, 45.35, 50.75] },
  { maxKg: 10, fees: [7.05, 9.45, 10.85, 38.25, 45.05, 51.95, 58.75, 65.85] },
  { maxKg: 11, fees: [7.05, 9.65, 11.05, 41.65, 48.55, 55.45, 62.35, 69.35] },
  { maxKg: 13, fees: [7.15, 10.05, 11.45, 42.55, 49.75, 56.85, 63.85, 70.95] },
  { maxKg: 15, fees: [7.25, 10.25, 11.65, 45.55, 52.95, 60.55, 68.15, 75.65] },
  { maxKg: 17, fees: [7.35, 10.45, 11.85, 48.95, 56.55, 64.05, 71.35, 79.35] },
  { maxKg: 20, fees: [7.45, 10.65, 12.05, 55.15, 64.35, 73.55, 82.75, 91.95] },
  { maxKg: 25, fees: [7.65, 11.05, 12.25, 64.55, 75.75, 85.45, 96.25, 106.85] },
  { maxKg: 30, fees: [7.75, 11.25, 12.45, 66.45, 76.05, 86.25, 97.15, 107.85] },
];
