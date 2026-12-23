// Gera a imagem que aparece ao compartilhar o link (WhatsApp, Instagram etc.):
// 1200x630, no visual da calculadora (etiqueta de preço).
// Uso: node scripts/gerar-imagem-compartilhamento.mjs
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const raiz = new URL("../", import.meta.url).pathname;
const b64 = (p) => readFileSync(raiz + p).toString("base64");
const html = `<style>
@font-face{font-family:G;src:url(data:font/woff2;base64,${b64("node_modules/@fontsource-variable/gabarito/files/gabarito-latin-wght-normal.woff2")});font-weight:400 900}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#e9e6f5;color:#21134d;font-family:G;display:grid;grid-template-columns:1fr 440px;gap:56px;align-items:center;padding:0 72px}
.marca{display:flex;align-items:center;gap:14px;font-size:28px;font-weight:700}
.marca img{height:58px;filter:brightness(.55) saturate(1.8)}
h1{font-size:80px;line-height:1;letter-spacing:-.025em;margin:34px 0 26px}
p{font-size:29px;color:#4c4175}
.s{filter:drop-shadow(0 14px 30px rgb(60 40 130/.25))}
.e{background:#fff;clip-path:polygon(74px 0,calc(100% - 74px) 0,100% 74px,100% 100%,0 100%,0 74px);height:420px;padding-top:104px;text-align:center;position:relative}
.e:before{content:"";position:absolute;top:32px;left:50%;margin-left:-19px;width:38px;height:38px;border-radius:50%;background:#e9e6f5}
.n{font-size:28px;font-weight:600}.v{font-size:112px;font-weight:800;letter-spacing:-.035em;color:#5a2be0;line-height:1.15;white-space:nowrap}
.b{display:flex;gap:5px;height:24px;margin:26px 40px 0}.b i{border-radius:3px}
</style><div><div class="marca"><img src="data:image/png;base64,${b64("public/assets/logo.png")}">Nosso Projeto 3D</div>
<h1>Bote o preço certo na sua peça</h1><p>Calculadora de impressão 3D. Grátis, sem cadastro.</p></div>
<div class="s"><div class="e"><div class="n">Luminária lua</div><div class="v">R$ 70,99</div>
<div class="b"><i style="flex:28;background:#5a2be0"></i><i style="flex:2;background:#f0b400"></i><i style="flex:7;background:#8f86b8"></i><i style="flex:11;background:#e0457b"></i><i style="flex:5;background:#2a9fd6"></i><i style="flex:47;background:#21134d"></i></div></div></div>`;

const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: 1200, height: 630 } });
await pagina.setContent(html);
await pagina.evaluate(() => document.fonts.ready);
await pagina.screenshot({ path: raiz + "public/assets/compartilhar.jpg", type: "jpeg", quality: 88 });
await navegador.close();
