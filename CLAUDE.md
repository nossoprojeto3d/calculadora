# Calculadora 3D (pasta e repositório `calculadora`)

Calculadora de preço para impressão 3D, publicada no GitHub Pages: https://nossoprojeto3d.com.br/calculadora/ (repositório `calculadora`; o antigo `/calc-3d/` redireciona pelo site principal)
Todo push na `main` vai direto pro ar: o GitHub Actions (`.github/workflows/publicar.yml`) roda os testes do cálculo, gera o build e publica. Instalável como PWA.

Stack: Vite + React + TypeScript + Tailwind v4, Motion (animações), Vaul (gavetas), Radix (diálogo e interruptor), Phosphor (ícones), jsPDF (npm). Libs e frameworks gratuitos podem entrar.

O README.md explica a fórmula de preço e onde ficam os dados. Leia-o antes de mexer no cálculo.

## Princípios (decisões do Junior)

- Simplicidade vem primeiro: é o que os usuários elogiam. Função nova que pesa na tela não entra, mesmo pronta.
- O cálculo é o ponto crítico. Na dúvida, erre para mais, para quem usa não vender no prejuízo.
- O site é gratuito e tem público ativo: não quebre orçamentos nem configurações já salvos.
- Mudança de layout: 3 opções em imagem (celular e computador), com recomendação, antes de implementar.

## Versão atual: V5 "Etiqueta" (23/12/2026)

O que mudou da V4 para cá (detalhes em Regras):

- Visual novo: preço em etiqueta, primeiro na tela do celular; tema claro como padrão.
- Shopee e Mercado Livre com as taxas atuais, faixa escolhida pelo preço e envio do Mercado Livre pelo peso.
- Energia pelo consumo médio com folga, aquecimento, materiais quentes e kWh com impostos, com aviso quando o kWh parece baixo.
- Lista só com impressoras de consumo confirmado.
- Lucro em "Porcentagem" ou "Valor fixo", com atalhos e "Outra".
- Tempo e peso preenchidos pelo arquivo fatiado, num link discreto.
- Balão que apresenta as Configurações e máscara no WhatsApp da loja.
- "1.500" digitado vale mil e quinhentos; o lucro já inclui o arredondamento.

## Comandos

- `npm run dev`: servidor local com recarga ao vivo (também abre no celular pela rede).
- `npm run build` e `npm run preview`: build de produção, com a CSP ligada, em http://localhost:4173/calculadora/.
- `npm test`: testes do cálculo (`tests/unit`).
- `npm run test:e2e`: roteiro de teste no iPhone (Safari/WebKit), Android (Chrome) e desktop. Precisa do `preview` rodando.
- `npm run paridade`: compara o motor com a V3 original em 2.000 cenários. Precisa da V3 servida em http://localhost:8765 (ver README).

## Arquivos

- `src/lib/data.ts`: dados (`PRINTERS`, `MATERIALS`, `PRO_COSTS`, `SHOPEE_TIERS`, `MELI_COMMISSION`, `MELI_SHIPPING`, `ENERGY`, `KWH_REFERENCE`, `RETIRED_PRINTERS`).
- `src/lib/calc.ts`: motor de cálculo, sem tela (fórmulas, validação, texto do WhatsApp).
- `src/lib/cliente.ts`: orçamento para o cliente (texto do WhatsApp sem custos/lucro, com os dados da loja) e a máscara do WhatsApp.
- `src/lib/fatiador.ts` e `src/components/ArquivoFatiado.tsx`: tempo e peso do `.3mf` fatiado (Bambu Studio, OrcaSlicer) ou `.gcode` (também PrusaSlicer; do Cura só o tempo).
- `src/components/Overlays.tsx`: avisos por cima da tela, como o balão das Configurações (`DicaConfig`).
- `src/components/Convites.tsx`: convites da Voolt3D (link de afiliado), da Malha (`?o=calculadora`) e do grupo Nossos Achadinhos (opção A, 28/12/2026). No celular, os três empilhados no fim do formulário; no computador, embaixo do orçamento, a Voolt inteira em cima e os outros dois menores (o carrossel foi testado e descartado: a pessoa podia não ver a troca). Em tela baixa, quando a coluna compacta até o nível 3, os três vão para o fim do formulário (`.convites-reserva`).
- `src/components/Acoes.tsx`: WhatsApp, copiar, PDF e salvar, usados pela etiqueta (computador) e pela barra fixa (celular).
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
- **Eventos (28/12/2026)**: `track()` em `src/lib/storage.ts` (põe `pagina: calculadora` sozinho). Uso: `calculo_feito`, `calculo_incompleto` (`opcao` = campo que faltou), `exemplo_usado`, `arquivo_fatiado`, `foto_adicionada`, `modo_alterado`, `custo_ligado` (`opcao` = custo), `preco_editado`. Orçamento: `clique_whatsapp` (`local: orcamento`, `modo`, `versao`), `orcamento_copiado`, `pdf_exportado`, `orcamento_salvo`, `orcamento_novo`, `orcamentos_abertos`, `orcamento_reaberto`. Tela: `configuracoes_abertas` (`local`), `configuracoes_salvas`, `tema_alterado`, `moeda_alterada`, `idioma`, `mini_calculadora` (`opcao`), `instalar_app` (`local`), `app_instalado`. Botão novo ganha evento; link novo ganha `data-link`. Nunca mande preço, valor, nome de peça, cliente ou arquivo, só rótulos curtos.

## Regras

- Conta opcional (29/12/2026, escolha do Junior: botão "Entrar" no topo, só e-mail + código): `worker/` (servidor e D1 `calculadora`), `src/lib/conta.ts` (junta aparelho, nuvem e a última cópia igual) e `src/components/ContaSheet.tsx`. O e-mail sai pela entrada interna `Correio` do Worker `malha` (repositório nossoprojeto3d.github.io): nenhuma chave fica aqui. Só pede código quem passa pelo Turnstile (`src/components/Verificacao.tsx`, conferido pela entrada `Correio`). Teto de 100 códigos por dia para e-mails novos, porque a cota de e-mails é a mesma das vendas do Malha; quem já tem conta não entra nesse teto. Ao publicar o servidor: `cd worker && npx wrangler deploy`.
- Custos de costume (`np3d_custos`, com ou sem conta): o último valor digitado em embalagem, falha, cartão, comissão, custos fixos e impostos volta quando o custo é ligado. Nenhum custo liga sozinho.
- Sem entrar na conta, nada vai para servidor: orçamentos, configurações, tema e modo ficam no `localStorage`, com as mesmas chaves da V3. Cada abertura começa com um cálculo novo.
- Custos do produto × custos da empresa (29/12/2026, pedido do Junior): `COMPANY_COST_IDS` (Shopee, ML, frete, cartão, comissão de venda, custos fixos, impostos) separa os dois grupos no formulário, na composição do preço e no PDF completo; a mensagem do WhatsApp segue a ordem da V3. Cada custo e cada grupo tem um "i" discreto: o balão (`.dica`, texto em `hint` de `PRO_COSTS`) só aparece ao passar o mouse ou no clique/toque, por cima do conteúdo. O Junior não quer explicação solta na tela: embaixo do campo fica só o que depende dos números.
- Margem de falha (29/12/2026, aprovado pelo Junior): incide sobre filamento + energia + desgaste (se ligado), como na skill `preco-peca`. A V3 não contava o desgaste; a comparação com ela desliga `FAILURE.countsWear`.
- Cartão, comissão de venda, custos fixos, imposto e taxas de marketplace incidem sobre o **preço final**: `preço = (custos + lucro + taxa fixa) ÷ (1 − comissão − cartão − comissão de venda − custos fixos − imposto)`. Se as % somam 99% ou mais, os campos ficam pendentes e um aviso pede para diminuir (`pctDemais`). Orçamento salvo sem cartão, comissão ou custos fixos abre com eles desligados. Não mude a fórmula sem o usuário pedir.
- Ao mexer em `src/lib/calc.ts` ou `src/lib/form.ts`, rode `npm test` e `npm run paridade`: os resultados precisam continuar iguais aos da V3, fora as diferenças já aprovadas (taxas de marketplace, energia, arredondamento e desgaste na margem de falha).
- Energia perto do real, errando para mais (23/12/2026, decisão do Junior): `power` é o **consumo médio em PLA + 50%**, arredondado para cima de 5 em 5 W, e o kWh é **com impostos**. As médias ficam no teste "energia usa o consumo médio" (`tests/unit/calc.test.ts`). O pico foi testado e descartado: só dura enquanto a mesa esquenta. Bambu (wiki, por fontes secundárias) e Prusa são do fabricante; K1C, K1 Max, K2 Plus, Centauri, Kobra 3 e S1, Adventurer 5M e Snapmaker U1 (151 W, 3dpz.net; a fabricante informa ~127 W), Centauri Carbon 2 (123 W) e AD5X (114,6 W), do china-gadgets.de, Kobra X (125 W, 3dheaven.de) e SPARKX i7 (110 a 130 W, drucktipps3d.de), de medições publicadas. Varredura das populares em 24/12/2026: K2 Pro, Hi Combo, Ender-3 V3 KE e H3C têm medição, mas o Junior preferiu não incluir; P3C sem preço no Brasil; Ender-3 V3 SE, K1 e K1 SE sem medição. Só entra na lista impressora com média do fabricante ou medição publicada do próprio modelo. Ender-3 V3 SE e KE, Neptune 4 e 4 Pro, Adventurer 5M Pro, SV06 e Q1 Pro saíram por isso: estão em `RETIRED_PRINTERS` e, onde já estavam salvas, abrem como "Outra impressora" preenchida (não apague de lá). Materiais quentes (`hot` em `MATERIALS`: ABS, ASA, PC e nylon) usam 1,5 × a potência (`ENERGY.hotFactor`): cobre PC na X2D (550 W) e na H2D (395 W). Cada mesa soma 0,1 kWh de aquecimento (`ENERGY.heatUpKwh`, estimativa: 5 min a 1300 W), dividido entre as peças. A potência digitada em "Outra impressora" não leva o 1,5. A referência de R$ 1,10 é a média residencial da ANEEL sem impostos (R$ 0,85, InfoTarifas de junho/2026) com ICMS médio de 17,3% e PIS/Cofins de 5,2% (≈ R$ 1,08), arredondada para cima.
- Lucro: "Porcentagem" ou "Valor fixo" (opção escolhida pelo Junior em 23/12/2026) mostra só o campo que vale; trocar limpa o outro. A % tem cinco atalhos e o sexto quadradinho ("Outra") é o próprio campo de digitar. Nunca voltar a travar um campo por causa do outro.
- Arredondamento (29/12/2026, escolha do Junior): o real fica e os centavos viram ",90", para cima ou para baixo (desce no máximo 9 centavos). Antes subia até ",99", como na V3. Linha sem cartão no fim de "Seu lucro", sempre com o exemplo embaixo (o Junior quer discreto, mas que explique). O lucro mostrado (tela, WhatsApp e PDF) é o real: o que sobra do preço já arredondado, com as taxas refeitas sobre ele (29/12/2026, pedido do Junior); por isso não há mais linha "Arredondamento".
- kWh abaixo de R$ 0,90 (`KWH_LOW`) mostra um aviso no próprio campo, só em real (opção escolhida pelo Junior). "Usar R$ 1,10" corrige também o valor das Configurações; "O meu está certo" grava `np3d_kwh_confirmed` e o aviso não volta.
- Ao mudar a potência de uma impressora, ponha o valor antigo em `tests/potencias-v3.ts`: a comparação com a V3 roda com ele.
- As taxas da Shopee e do Mercado Livre mudam com o tempo. Antes de alterar, confirme as regras atuais no site oficial e cite a fonte. As páginas do Mercado Livre abrem pelo Claude no Chrome (ajuda/40538 para o envio, landing/custos-de-venda/tarifas-de-venda para a comissão por categoria); conferidas em 29/12/2026. Os valores atuais vieram de três cópias iguais (Hunter, Milewa e Terazi) e ainda não foram conferidos com o print.
- Mercado Livre: comissão pela categoria (`MELI_CLASSICO_OPTIONS`, 10% a 14% no Clássico, +5 no Premium; sem escolha vale a maior, para o lucro nunca faltar) + envio pela tabela, conforme o preço e o peso. O peso é o da peça + 100 g de embalagem, ou o escolhido em "Mudar peso". Abaixo de R$ 19 o envio é no máximo metade do preço. Shopee: `SHOPEE_TIERS`, com a fonte oficial no comentário; abaixo de R$ 9 a taxa fixa é metade do preço.
- O jsPDF vem do npm e só carrega no primeiro clique em "PDF" (import dinâmico).
- Se adicionar um script ou domínio externo, atualize a CSP em `vite.config.ts`.
- O orçamento para o cliente nunca pode mostrar custos, lucro, taxas ou valor-hora (o teste e2e 10 confere).
- % de lucro (29/12/2026, aprovado pelo Junior): sempre sobre o **preço de venda** (`lucroPct`/`lucroComPct` em `calc.ts`). No orçamento completo sai "R$ X (Y% do preço de venda)" e a seção "Seu lucro" mostra "Nesse orçamento, Y% do preço de venda é lucro". A porcentagem digitada continua sendo sobre o custo. O texto só difere da V3 nessa linha; a paridade compara custos e lucro sem o arredondamento. O do cliente não muda.
- Moeda (botão do símbolo no cabeçalho no computador; Configurações → Moeda no celular): Real (padrão), Dólar ou Euro, em `StoreSettings.currency`. Só troca o símbolo e a formatação (`brl()` e `simboloMoeda()` em `calc.ts`, ligados por `usarMoeda()` no `useCalculator`); não converte valores. As médias de preço do filamento e das impressoras (desgaste) são em real, então só entram quando a moeda é Real. Shopee e Mercado Livre continuam em real. Nunca escreva "R$" fixo na tela: use `simboloMoeda()`.
- Idiomas: Português (Brasil, padrão), Português (Portugal), Español e English (globo do cabeçalho no computador, Configurações no celular); a escolha fica em `np3d_lang` (pt-BR não grava nada). Todo texto visível passa por `t("texto em pt-BR")`, com a chave literal em aspas duplas; as traduções ficam em `src/i18n/*.ts` como `[pt-PT, es, en]`, com `{marcadores}` para valores. O teste `tests/unit/i18n.test.ts` falha se algum `t("...")` ou texto de `data.ts` exibido ficar sem tradução. O idioma só troca textos e o formato das datas (`localeDatas()`): moeda continua a das Configurações (real por padrão) e números no formato brasileiro. O texto em pt-BR é a chave: mudar um texto em pt-BR exige atualizar a linha dele no dicionário.
- Texto digitado sempre entra como texto no React (nunca `dangerouslySetInnerHTML`). Mantenha isso.
- Número de exemplo em campo vazio sai com "Ex.:" (o `InputField` põe sozinho): sem isso, "1,10" parecia já preenchido (teste nos celulares simulados, 28/12/2026).
- Limite de dígitos ao digitar em `MAX_DIGITOS` (`form.ts`), só contra erro de digitação; no celular, escolher "Cliente" recolhe custos e lucro.
- Os campos precisam ter fonte de pelo menos 16px, para o iPhone não dar zoom automático.
- Emojis na mensagem do WhatsApp já quebraram. Teste a codificação do texto ao mexer nela (o teste e2e "WhatsApp" confere).
- Identidade V5 "Etiqueta" (23/12/2026, escolhida pelo Junior): o preço numa etiqueta de loja (`.etiqueta`: cantos cortados e furo), fundo lilás, tinta roxa escura e um único acento violeta (`--accent`: #5A2BE0 no claro, #A48BFF no escuro). Fonte Gabarito em tudo, raio de 10px, formulário direto no fundo, sem cartão em volta das seções. Nada de verde na interface, nem no "ok". Laranja é a cor do Fatiô (antes Ajuste 3MF) e dourado a do site/catálogo: não use como acento (na composição do preço cada parte tem a sua cor).
- No celular a etiqueta vem primeiro, com custos e lucro recolhidos, e a barra fixa leva as ações. A barra se guia pelo teclado (`visualViewport`), não pelo foco: no Android o "voltar" fecha o teclado e mantém o foco.
- Layout: antes de publicar, compare todas as seções e janelas entre si (bordas, títulos, espaços, cantos de 10px, legendas), no Básico e no Profissional. O que abre ou clica tem que parecer clicável. "Dados para o cliente" tem título igual ao das outras seções e abre pelo link "Adicionar nome, prazo e foto" (barra e cartão já foram recusados); os cartões de custo da mesma linha têm a mesma altura.
- Janelas no celular (`Sheet`) sobem acima do teclado (`useTeclado` em `ui.tsx`); as que têm busca usam `busca`, com altura fixa, para o campo não fugir ao filtrar.
- Tema padrão: claro (também em `public/tema.js`); "Sistema" só para quem escolher.
- WhatsApp da loja: `mascararWhatsApp` (`cliente.ts`) formata ao digitar e ao carregar o número salvo; só em pt-BR, e não mexe em número de outro país nem com texto junto.
- Dica da engrenagem (`DicaConfig`): só para quem nunca abriu as Configurações (`np3d_settings_seen`), depois do aviso de cookies. Tocar fora ou rolar a página esconde na visita; abrir ou fechar encerra de vez.
- Arquivo do fatiador: link discreto embaixo do tempo e do peso (escolha do Junior: não voltar com a caixa no topo). O .3mf salvo como projeto não traz tempo nem peso. Lido só no aparelho. O peso entra somado, com todas as cores e a purga que o fatiador já inclui. O input de arquivo não tem `accept` de propósito (o iPhone bloquearia .3mf e .gcode).
- Várias cores e purga saíram em 23/12/2026 (o Junior achou complexo): não recolocar sem ele pedir. `mergeColors` em `form.ts` só abre os orçamentos salvos naquele dia, com o mesmo custo.
- O logo, o favicon e os ícones do app foram recoloridos em violeta (`node scripts/recolorir-logo.mjs`, a partir dos originais em `scripts/logo-dourado/`). As cores do aviso de cookies são trocadas em `src/styles.css`, sem mexer no `medicao.js` compartilhado.

## Imagens

- Ficam em `public/assets/`: `logo.png`, `favicon.png` e os ícones do app `icon-192.png` e `icon-512.png` (PNG, quadrados).
- `compartilhar.jpg` (1200×630) é a prévia do link no WhatsApp e redes. Gerada por `node scripts/gerar-imagem-compartilhamento.mjs`; refaça se o logo ou a identidade mudarem.
- O service worker é gerado no build (vite-plugin-pwa) e reconhece arquivos novos sozinho; não há `CACHE_NAME` pra trocar à mão.

## Versões salvas

A V4 "Grafite e Violeta" está na tag `backup-oficial-20261223`; a última V4, com as taxas corrigidas, é o commit `c8934fb`. A V5 "Etiqueta" está na tag `backup-oficial-20261224`. O Junior manteve as duas: não apague a da V4 no próximo backup sem perguntar.

As tags `estavel-2026-09-23` (V1, violeta/ciano), `backup-tons-dourados` (V2, preto e dourado) e `backup-pre-redesign-20261007` (V3, HTML/CSS/JS puros, antes da V4) são versões históricas. Não apague sem perguntar.

## Roteiro de teste

Usado pelo `/conferir-site`, no celular e no desktop (automatizado em `tests/e2e/roteiro.spec.ts`):

1. A página abre sem erros no console e sem violações de CSP.
2. Modo Básico: escolher impressora e filamento, preencher gramas e horas. O preço aparece e confere com a fórmula do README (refaça a conta).
3. Modo Profissional: ligar desgaste, mão de obra e embalagem. O preço sobe de acordo.
4. Shopee e Mercado Livre: o preço final cobre a comissão (preço × (1 − comissão − cartão − comissão de venda − custos fixos − imposto) ≈ custos + lucro + taxa fixa).
5. Arredondamento para ",90" funciona.
6. "Meus orçamentos": salvar um, apagar com o lixinho e usar "Limpar tudo". Orçamentos salvos pela V3 continuam abrindo.
7. WhatsApp: confira o `href` e os emojis no texto com `evaluate_script`, sem clicar.
8. PDF: clicar gera o arquivo.
9. Em 375px, nenhum campo dá zoom e não há rolagem horizontal.
10. "Compartilhar orçamento": "Eu (completo)" é o padrão e é igual à V3; "Cliente" não mostra custos, lucro nem taxas e leva nome do cliente, prazo, validade, observações, os dados/logo da loja e a foto da peça (só no PDF; a foto fica só na memória da página, não no `localStorage`).
11. No computador, a coluna da direita (modo + orçamento) fica fixa e cabe na tela; ela compacta em até 3 níveis (`data-density`) conforme o conteúdo cresce.
12. Profissional: ligar um custo e deixar vazio mantém o preço (sem esse custo), mostra "Falta preencher" e bloqueia WhatsApp/Copiar/PDF/Salvar; "Calcular" marca o campo em vermelho.
13. Calculadoras de apoio (computador): os dois botões do cabeçalho começam desligados; cada um liga a sua; conta simples e soma de horas funcionam; o formulário segue usável com elas abertas. No celular os botões não aparecem.
14. Preço de venda próprio: "Editar preço" troca o preço pelo digitado (lucro, Shopee/ML e imposto refeitos sobre ele), vai no WhatsApp/PDF do completo e do cliente, avisa "Abaixo do custo" quando dá prejuízo e "Usar sugerido" volta à fórmula.
15. Foto da peça no computador: além de escolher o arquivo, aceita colar (Ctrl+V / ⌘V, ex.: print) e arrastar a imagem pro campo. No celular, só escolher.
16. Arquivo do fatiador (`tests/unit/fatiado.gcode.3mf`): preenche tempo e peso total; arquivo que não serve avisa e não mexe em nada.
17. Tema claro na primeira visita, mesmo com o aparelho no escuro; a escolha da pessoa fica salva.
18. Balão das Configurações: aparece para quem nunca as abriu, depois do aviso de cookies, e some de vez ao abrir ou fechar.
19. WhatsApp da loja: "62993152843" vira "(62) 99315-2843" ao digitar e no número já salvo.
20. Lucro: a seção "Seu lucro" mostra quanto do preço é lucro; a mensagem e o PDF do completo levam a mesma %.
21. Mercado Livre: mudar o peso muda o envio e o preço; mudar a comissão muda a taxa e o preço.
22. Cartão, custos fixos e impostos: os atalhos preenchem a %, os subtotais "Custo do produto" e "Custo da empresa" somam certo e o "i" de cada custo abre o balão no mouse e no toque, um por vez, sem ligar o custo; fecha tocando fora ou com Esc.
23. Conta: entra com e-mail e código (errado avisa; recarregar volta no código), e em outro aparelho aparecem tema, custos e orçamentos; apagar num lado some no outro.
24. Sair limpa o aparelho e mantém a conta; outra pessoa no mesmo aparelho não vê nada; apagar a conta tira tudo da nuvem.
25. Sem internet: o cálculo segue, a conta mostra "Falta enviar" e envia quando a internet volta.
26. Verificação "é uma pessoa?" recusada: avisa, não manda código e deixa tentar de novo.

## A fazer

Levantado em 28/12/2026. Ao concluir um item, apague a linha daqui.

- [ ] **Junior:** fazer um orçamento num celular de verdade, abrindo pelo link do Instagram, e ver se o teclado cobre algum campo. Os celulares simulados não pegam isso.
- [ ] **A partir de 25/01/2027:** ler no Google Analytics onde as pessoas param (`calculo_incompleto`, `orcamento_salvo`, `clique_whatsapp`, `custo_ligado`) antes de mexer no layout. Comparar só dados a partir de 29/12/2026.
- [ ] Fazer um backup oficial da versão de 28/12/2026 (o último é de 24/12). Não apagar o da V4 sem perguntar.
- [ ] Baixa prioridade: em telas de 320 px, com zoom de 200%, a página rola para o lado.
- [ ] **Junior:** entrar na conta pelo navegador de dentro do Instagram, num celular de verdade.
