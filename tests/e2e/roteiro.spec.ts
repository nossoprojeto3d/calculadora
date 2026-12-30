// Roteiro de teste do CLAUDE.md, automatizado. Roda em celular (Safari e Chrome) e desktop.
// As contas são refeitas aqui, à mão, com a fórmula do README.
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { servidorConta } from "../servidor-conta";

const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  // estatísticas externas fora do teste (e aviso de cookies já respondido)
  await page.route(/googletagmanager|cloudflareinsights|google-analytics/, (r) => r.abort());
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("np3d_teste")) {
      localStorage.clear();
      localStorage.setItem("nossoprojeto3d-medicao", "denied");
      localStorage.setItem("np3d_free_popup_last_shown", String(Date.now()));
      localStorage.setItem("np3d_settings_seen", "1"); // a dica da engrenagem tem teste próprio
      sessionStorage.setItem("np3d_teste", "1");
    }
  });
});

test.afterEach(() => {
  // só o bloqueio proposital das estatísticas pode aparecer
  expect(errors.filter((e) => !/ERR_FAILED|Failed to load resource|cloudflareinsights|Access-Control-Allow-Origin/.test(e))).toEqual([]);
});

const price = async (page: Page) => {
  await page.waitForTimeout(100);
  return Number(await page.locator("#precoFinal").getAttribute("data-value"));
};

async function pickPrinter(page: Page, search: string, name: RegExp) {
  await page.locator("#printerSelect").click();
  await page.getByRole("searchbox", { name: "Buscar impressora" }).fill(search);
  await page.getByRole("dialog").getByRole("button", { name }).first().click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

async function fillBasic(page: Page) {
  await pickPrinter(page, "P1S", /P1S/);
  await page.locator("#materialSelect").click();
  await page.getByRole("searchbox", { name: "Buscar filamento" }).fill("matte");
  await page.getByRole("dialog").getByRole("button", { name: /PLA Matte/ }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.locator("#pricePerKg")).toHaveValue("119,90");
  await page.fill("#kwhPrice", "0,92");
  await page.fill("#printHours", "3");
  await page.fill("#printMinutes", "15");
  await page.fill("#printGrams", "62,5");
  await page.fill("#marginPct", "150");
}

test("1. abre sem erros, sem violação de CSP e sem rolagem horizontal", async ({ page }) => {
  const csp: string[] = [];
  page.on("console", (m) => { if (/Content.Security.Policy|CSP/i.test(m.text())) csp.push(m.text()); });
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Bote o preço certo");
  expect(csp).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("2. modo Básico confere com a fórmula, e 5. arredonda para ,90", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  // filamento + energia + 150% de lucro
  const filament = (62.5 / 1000) * 119.9;
  const energy = ((160 / 1000) * 3.25 + 0.1) * 0.92; // + aquecimento
  const expected = (filament + energy) * 2.5;
  expect(await price(page)).toBe(Math.floor(Math.round(expected * 100) / 100) + 0.9); // arredondado: 20,90
  await page.locator("#roundToggle").click();
  expect(await price(page)).toBeCloseTo(expected, 10);
});

test("3. modo Profissional: desgaste, mão de obra e embalagem sobem o preço", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  await page.locator("#roundToggle").click();
  const basic = await price(page);
  await page.getByRole("tab", { name: "Profissional" }).click();
  await page.locator("#proWearToggle").click();
  await expect(page.locator("#proWear")).toHaveValue("2,44"); // 7.500 ÷ 10.000h × 3h15
  await page.locator("#proLaborToggle").click();
  await page.fill("#proLabor", "20"); // 20min × R$ 30/h = R$ 10
  await page.locator("#proPackagingToggle").click();
  await page.fill("#proPackaging", "3,50");
  const base = (62.5 / 1000) * 119.9 + (0.16 * 3.25 + 0.1) * 0.92;
  const expected = (base + 2.44 + 10 + 3.5) * 2.5;
  const pro = await price(page);
  expect(pro).toBeCloseTo(expected, 10);
  expect(pro).toBeGreaterThan(basic);
});

test("4. Shopee e Mercado Livre: o preço final cobre a comissão e o imposto", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  await page.locator("#roundToggle").click();
  await page.getByRole("tab", { name: "Profissional" }).click();
  await page.locator("#proTaxesToggle").click();
  await page.fill("#proTaxes", "6");
  const costsAndProfit = ((62.5 / 1000) * 119.9 + (0.16 * 3.25 + 0.1) * 0.92) * 2.5;

  await page.locator("#proShopeeToggle").click();
  // faixa automática: R$ 9 a R$ 79,99 (20% + R$ 4,50)
  await expect(page.getByRole("button", { name: /Automática.*De R\$\s9,00 a R\$\s79,99: 20% \+ R\$\s4,50/ })).toHaveAttribute("aria-pressed", "true");
  let p = await price(page);
  expect(Math.abs(p * (1 - 0.20 - 0.06) - (costsAndProfit + 4.5))).toBeLessThan(0.01);
  // a faixa acompanha o preço
  await page.fill("#printGrams", "900");
  await expect(page.getByRole("button", { name: /Automática.*A partir de R\$\s200,00: 14% \+ R\$\s26,00/ })).toBeVisible();
  await page.fill("#printGrams", "62,5");

  await page.locator("#proMeliToggle").click();
  await expect(page.getByText("Taxa Shopee desligada")).toBeVisible();
  await expect(page.locator("#proShopeeToggle")).toHaveAttribute("aria-checked", "false");
  p = await price(page);
  // Premium 19% + envio: 62,5 g com a embalagem é pacote de até 300 g
  expect(Math.abs(p * (1 - 0.19 - 0.06) - (costsAndProfit + 6.85))).toBeLessThan(0.01);
  await expect(page.getByText(/Envio: R\$\s6,85/)).toBeVisible();
  await page.getByRole("button", { name: "Mudar peso" }).click();
  await page.getByRole("button", { name: "até 5 kg" }).click();
  await expect(page.getByText("Pacote de até 5 kg, escolhido por você")).toBeVisible();
  p = await price(page);
  expect(Math.abs(p * (1 - 0.19 - 0.06) - (costsAndProfit + 8.85))).toBeLessThan(0.01);
});

test("5b. ponto de milhar digitado tecla a tecla: 1.500 é mil e quinhentos", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  const grams = page.locator("#printGrams");
  await grams.fill("1500");
  const certo = await price(page);
  for (const texto of ["1.500", "1.500,00", "1500,0"]) {
    await grams.fill("");
    await grams.pressSequentially(texto);
    await expect(grams).toHaveValue(texto);
    expect(await price(page)).toBe(certo);
  }
  await grams.fill("");
  await grams.pressSequentially("62.5");
  await grams.blur();
  await expect(grams).toHaveValue("62,5");
});

test("6. Meus orçamentos: salvar, apagar com o lixinho e Limpar tudo", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  await page.fill("#jobName", "Vaso <b>teste</b>");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Meus orçamentos" })).toContainText("1");

  await page.getByRole("button", { name: "Novo orçamento" }).click();
  await page.getByRole("button", { name: /Ver um exemplo/ }).click();
  await page.getByRole("button", { name: "Salvar", exact: true }).click();

  await page.getByRole("button", { name: "Meus orçamentos" }).click();
  const sheet = page.getByRole("dialog");
  // texto digitado aparece como texto, nunca como HTML
  await expect(sheet.getByText("Vaso <b>teste</b>")).toBeVisible();
  await sheet.getByRole("button", { name: "Excluir Vaso <b>teste</b>" }).click();
  await expect(sheet.getByText("Vaso <b>teste</b>")).toHaveCount(0);
  await sheet.getByRole("button", { name: "Limpar tudo" }).click();
  await expect(sheet.getByText("Tudo apagado")).toBeVisible();
  await sheet.getByRole("button", { name: "Desfazer" }).click();
  await expect(sheet.getByText("Suporte de celular")).toBeVisible();
  await sheet.getByRole("button", { name: "Limpar tudo" }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("np3d_history") || "[]").length)).toBe(0);
});

test("6b. abre orçamentos salvos pela V3", async ({ page }) => {
  await page.goto("./");
  // orçamento salvo no formato da V3 (mesmas chaves)
  await page.evaluate(() => {
    localStorage.setItem("np3d_history", JSON.stringify([{
      id: "bv3teste", savedAt: Date.now() - 86400000, name: "Chaveiro V3", price: 18.99,
      printerName: "Bambu Lab A1 Mini", materialName: "PETG Basic", time: "1h10", grams: 22, proMode: true,
      state: { mode: "profissional", shopeeTier: null, meliTier: null, values: {
        customPrinterPower: "", customPrinterPrice: "", printerSelect: "a1-mini", kwhPrice: "0.85",
        materialSelect: "petg-basic", pricePerKg: "109.90", customMaterialName: "", jobName: "Chaveiro V3",
        printHours: "1", printMinutes: "10", printGrams: "22", marginPct: "200", marginFixed: "", roundToggle: true,
        proWearToggle: true, proWear: "0.42", proLaborToggle: true, proLabor: "15", proFailureToggle: false, proFailure: "",
        proPackagingToggle: true, proPackaging: "2", proMaterialsToggle: false, proMaterials: "",
        proShopeeToggle: false, proMeliToggle: false, proMeliAdType: "premium", proShippingToggle: false, proShipping: "",
        proTaxesToggle: false, proTaxes: "", proShopeeCustomPct: "", proShopeeCustomFixed: "", proMeliCustomPct: "", proMeliCustomFixed: "",
      } },
    }]));
  });
  // espera o service worker terminar de registrar antes de recarregar
  await page.evaluate(() => navigator.serviceWorker?.ready);
  await page.reload();
  await page.getByRole("button", { name: "Meus orçamentos" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Chaveiro V3/ }).click();
  // (2,4178 + 0,2040 + 0,42 + 7,50 + 2) × 3 = 37,63 → 37,90
  const base = (22 / 1000) * 109.9 + (0.12 * (1 + 10 / 60) + 0.1) * 0.85;
  const expected = Math.floor(Math.round((base + 0.42 + 7.5 + 2) * 3 * 100) / 100) + 0.9;
  expect(await price(page)).toBe(expected);
  await expect(page.locator("#proWear")).toHaveValue("0,42");
});

test("7. WhatsApp: link e emojis no texto (versão completa)", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  await page.getByRole("radio", { name: "Eu (completo)" }).click();
  const href = await page.getByRole("link", { name: "Enviar no WhatsApp" }).getAttribute("href");
  expect(href).toMatch(/^https:\/\/api\.whatsapp\.com\/send\?text=/);
  // o real usa espaço não separável depois do "R$", como na V3
  const text = decodeURIComponent(href!.split("text=")[1]).replace(/\u00a0/g, " ");
  expect(text).toContain("🧾 *Orçamento — Peça personalizada*");
  expect(text).toContain("🖨️ Impressora: Bambu Lab P1S");
  expect(text).toContain("⚡ Energia: R$");
  expect(text).toContain("✅ *Preço final: R$ 20,90*");
  expect(text).not.toContain("�");
});

test("8. PDF: gera o arquivo", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  await page.fill("#jobName", "Suporte de fone");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^orcamento-suporte-de-fone-\d{4}-\d{2}-\d{2}\.pdf$/);
});

test("9. campos com 16px ou mais (sem zoom no iPhone)", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("tab", { name: "Profissional" }).click();
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("input, select, textarea")]
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
      .map((el) => el.id || el.outerHTML.slice(0, 60)));
  expect(small).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("validação: Calcular mostra o que falta e leva até o campo", async ({ page }) => {
  await page.goto("./");
  await page.locator("#calcBtn").click();
  // mesma ordem da V3: o material é o primeiro campo conferido
  await expect(page.getByText("Selecione um material.")).toBeVisible();
  await expect(page.getByText("Informe o valor do kWh da sua energia.")).toBeVisible();
  await expect(page.locator("#materialSelect")).toBeFocused();
  // e a tela rola até ele (no Safari o foco chegou a cancelar a rolagem)
  await expect(page.locator("#materialSelect")).toBeInViewport();
  await page.fill("#kwhPrice", "0,85");
  await expect(page.getByText("Informe o valor do kWh da sua energia.")).toHaveCount(0);
});

test("10. orçamento para o cliente: sem custos e com os dados da loja", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  // começa na versão completa (Eu); ao escolher Cliente, aparece o lembrete da loja
  await expect(page.getByRole("radio", { name: "Eu (completo)" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("radio", { name: "Cliente", exact: true }).click();
  await expect(page.getByText("Coloque o nome e o logo da sua loja")).toBeVisible();
  // no celular, escolher Cliente recolhe custos e lucro
  const verCustos = page.getByRole("button", { name: "Ver custos e lucro" });
  if (await verCustos.isVisible()) {
    await page.getByRole("radio", { name: "Eu (completo)" }).click();
    await verCustos.click();
    await expect(page.locator("#orcamento-detalhes")).toBeVisible();
    await page.getByRole("radio", { name: "Cliente", exact: true }).click();
    await expect(page.locator("#orcamento-detalhes")).toHaveCount(0);
  }

  await page.getByRole("button", { name: /Dados para o cliente/ }).click();
  await page.fill("#clientName", "Maria <Souza>");
  await page.fill("#deliveryTime", "5 dias úteis");
  await expect(page.locator("#validityDays")).toHaveValue("7");
  await page.fill("#notes", "Cor preta 🖤");
  // foto da peça: vai só no PDF do cliente, com prévia e botão de remover
  await page.getByLabel("Escolher foto da peça").setInputFiles("public/assets/compartilhar.jpg");
  await expect(page.getByRole("img", { name: "Foto da peça" })).toBeVisible();

  const href = await page.getByRole("link", { name: "Enviar ao cliente" }).getAttribute("href");
  const text = decodeURIComponent(href!.split("text=")[1]).replace(/\u00a0/g, " ");
  expect(text).toContain("Olá, Maria <Souza>! Segue o orçamento 😊");
  expect(text).toContain("🧾 *Peça personalizada*");
  expect(text).toContain("🧵 Material: PLA Matte");
  expect(text).toContain("📅 Prazo: 5 dias úteis");
  expect(text).toContain("💰 *Valor: R$ 20,90*");
  expect(text).toMatch(/⏳ Válido até \d{2}\/\d{2}\/\d{4}/);
  expect(text).toContain("📝 Cor preta 🖤");
  for (const internal of ["Custo", "Lucro", "Energia", "Filamento", "Impressora"]) expect(text).not.toContain(internal);
  expect(text).not.toContain("\uFFFD");

  // loja configurada: o lembrete some e a assinatura entra
  await page.getByRole("button", { name: "Configurar" }).click();
  await page.getByLabel("Escolher logo da loja").setInputFiles("public/assets/logo.png");
  await expect(page.getByRole("img", { name: "Logo da sua loja" })).toBeVisible();
  await page.fill("#settingsStoreName", "Ateliê Camadas");
  // salva sozinho ao fechar (sem botão "Salvar")
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("Coloque o nome e o logo da sua loja")).toHaveCount(0);
  const href2 = await page.getByRole("link", { name: "Enviar ao cliente" }).getAttribute("href");
  expect(decodeURIComponent(href2!)).toContain("🏪 Ateliê Camadas");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^orcamento-peca-personalizada-maria-souza-\d{4}-\d{2}-\d{2}\.pdf$/);
});

test("11. custo PRO ligado e vazio: mantém o preço, bloqueia o envio e alerta ao calcular", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  await page.locator("#roundToggle").click();
  const before = await price(page);
  await page.getByRole("tab", { name: "Profissional" }).click();
  await page.locator("#proLaborToggle").click();
  // o preço continua (sem a mão de obra), mas nada pode ser enviado
  expect(await price(page)).toBeCloseTo(before, 10);
  await expect(page.getByText(/Falta preencher: Mão de obra/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Enviar no WhatsApp" })).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByRole("button", { name: "PDF" })).toBeDisabled();
  // ao calcular, o campo vazio fica em vermelho
  await page.locator("#calcBtn").click();
  await expect(page.getByText("Informe o tempo de preparo, em minutos.")).toBeVisible();
  await page.fill("#proLabor", "20");
  await expect(page.getByText(/Falta preencher/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Enviar no WhatsApp" })).not.toHaveAttribute("aria-disabled", "true");
  expect(await price(page)).toBeCloseTo(before + 10 * 2.5, 10); // R$ 10 de mão de obra × 2,5 (150% de lucro)
});

test("12. calculadoras de apoio: só no computador, desligadas ao abrir e sem atrapalhar o formulário", async ({ page, isMobile }) => {
  await page.goto("./");
  const simplesBtn = page.getByRole("button", { name: "Calculadora", exact: true });
  const horasBtn = page.getByRole("button", { name: "Calculadora de horas", exact: true });
  const largura = page.viewportSize()?.width ?? 0;
  if (isMobile || largura < 1024) {
    // no celular nada muda
    await expect(simplesBtn).toHaveCount(0);
    await expect(horasBtn).toHaveCount(0);
    return;
  }
  await expect(simplesBtn).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("dialog", { name: /^Calculadora/ })).toHaveCount(0);

  await simplesBtn.click();
  const simples = page.getByRole("dialog", { name: "Calculadora", exact: true });
  await expect(simplesBtn).toHaveAttribute("aria-pressed", "true");
  for (const t of ["1", "2", "+", "3", "0", ",", "5", "="]) await simples.getByRole("button", { name: t, exact: true }).click();
  await expect(simples).toContainText("42,5");

  await horasBtn.click();
  const horas = page.getByRole("dialog", { name: "Calculadora de horas" });
  const campo = horas.getByLabel("Duração");
  for (const v of ["2:30", "45m"]) { await campo.fill(v); await campo.press("Enter"); }
  await campo.fill("1h"); await campo.press("Shift+Enter");
  await expect(horas).toContainText("2:15");
  await expect(horas).toContainText("2,25 h");

  // com as duas abertas o formulário continua usável
  await page.fill("#printGrams", "62,5");
  await expect(page.locator("#printGrams")).toHaveValue("62,5");

  await horas.getByRole("button", { name: "Fechar calculadora de horas" }).click();
  await expect(horas).toHaveCount(0);
  await expect(horasBtn).toHaveAttribute("aria-pressed", "false");
  await simplesBtn.click();
  await expect(simples).toHaveCount(0);
});

test("14. preço de venda próprio: edita, vai no envio e volta ao sugerido", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  const suggested = await price(page);
  await page.getByRole("button", { name: "Editar preço de venda" }).click();
  await expect(page.locator("#salePrice")).toBeFocused();
  await page.locator("#salePrice").fill("30,50");
  await page.locator("#salePrice").press("Enter");
  expect(await price(page)).toBe(30.5);
  await expect(page.getByText("Seu preço", { exact: true })).toBeVisible();
  const href = await page.getByRole("link", { name: "Enviar no WhatsApp" }).getAttribute("href");
  expect(decodeURIComponent(href!).replace(/ /g, " ")).toContain("✅ *Preço final: R$ 30,50*");
  await page.getByRole("radio", { name: "Cliente", exact: true }).click();
  const href2 = await page.getByRole("link", { name: "Enviar ao cliente" }).getAttribute("href");
  expect(decodeURIComponent(href2!).replace(/ /g, " ")).toContain("💰 *Valor: R$ 30,50*");
  // abaixo do custo avisa o prejuízo
  await page.getByRole("button", { name: "Editar preço de venda" }).click();
  await page.locator("#salePrice").fill("1");
  await page.locator("#salePrice").press("Enter");
  await expect(page.getByText(/Abaixo do custo: prejuízo de/)).toBeVisible();
  await page.getByRole("button", { name: "Usar sugerido" }).click();
  expect(await price(page)).toBe(suggested);
  await expect(page.getByText(/Abaixo do custo/)).toHaveCount(0);
});

test("15. foto da peça no computador: cola com Ctrl+V / ⌘V", async ({ page, isMobile }) => {
  test.skip(isMobile, "colar imagem é só no computador");
  await page.goto("./");
  await page.getByRole("button", { name: /Dados para o cliente/ }).click();
  await expect(page.getByText(/cole com/)).toBeVisible();
  // simula um print na área de transferência
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 40; canvas.height = 30;
    canvas.getContext("2d")!.fillRect(0, 0, 40, 30);
    const blob = await new Promise<Blob>((ok) => canvas.toBlob((b) => ok(b!), "image/png"));
    const dt = new DataTransfer();
    dt.items.add(new File([blob], "print.png", { type: "image/png" }));
    document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.getByRole("img", { name: "Foto da peça" })).toBeVisible();
});

test("16. idiomas e moeda: cabeçalho no computador, engrenagem no celular; pt-BR e real por padrão", async ({ page, isMobile }) => {
  await page.goto("./");
  const computador = !isMobile && (page.viewportSize()?.width ?? 0) >= 1024;
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await fillBasic(page);
  const antes = await price(page);

  // abre o lugar certo de cada aparelho e escolhe o idioma
  const escolherIdioma = async (nome: RegExp) => {
    if (computador) {
      await page.getByRole("button", { name: /^(Idioma|Language):/ }).click();
      await page.getByRole("menuitemradio", { name: nome }).click();
    } else {
      await page.getByRole("button", { name: /^(Configurações|Settings|Definições|Configuración)$/ }).click();
      await page.getByRole("dialog").getByRole("button", { name: /^(Idioma|Language)/ }).click();
      await page.getByRole("radio", { name: nome }).click();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toBeHidden();
    }
  };

  if (computador) {
    await expect(page.getByRole("button", { name: "Moeda: Real" })).toBeVisible();
  } else {
    await expect(page.getByRole("button", { name: /^Idioma:/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Moeda:/ })).toHaveCount(0);
  }

  await escolherIdioma(/English/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  // o preço não muda e continua em real
  expect(await price(page)).toBe(antes);
  await page.getByRole("radio", { name: "Me (full)" }).click();
  const href = await page.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href");
  const text = decodeURIComponent(href!.split("text=")[1]).replace(/\u00a0/g, " ");
  expect(text).toContain("Custom part");
  expect(text).toContain("R$ 20,90");
  expect(text).not.toContain("�");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  // sem rolagem horizontal em nenhum idioma (textos mais longos)
  for (const nome of [/Español/, /Portugal/]) {
    await escolherIdioma(nome);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }

  if (computador) {
    // moeda pelo cabeçalho: troca o símbolo na hora e fica salva
    await page.getByRole("button", { name: /^Moeda:/ }).click();
    await page.getByRole("menuitemradio", { name: /Euro/ }).click();
    await expect(page.getByRole("button", { name: /^Moeda: Euro/ })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: /^Moeda: Euro/ })).toBeVisible();
  }
});

test("arquivo do fatiador preenche tempo e peso total, sem campos de cor", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  await page.locator("#roundToggle").click();
  await page.getByLabel("Arquivo do fatiador").setInputFiles("tests/unit/fatiado.gcode.3mf");
  await page.getByRole("button", { name: /^Mesa 1/ }).click();
  await expect(page.locator("#printMinutes")).toHaveValue("26"); // 1516 s
  await expect(page.locator("#printGrams")).toHaveValue("11,50"); // 10,87 + 0,63
  await expect(page.getByRole("button", { name: "Adicionar cor" })).toHaveCount(0);
  const energy = ((160 / 1000) * (26 / 60) + 0.1) * 0.92;
  expect(await price(page)).toBeCloseTo(((11.5 / 1000) * 119.9 + energy) * 2.5, 8);
});

test("arquivo que não serve avisa e não mexe no que já estava preenchido", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  const before = await price(page);
  await page.getByLabel("Arquivo do fatiador").setInputFiles({ name: "foto.3mf", mimeType: "", buffer: Buffer.from("nada") });
  await expect(page.locator(".arquivo [role=alert]")).toContainText("Não achei tempo e peso");
  // .3mf de projeto, sem o resumo do fatiador (aqui, um ZIP vazio)
  await page.getByLabel("Arquivo do fatiador").setInputFiles({ name: "projeto.3mf", mimeType: "", buffer: Buffer.concat([Buffer.from("PK\x05\x06", "latin1"), Buffer.alloc(18)]) });
  await expect(page.locator(".arquivo [role=alert]")).toContainText("digite aqui os dois números");
  expect(await price(page)).toBe(before);
});

test("quem nunca abriu as Configurações vê a dica, que some de vez ao abrir ou fechar", async ({ page }) => {
  await page.goto("./");
  await page.evaluate(() => navigator.serviceWorker?.ready);
  const dica = page.locator(".dica-config");
  const recomecar = async () => { await page.evaluate(() => localStorage.removeItem("np3d_settings_seen")); await page.reload(); };
  // um aviso por vez: com o de cookies na tela (só existe no site oficial), a dica espera
  await page.evaluate(() => sessionStorage.setItem("simular_cookies", "1"));
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    if (!sessionStorage.getItem("simular_cookies")) return;
    sessionStorage.removeItem("simular_cookies");
    document.body.append(Object.assign(document.createElement("div"), { id: "np3d-cookies" }));
  }));
  await recomecar();
  await page.waitForTimeout(2500);
  await expect(dica).toHaveCount(0);
  await page.evaluate(() => document.getElementById("np3d-cookies")!.remove());
  await expect(dica).toBeVisible();
  // tocar fora esconde só nesta visita
  await page.locator("#jobName").click();
  await expect(dica).toHaveCount(0);
  // rolar a página também tira o balão da frente
  await page.reload();
  await expect(dica).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect(dica).toHaveCount(0);
  await page.reload();
  await dica.getByRole("button", { name: "Abrir Configurações" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("np3d_settings_seen"))).toBe("1");
  await recomecar();
  await dica.getByRole("button", { name: "Fechar aviso" }).click();
  await page.reload();
  await page.waitForTimeout(2500);
  await expect(dica).toHaveCount(0);
});

test("tema: claro por padrão mesmo com o aparelho no escuro, e a escolha fica salva", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("./");
  await page.evaluate(() => navigator.serviceWorker?.ready);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");
  for (const [salvo, visto] of [["system", "dark"], ["dark", "dark"], ["light", "light"]]) {
    await page.evaluate((x) => localStorage.setItem("np3d_theme", x), salvo);
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", visto);
    expect(await page.evaluate(() => localStorage.getItem("np3d_theme"))).toBe(salvo);
  }
});

test("kWh sem impostos: avisa no campo, corrige o valor salvo e some de vez", async ({ page }) => {
  await page.goto("./");
  await page.evaluate(() => localStorage.setItem("np3d_store_settings", JSON.stringify({ kwhPrice: "0.85" })));
  await page.evaluate(() => navigator.serviceWorker?.ready); // recarregar no meio do registro dá erro no Safari
  await page.reload();
  const aviso = page.getByText("parece a tarifa sem impostos");
  await expect(aviso).toBeVisible();
  await page.locator("#roundToggle").click(); // desligado: corrigir o kWh não pode religar
  const arredonda = await page.locator("#roundToggle").getAttribute("aria-checked");
  await page.getByRole("button", { name: /^Usar R\$\s1,10$/ }).click();
  await expect(page.locator("#kwhPrice")).toHaveValue("1,10");
  await expect(aviso).toHaveCount(0);
  expect(await page.locator("#roundToggle").getAttribute("aria-checked")).toBe(arredonda);
  await page.reload();
  await expect(page.locator("#kwhPrice")).toHaveValue("1,10");
  // de 0,90 para cima não avisa; abaixo, "O meu está certo" vale para as próximas aberturas
  await page.fill("#kwhPrice", "0,90");
  await expect(aviso).toHaveCount(0);
  await page.fill("#kwhPrice", "0,70");
  await expect(aviso).toBeVisible();
  await page.getByRole("button", { name: "O meu está certo" }).click();
  await expect(aviso).toHaveCount(0);
  await page.reload();
  await page.fill("#kwhPrice", "0,70");
  await expect(aviso).toHaveCount(0);
});

test("lucro: escolher entre porcentagem e valor fixo, sem apagar nada", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  await page.locator("#roundToggle").click();
  const cost = (await price(page)) / 2.5; // 150%
  await page.getByRole("radio", { name: "Valor fixo" }).click();
  await expect(page.locator("#marginPct")).toHaveCount(0);
  await page.locator("#calcBtn").click();
  await expect(page.locator("#marginFixed")).toBeFocused(); // vazio: leva ao campo que está na tela
  await page.fill("#marginFixed", "15");
  expect(await price(page)).toBeCloseTo(cost + 15, 8);
  await page.fill("#marginFixed", ""); // apagar para redigitar não muda de campo
  await page.fill("#marginFixed", "8");
  expect(await price(page)).toBeCloseTo(cost + 8, 8);
  await page.getByRole("radio", { name: "Porcentagem" }).click();
  await expect(page.locator("#marginPct")).toHaveValue("");
  await page.getByRole("button", { name: "100%", exact: true }).click();
  expect(await price(page)).toBeCloseTo(cost * 2, 8);
  // o sexto quadradinho é o campo: passar por 50 enquanto digita não pula para o atalho
  const chip50 = page.getByRole("button", { name: "50%", exact: true });
  await expect(page.locator("#marginPct")).toHaveValue("");
  await page.locator("#marginPct").pressSequentially("50");
  await expect(page.locator("#marginPct")).toHaveValue("50");
  await expect(chip50).toHaveAttribute("aria-pressed", "false");
  await page.locator("#marginPct").pressSequentially(",5");
  expect(await price(page)).toBeCloseTo(cost * 1.505, 8);
  await chip50.click();
  await expect(page.locator("#marginPct")).toHaveValue("");
  expect(await price(page)).toBeCloseTo(cost * 1.5, 8);
});

test("WhatsApp da loja: máscara ao digitar, ao corrigir no meio e no número já salvo", async ({ page }) => {
  await page.goto("./");
  await page.evaluate(() => navigator.serviceWorker?.ready);
  await page.evaluate(() => localStorage.setItem("np3d_store_settings", JSON.stringify({ whatsapp: "62993152843" })));
  await page.reload();
  await page.getByRole("button", { name: "Configurações", exact: true }).click();
  await page.getByRole("button", { name: /Sua loja|Minha loja|loja/i }).first().click();
  const campo = page.locator("#settingsWhatsapp");
  await expect(campo).toHaveValue("(62) 99315-2843");
  await campo.fill("");
  await campo.pressSequentially("11987654321");
  await expect(campo).toHaveValue("(11) 98765-4321");
  // apaga o 7 e põe um 0 no lugar, sem o cursor pular
  await campo.evaluate((e: HTMLInputElement) => e.setSelectionRange(8, 8));
  await campo.press("Backspace");
  await campo.press("0");
  await campo.blur();
  await expect(campo).toHaveValue("(11) 98065-4321");
});

test("% de lucro: fora da tela, mas na mensagem completa", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  const detalhes = page.locator("[aria-controls=orcamento-detalhes]"); // no celular começam recolhidos
  if (await detalhes.isVisible()) await detalhes.click();
  const lucro = page.locator("#orcamento dl > div").filter({ has: page.getByText("Lucro", { exact: true }) });
  await expect(lucro).toHaveText(/^Lucro\s*R\$\s[\d.,]+$/);
  const href = await page.getByRole("link", { name: "Enviar no WhatsApp" }).getAttribute("href");
  const texto = decodeURIComponent(href!), valor = (rotulo: string) => Number(texto.match(new RegExp(rotulo + ": R\\$\\s([\\d,]+)"))![1].replace(",", "."));
  // já com o arredondamento: custo + lucro fecham com o preço final
  expect(valor("Custo total") + valor("Lucro")).toBeCloseTo(await price(page), 1);
  expect(texto).toMatch(/Lucro: R\$\s[\d,]+ \(6\d(,\d)?% do preço de venda\)/);
  expect(texto).not.toContain("Arredondamento");
});

test("taxa do cartão entra no preço, e a seção do lucro mostra quanto do preço é lucro", async ({ page }) => {
  await page.goto("./");
  await fillBasic(page);
  await page.locator("#roundToggle").click();
  const antes = await price(page);
  await expect(page.locator("#lucro-do-preco")).toHaveText("Nesse orçamento, 60% do preço de venda é lucro."); // 150% sobre o custo
  await page.getByRole("tab", { name: "Profissional" }).click();
  await page.locator("#proCardToggle").click();
  await page.fill("#proCard", "5");
  expect(Math.abs(await price(page) * 0.95 - antes)).toBeLessThan(0.01);
  await expect(page.locator("#lucro-do-preco")).toHaveText("Nesse orçamento, 57% do preço de venda é lucro.");
});

test("22. o \"i\" de cada custo abre um balão inteiro na tela, sem ligar o custo; o botão de sugestão preenche", async ({ page, isMobile }) => {
  await page.goto("./");
  await fillBasic(page);
  await page.getByRole("tab", { name: "Profissional" }).click();
  const balao = page.getByRole("tooltip");
  for (const i of await page.locator("[data-dica]").all()) {
    // pior caso: o "i" encostado na barra de baixo (ou no fim da tela)
    await i.evaluate((e) => window.scrollBy(0, e.getBoundingClientRect().bottom - innerHeight + parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--dock-h") || "0")));
    if (isMobile) await i.tap(); else await i.click();
    await expect(balao).toHaveCount(1);
    const { topo, fim, limite } = await balao.evaluate((e) => ({
      topo: e.getBoundingClientRect().top, fim: e.getBoundingClientRect().bottom,
      limite: innerHeight - parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--dock-h") || "0"),
    }));
    expect(topo).toBeGreaterThan(56);
    expect(fim).toBeLessThanOrEqual(limite + 1);
    await page.keyboard.press("Escape");
    await expect(balao).toHaveCount(0);
  }
  await expect(page.locator("#proPackagingToggle")).toHaveAttribute("aria-checked", "false");
  await page.locator("#proPackagingToggle").click();
  await page.getByRole("button", { name: /3,50/ }).click();
  await expect(page.locator("#proPackaging")).toHaveValue("3,5");
});

test("layout: seções alinhadas entre si e cartões da mesma linha com a mesma altura", async ({ page }) => {
  await page.goto("./");
  await page.getByText("Profissional", { exact: true }).first().click();
  for (const nome of ["Desgaste da máquina", "Mão de obra", "Margem de falha", "Taxa Shopee"]) {
    const custo = page.getByRole("switch", { name: nome });
    if ((await custo.getAttribute("aria-checked")) !== "true") await custo.click();
  }
  const abrir = page.getByRole("button", { name: /Dados para o cliente/ });
  await expect(abrir).toHaveText("Adicionar nome, prazo e foto");
  await abrir.click();
  await expect(abrir).toHaveText("Esconder");
  const bordas = (seletor: string) => page.locator(seletor).first().evaluate((e) => {
    const r = e.getBoundingClientRect();
    return [Math.round(r.left), Math.round(r.right)];
  });
  const certo = await bordas("[data-field=jobName] .field-box");
  for (const s of ["#secao-pro", "#secao-lucro", "#secao-cliente", "[data-field=clientName] .field-box"]) expect(await bordas(s), s).toEqual(certo);
  await expect.poll(() => page.locator("#secao-pro .cartao").evaluateAll((cartoes) => {
    const linhas = new Map<number, Set<number>>();
    for (const c of cartoes) {
      const r = c.getBoundingClientRect(), y = Math.round(r.top);
      linhas.set(y, (linhas.get(y) ?? new Set()).add(Math.round(r.height)));
    }
    return [...linhas.values()].every((alturas) => alturas.size === 1);
  })).toBe(true);
});

test("buscar impressora com o teclado aberto: o campo não foge e o resultado fica à vista", async ({ page, isMobile }) => {
  test.skip(!isMobile, "o teclado na tela só existe no celular");
  await page.goto("./");
  for (const [abrir, busca, texto] of [["#printerSelect", "Buscar impressora", "snapmaker"], ["#materialSelect", "Buscar filamento", "petg"]]) {
    await page.locator(abrir).click();
    const campo = page.getByRole("searchbox", { name: busca });
    await campo.click();
    await page.waitForTimeout(600);
    const antes = (await campo.boundingBox())!;
    // o teclado encolhe só a área visível (visualViewport), como no iPhone e no Android
    const visivel = await page.evaluate(() => {
      const altura = window.innerHeight - (window.innerHeight < 600 ? 290 : 336); // teclado do iPhone SE é menor
      Object.defineProperty(window.visualViewport!, "height", { configurable: true, get: () => altura });
      window.visualViewport!.dispatchEvent(new Event("resize"));
      return altura;
    });
    await campo.fill(texto);
    await page.waitForTimeout(400);
    const depois = (await campo.boundingBox())!;
    // no celular pequeno a explicação some e o campo sobe um pouco; descer, nunca
    expect(depois.y).toBeLessThanOrEqual(antes.y + 1);
    expect(depois.y).toBeGreaterThan(0);
    const item = (await page.getByRole("dialog").locator("li button").first().boundingBox())!;
    expect(item.y + item.height).toBeLessThanOrEqual(visivel + 2);
    // "Outra impressora" e o último resultado continuam alcançáveis acima do teclado
    const ultimo = page.getByRole("dialog").getByRole("button").last();
    await ultimo.scrollIntoViewIfNeeded();
    const fim = (await ultimo.boundingBox())!;
    expect(fim.y + fim.height).toBeLessThanOrEqual(visivel);
    // teclado fechado: a janela volta para o rodapé
    await page.evaluate(() => { delete (window.visualViewport as unknown as Record<string, unknown>).height; window.visualViewport!.dispatchEvent(new Event("resize")); });
    const janela = (await page.getByRole("dialog").boundingBox())!;
    expect(Math.abs(janela.y + janela.height - (await page.evaluate(() => window.innerHeight)))).toBeLessThanOrEqual(1);
    await page.getByRole("dialog").getByRole("button", { name: "Fechar" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  }
});

test("campos vazios mostram o exemplo com \"Ex.:\", e preço enorme cabe na tela", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("#kwhPrice")).toHaveAttribute("placeholder", "Ex.: 1,10");
  await fillBasic(page);
  await page.fill("#printGrams", "999999");
  await page.fill("#pricePerKg", "99999");
  const preco = page.locator("#precoFinal");
  await expect(preco).toHaveClass(/preco-enorme/);
  expect(await preco.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

// ---------------------------------------------------------
// CONTA OPCIONAL (tela de verdade + worker de verdade, com banco na memória)
// ---------------------------------------------------------
const CONTA = /calculadora\.auto-insta\.workers\.dev|\/__conta\//;
async function ligarServidor(alvo: Page | BrowserContext, s: ReturnType<typeof servidorConta>) {
  // o WebKit do Playwright não deixa simular o preflight (CORS): nele a chamada vai pelo próprio endereço do site
  if (test.info().project.name.includes("Safari") || test.info().project.name.includes("iPhone")) await alvo.addInitScript(() => {
    const original = window.fetch;
    window.fetch = (u, o) => original(typeof u === "string" ? u.replace("https://calculadora.auto-insta.workers.dev/", "/__conta/") : u, o);
  });
  // a verificação da Cloudflare não roda no navegador de teste: aqui ela aprova na hora
  await alvo.route(/challenges\.cloudflare\.com/, (r) => r.fulfill({ contentType: "text/javascript", body: "window.turnstile={render:(e,o)=>{window.__humano=o.callback;setTimeout(()=>o.callback(window.__robo?'falso':'gente'),50);return 'x'},reset:()=>setTimeout(()=>window.__humano('gente'),50),remove(){}}" }));
  await alvo.route(CONTA, async (rota) => {
    const q = rota.request();
    const r = await s.fetch(new Request(q.url().replace("/__conta/", "/"), { method: q.method(), headers: await q.allHeaders().then((h) => Object.fromEntries(Object.entries(h).filter(([k]) => !k.startsWith(":")))), body: q.postData() ?? undefined }));
    await rota.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: await r.text() });
  });
}
async function entrarNaConta(page: Page, s: ReturnType<typeof servidorConta>, email: string) {
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.locator("#contaEmail").fill(email);
  await page.getByRole("button", { name: "Receber código" }).click();
  await expect(page.locator("#contaCodigo")).toBeVisible();
  await page.locator("#contaCodigo").fill(s.enviados.at(-1)!);
  await expect(page.getByText("Tudo salvo na sua conta")).toBeVisible();
}
const naNuvem = (s: ReturnType<typeof servidorConta>) => JSON.parse(String((s.db.prepare("select dados from usuarios").get() as any)?.dados ?? "null"));

test.describe("conta", () => {
// o service worker esconderia da simulação as chamadas ao servidor
test.use({ serviceWorkers: "block" });

test("23. conta: entra pelo código, salva custos, tema e orçamento, e abre tudo em outro aparelho", async ({ page, browser }) => {
  const s = servidorConta();
  await ligarServidor(page, s);
  await page.goto("./");
  // antes de entrar: um orçamento e o custo do cartão já no aparelho
  await page.getByRole("tab", { name: "Profissional" }).click();
  await fillBasic(page);
  await page.locator("#proCardToggle").click();
  await page.locator("#proCard").fill("5");
  await page.locator("#proPackagingToggle").click();
  await page.locator("#proPackaging").fill("3,50");
  await page.getByRole("button", { name: "Salvar", exact: false }).first().click();

  // e-mail errado, vazio e código errado
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByRole("button", { name: "Receber código" }).click();
  await expect(page.getByRole("alert")).toContainText("Confira o e-mail");
  await page.locator("#contaEmail").fill("ana@");
  await page.getByRole("button", { name: "Receber código" }).click();
  await expect(page.getByRole("alert")).toContainText("Confira o e-mail");
  await page.locator("#contaEmail").fill("ana@teste.com");
  await page.getByRole("button", { name: "Receber código" }).click();
  await page.locator("#contaCodigo").fill("000000");
  await expect(page.getByRole("alert")).toContainText("Restam 4 tentativas");
  // saiu para ver o e-mail e a página recarregou: volta direto no código
  await page.reload();
  await expect(page.locator("#contaCodigo")).toBeVisible();
  await page.locator("#contaCodigo").fill(s.enviados[0]);
  await expect(page.getByText("Tudo salvo na sua conta")).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("Taxa do cartão");
  await expect(page.getByRole("dialog")).toContainText("R$ 3,50");
  await expect.poll(() => naNuvem(s)?.orcamentos.length).toBe(1);

  // outro aparelho, vazio
  const outro = await browser.newContext({ locale: "pt-BR", reducedMotion: "reduce", serviceWorkers: "block", baseURL: test.info().project.use.baseURL });
  await outro.addInitScript(() => { localStorage.setItem("nossoprojeto3d-medicao", "denied"); localStorage.setItem("np3d_settings_seen", "1"); });
  await outro.route(/googletagmanager|cloudflareinsights|google-analytics/, (r) => r.abort());
  await ligarServidor(outro, s);
  s.db.exec("delete from limites; update codigos set envios = '[]'"); // sem esperar 1 minuto pelo segundo código
  const p2 = await outro.newPage();
  await p2.goto("./");
  await entrarNaConta(p2, s, "ana@teste.com");
  await p2.getByRole("button", { name: "Voltar a calcular" }).click();
  await p2.getByRole("tab", { name: "Profissional" }).click();
  await p2.locator("#proCardToggle").click();
  await expect(p2.locator("#proCard")).toHaveValue("5");
  await p2.getByRole("button", { name: "Meus orçamentos" }).click();
  await expect(p2.getByRole("dialog").getByRole("listitem")).toHaveCount(1);
  await expect(p2.getByRole("dialog")).toContainText("Salvos na sua conta.");
  // apaga aqui: some também no primeiro
  await p2.getByRole("button", { name: "Limpar tudo" }).click();
  await expect.poll(() => naNuvem(s)?.orcamentos.length, { timeout: 10_000 }).toBe(0);
  await page.reload();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("np3d_history") || "[]").length)).toBe(0);
  await outro.close();
});

test("24. conta: sair limpa o aparelho, outra pessoa não vê nada, e apagar tira tudo da nuvem", async ({ page }) => {
  const s = servidorConta();
  await ligarServidor(page, s);
  await page.goto("./");
  await page.evaluate(() => localStorage.setItem("np3d_custos", JSON.stringify({ card: "7" })));
  await entrarNaConta(page, s, "ana@teste.com");
  await expect.poll(() => naNuvem(s)?.ajustes["custo.card"]).toBe("7");
  await page.getByRole("button", { name: "Sair da conta" }).click();
  await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("np3d_custos"))).toBeNull();

  await entrarNaConta(page, s, "bia@teste.com");
  await expect(page.getByRole("dialog")).not.toContainText("Taxa do cartão");
  await page.getByRole("button", { name: "Apagar minha conta" }).click();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await page.getByRole("button", { name: "Apagar minha conta" }).click();
  await page.getByRole("button", { name: "Apagar conta", exact: true }).click();
  await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeVisible();
  expect(s.db.prepare("select email from usuarios").all().map((x: any) => x.email)).toEqual(["ana@teste.com"]);
});

test("25. conta sem internet: o cálculo segue, avisa que falta enviar e envia quando volta", async ({ page }) => {
  const s = servidorConta();
  await ligarServidor(page, s);
  await page.goto("./");
  await entrarNaConta(page, s, "ana@teste.com");
  await page.getByRole("button", { name: "Voltar a calcular" }).click();
  await page.route(CONTA, (r) => r.abort());
  await page.getByRole("tab", { name: "Profissional" }).click();
  await page.locator("#proTaxesToggle").click();
  await page.locator("#proTaxes").fill("6");
  await page.waitForTimeout(3600);
  await page.locator("#contaBtn").click();
  await expect(page.getByText("Falta enviar.")).toBeVisible();
  await page.getByRole("button", { name: "Sair da conta" }).click(); // sem enviar, não sai: perderia dado
  await expect(page.getByRole("alert")).toContainText("Sem conexão");
  await page.unroute(CONTA);
  await ligarServidor(page, s);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("Tudo salvo na sua conta")).toBeVisible();
  expect(naNuvem(s).ajustes["custo.taxes"]).toBe("6");
});

test("26. conta: verificação recusada avisa, não manda código e deixa tentar de novo", async ({ page }) => {
  const s = servidorConta();
  await ligarServidor(page, s);
  await page.addInitScript(() => { (window as any).__robo = true; });
  await page.goto("./");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.locator("#contaEmail").fill("ana@teste.com");
  await page.getByRole("button", { name: "Receber código" }).click();
  await expect(page.getByRole("alert")).toContainText("confirmar que é uma pessoa");
  expect(s.enviados).toHaveLength(0);
  await page.getByRole("button", { name: "Receber código" }).click();
  await expect(page.locator("#contaCodigo")).toBeVisible();
});
});
