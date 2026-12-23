# Calculadora 3D (pasta e repositório `calculadora`)

Calculadora de preço para impressão 3D, publicada no GitHub Pages: https://nossoprojeto3d.com.br/calculadora/ (repositório `calculadora`; o antigo `/calc-3d/` redireciona pelo site principal)
Todo push na `main` vai direto pro ar: o GitHub Actions (`.github/workflows/publicar.yml`) roda os testes do cálculo, gera o build e publica. Instalável como PWA.

Stack (V4): Vite + React + TypeScript + Tailwind v4, Motion (animações), Vaul (gavetas), Radix (diálogo e interruptor), Phosphor (ícones), jsPDF (npm). Libs e frameworks gratuitos podem entrar.

O README.md explica a fórmula de preço e onde ficam os dados. Leia-o antes de mexer no cálculo.

## Comandos

- `npm run dev`: servidor local com recarga ao vivo (também abre no celular pela rede).
- `npm run build` e `npm run preview`: build de produção, com a CSP ligada, em http://localhost:4173/calculadora/.
- `npm test`: testes do cálculo (`tests/unit`).
- `npm run test:e2e`: roteiro de teste no iPhone (Safari/WebKit), Android (Chrome) e desktop. Precisa do `preview` rodando.
- `npm run paridade`: compara o motor com a V3 original em 2.000 cenários. Precisa da V3 servida em http://localhost:8765 (ver README).

## Arquivos

- `src/lib/data.ts`: dados (`PRINTERS`, `MATERIALS`, `PRO_COSTS`, `SHOPEE_TIERS`, `MELI_DEFAULT_SETTINGS`).
- `src/lib/calc.ts`: motor de cálculo, sem tela (fórmulas, validação, texto do WhatsApp).
- `src/lib/cliente.ts`: orçamento para o cliente (texto do WhatsApp sem custos/lucro, com os dados da loja).
- `src/lib/form.ts`: comportamentos automáticos do formulário (preço/kg do material, desgaste). A faixa da Shopee/ML vem do preço (`pickTier` em `calc.ts`).
- `src/lib/useCalculator.ts`: liga o formulário, as configurações, o resultado e "Meus orçamentos".
- `src/lib/storage.ts`: localStorage (mesmas chaves da V3) e eventos de medição.
- `src/lib/pdf.ts`: PDFs do orçamento. O completo segue o estilo da V3; o do cliente tem layout próprio (logo da loja, foto da peça em destaque, detalhes em grade, preço em cartão branco com borda violeta).
- `src/lib/miniCalc.ts` e `src/components/MiniCalcs.tsx`: calculadoras de apoio do computador (simples e de horas). Botões no cabeçalho só a partir de 1024px, começam desligadas, cartões flutuantes arrastáveis que não bloqueiam a página e sobem acima do aviso de cookies. No celular não existem.
- `src/lib/i18n.ts` e `src/i18n/`: idiomas (ver Regras). `src/components/SeletorIdioma.tsx`: seletores de idioma (globo) e moeda (símbolo) do cabeçalho, só no computador (≥1024px); no celular os dois ficam nas Configurações.
- `src/components/SettingsSheet.tsx`: engrenagem em lista (estilo Ajustes do iPhone): cartão da loja, "Preços padrão" e "Aplicativo"; cada linha mostra o valor e abre uma subtela. Sem botão Salvar: escolhas valem na hora e campos digitados ao voltar ou fechar (não grave a cada tecla: os padrões preenchem campos vazios do formulário). O lembrete "Configurar" do orçamento abre direto na subtela da loja.
- `src/App.tsx` e `src/components/`: telas. `src/styles.css`: identidade visual (tokens de cor, tipografia, componentes).
- `index.html`: casca da página. A Content Security Policy está em `vite.config.ts` e entra só no build.
- `public/`: arquivos copiados sem mudança (`assets/`, `medicao.js`, `tema.js`, `sw-limpeza.js`).
- `public/medicao.js`: Google Analytics 4 com aviso de cookies. É o mesmo arquivo em todos os projetos; se mudar aqui, avisar que precisa copiar pros outros.

## Regras

- Nada vai para servidor: orçamentos, configurações, tema e modo ficam no `localStorage`, com as mesmas chaves da V3. Cada abertura começa com um cálculo novo.
- Imposto e taxas de marketplace incidem sobre o **preço final**: `preço = (custos + lucro + taxa fixa) ÷ (1 − comissão − imposto)`. Não mude a fórmula sem o usuário pedir.
- Ao mexer em `src/lib/calc.ts` ou `src/lib/form.ts`, rode `npm test` e `npm run paridade`: os resultados precisam continuar iguais aos da V3.
- As taxas da Shopee e do Mercado Livre mudam com o tempo. Antes de alterar, confirme as regras atuais no site oficial e cite a fonte.
- O jsPDF vem do npm e só carrega no primeiro clique em "PDF" (import dinâmico).
- Se adicionar um script ou domínio externo, atualize a CSP em `vite.config.ts`.
- O orçamento para o cliente nunca pode mostrar custos, lucro, taxas ou valor-hora (o teste e2e 10 confere).
- % de lucro (15/12/2026, pedido do Junior): no orçamento completo (Copiar/WhatsApp e PDF) o lucro sai como "R$ X (Y% sobre o custo)" e na tela o cartão Lucro mostra o % embaixo do valor. É sobre o **custo total** (`lucroPct`/`lucroComPct` em `calc.ts`), diferente do "lucro = N% do preço" da composição. Só nessa linha o texto difere da V3 (o teste de paridade aceita essa troca). O do cliente não muda.
- Moeda (botão do símbolo no cabeçalho no computador; Configurações → Moeda no celular): Real (padrão), Dólar ou Euro, em `StoreSettings.currency`. Só troca o símbolo e a formatação (`brl()` e `simboloMoeda()` em `calc.ts`, ligados por `usarMoeda()` no `useCalculator`); não converte valores. As médias de preço do filamento e das impressoras (desgaste) são em real, então só entram quando a moeda é Real. Shopee e Mercado Livre continuam em real. Nunca escreva "R$" fixo na tela: use `simboloMoeda()`.
- Idiomas: Português (Brasil, padrão), Português (Portugal), Español e English (globo do cabeçalho no computador, Configurações no celular); a escolha fica em `np3d_lang` (pt-BR não grava nada). Todo texto visível passa por `t("texto em pt-BR")`, com a chave literal em aspas duplas; as traduções ficam em `src/i18n/*.ts` como `[pt-PT, es, en]`, com `{marcadores}` para valores. O teste `tests/unit/i18n.test.ts` falha se algum `t("...")` ou texto de `data.ts` exibido ficar sem tradução. O idioma só troca textos e o formato das datas (`localeDatas()`): moeda continua a das Configurações (real por padrão) e números no formato brasileiro. O texto em pt-BR é a chave: mudar um texto em pt-BR exige atualizar a linha dele no dicionário.
- Texto digitado sempre entra como texto no React (nunca `dangerouslySetInnerHTML`). Mantenha isso.
- Os campos precisam ter fonte de pelo menos 16px, para o iPhone não dar zoom automático.
- Emojis na mensagem do WhatsApp já quebraram. Teste a codificação do texto ao mexer nela (o teste e2e "WhatsApp" confere).
- Identidade V4 "Grafite e Violeta": neutros grafite + um único acento violeta (`--accent`: #A48BFF no escuro, #7B5CFA no claro). Nada de verde na interface, nem no "ok". Geist no texto e nos números, Geist Mono só em detalhes técnicos. Laranja é a cor do Fatiô (antes Ajuste 3MF) e dourado a do site/catálogo: não use aqui.
- O logo, o favicon e os ícones do app foram recoloridos em violeta (`node scripts/recolorir-logo.mjs`, a partir dos originais em `scripts/logo-dourado/`). As cores do aviso de cookies são trocadas em `src/styles.css`, sem mexer no `medicao.js` compartilhado.

## Imagens

- Ficam em `public/assets/`: `logo.png`, `favicon.png` e os ícones do app `icon-192.png` e `icon-512.png` (PNG, quadrados).
- `compartilhar.jpg` (1200×630) é a prévia do link no WhatsApp e redes. Gerada por `node scripts/gerar-imagem-compartilhamento.mjs`; refaça se o logo ou a identidade mudarem.
- O service worker é gerado no build (vite-plugin-pwa) e reconhece arquivos novos sozinho; não há `CACHE_NAME` pra trocar à mão.

## Versões salvas

As tags `estavel-2026-09-23` (V1, violeta/ciano), `backup-tons-dourados` (V2, preto e dourado) e `backup-pre-redesign-20261007` (V3, HTML/CSS/JS puros, antes da V4) são versões históricas. Não apague sem perguntar.

## Roteiro de teste

Usado pelo `/conferir-site`, no celular e no desktop (automatizado em `tests/e2e/roteiro.spec.ts`):

1. A página abre sem erros no console e sem violações de CSP.
2. Modo Básico: escolher impressora e filamento, preencher gramas e horas. O preço aparece e confere com a fórmula do README (refaça a conta).
3. Modo Profissional: ligar desgaste, mão de obra e embalagem. O preço sobe de acordo.
4. Shopee e Mercado Livre: o preço final cobre a comissão (preço × (1 − comissão − imposto) ≈ custos + lucro + taxa fixa).
5. Arredondamento para ",99" funciona.
6. "Meus orçamentos": salvar um, apagar com o lixinho e usar "Limpar tudo". Orçamentos salvos pela V3 continuam abrindo.
7. WhatsApp: confira o `href` e os emojis no texto com `evaluate_script`, sem clicar.
8. PDF: clicar gera o arquivo.
9. Em 375px, nenhum campo dá zoom e não há rolagem horizontal.
10. "Compartilhar orçamento": "Mim (completo)" é o padrão e é igual à V3; "Cliente" não mostra custos, lucro nem taxas e leva nome do cliente, prazo, validade, observações, os dados/logo da loja e a foto da peça (só no PDF; a foto fica só na memória da página, não no `localStorage`).
12. Profissional: ligar um custo e deixar vazio mantém o preço (sem esse custo), mostra "Falta preencher" e bloqueia WhatsApp/Copiar/PDF/Salvar; "Calcular" marca o campo em vermelho.
13. Calculadoras de apoio (computador): os dois botões do cabeçalho começam desligados; cada um liga a sua; conta simples e soma de horas funcionam; o formulário segue usável com elas abertas. No celular os botões não aparecem.
14. Preço de venda próprio: "Editar preço" troca o preço pelo digitado (lucro, Shopee/ML e imposto refeitos sobre ele), vai no WhatsApp/PDF do completo e do cliente, avisa "Abaixo do custo" quando dá prejuízo e "Usar sugerido" volta à fórmula.
15. Foto da peça no computador: além de escolher o arquivo, aceita colar (Ctrl+V / ⌘V, ex.: print) e arrastar a imagem pro campo. No celular, só escolher.
11. No computador, a coluna da direita (modo + orçamento) fica fixa e cabe na tela; ela compacta em até 3 níveis (`data-density`) conforme o conteúdo cresce.
