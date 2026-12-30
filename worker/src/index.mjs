/* Conta opcional da calculadora (https://calculadora.auto-insta.workers.dev).
   Token no cabeçalho authorization: Bearer.
   POST /api/entrar {email, turnstile}   manda o código de 6 dígitos (pelo Worker da Malha)
   POST /api/confirmar {email, codigo}   → {token, email} (90 dias, renova com o uso)
   GET  /api/dados                       → {email, versao, dados}
   PUT  /api/dados {versao, dados}       grava se a versão ainda é a mesma; senão 409 com a versão atual
   POST /api/sair                        encerra só este aparelho
   POST /api/conta/excluir               apaga a conta e tudo dela (LGPD) */
const ORIGENS = ['https://nossoprojeto3d.com.br', 'http://localhost:4173', 'http://localhost:5173'];
const HORA = 3600e3, DIA = 86400e3, SESSAO = 90 * DIA;
// a cota grátis de e-mails é dividida com a Malha e o HY: no máximo 100 códigos por dia aqui para e-mails novos
const CODIGOS_DIA = 100, CODIGOS_POR_IP = 10, CONFIRMACOES_POR_IP = 30, PALPITES = 5, GRAVACOES_HORA = 200;
const TAMANHO_MAX = 1_500_000; // o D1 aceita até 2 MB por linha

const cors = (req) => {
  const o = req.headers.get('origin');
  return { 'access-control-allow-origin': ORIGENS.includes(o) ? o : ORIGENS[0], 'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, PUT, OPTIONS', 'access-control-max-age': '86400', 'cache-control': 'no-store', vary: 'origin' };
};
const json = (req, d, status = 200) => Response.json(d, { status, headers: cors(req) });
const erro = (req, codigo, status = 400, extra = {}) => json(req, { erro: codigo, ...extra }, status);
const um = (env, sql, ...p) => env.DB.prepare(sql).bind(...p).first();
const roda = (env, sql, ...p) => env.DB.prepare(sql).bind(...p).run();
const corpo = async (req) => { const b = await req.json().catch(() => null); return b && typeof b === 'object' ? b : {}; };

const emailValido = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(e);
const normalizaEmail = (e) => String(e || '').trim().toLowerCase();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sorteio = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const codigoNovo = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));

/** Soma 1 no balde e diz se passou do teto (numa instrução só: pedidos em paralelo não furam). */
async function estourou(env, chave, max, janela) {
  const t = Date.now();
  const r = await um(env, `insert into limites (chave, n, ate) values (?, 1, ?) on conflict(chave) do update set
    n = case when limites.ate < ? then 1 else limites.n + 1 end, ate = case when limites.ate < ? then excluded.ate else limites.ate end returning n`, chave, t + janela, t, t);
  return r.n > max;
}
// IP só como hash; IPv6 agrupado por /64, porque um aparelho troca de endereço dentro do bloco
async function chaveIp(req, nome) {
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  return nome + ':' + (await sha256('calculadora:' + (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip))).slice(0, 24);
}

async function entrar(req, env) {
  const b = await corpo(req), email = normalizaEmail(b.email);
  if (!emailValido(email)) return erro(req, 'email-invalido');
  const t = Date.now();
  const antes = await um(env, 'select envios from codigos where email = ?', email);
  const envios = (antes ? JSON.parse(antes.envios) : []).filter((x) => t - x < HORA);
  const ultimo = Math.max(0, ...envios);
  if (t - ultimo < 60e3) return erro(req, 'espere', 429, { segundos: Math.ceil((60e3 - (t - ultimo)) / 1000) });
  if (envios.length >= 5) return erro(req, 'espere', 429, { segundos: Math.ceil((HORA - (t - Math.min(...envios))) / 1000) });
  if (await estourou(env, await chaveIp(req, 'entrar'), CODIGOS_POR_IP, HORA)) return erro(req, 'muitos-pedidos', 429);
  // robô não gasta os códigos do dia; reenviar na mesma hora não pede de novo
  if (!envios.length && env.CODIGO_NA_TELA !== '1' && !(await env.CORREIO.humano(String(b.turnstile || '').slice(0, 2048), req.headers.get('cf-connecting-ip') || ''))) return erro(req, 'verificar', 403);
  if (await estourou(env, 'email:' + email, 1, 59e3)) return erro(req, 'espere', 429, { segundos: 60 });
  // o teto do dia vale só para e-mail novo: quem já tem conta sempre consegue entrar
  const temConta = await um(env, 'select 1 as ok from usuarios where email = ?', email);
  if (!temConta && await estourou(env, 'dia:' + new Date(t).toISOString().slice(0, 10), CODIGOS_DIA, DIA)) return erro(req, 'muitos-pedidos', 429);
  await env.DB.batch([ // faxina: limites e sessões vencidos, e códigos de mais de um dia
    env.DB.prepare('delete from limites where ate < ?').bind(t),
    env.DB.prepare('delete from sessoes where ate < ?').bind(t),
    env.DB.prepare('delete from codigos where ate < ?').bind(t - DIA),
  ]);
  const codigo = codigoNovo(), sal = sorteio(16);
  await roda(env, `insert into codigos (email, sal, hash, ate, tentativas, envios) values (?,?,?,?,0,?)
    on conflict(email) do update set sal = excluded.sal, hash = excluded.hash, ate = excluded.ate, tentativas = 0, envios = excluded.envios`,
    email, sal, await sha256(sal + codigo), t + 10 * 60e3, JSON.stringify([...envios, t]));
  if (env.CODIGO_NA_TELA === '1') return json(req, { ok: true, codigo }); // só no teste local (--var)
  try { await env.CORREIO.codigoCalculadora(email, codigo); } catch (e) { console.error('correio', e); return erro(req, 'email-falhou', 503); }
  return json(req, { ok: true });
}

async function confirmar(req, env) {
  const b = await corpo(req), email = normalizaEmail(b.email), codigo = String(b.codigo || '').replace(/\D/g, ''), t = Date.now();
  if (await estourou(env, await chaveIp(req, 'confirmar'), CONFIRMACOES_POR_IP, HORA)) return erro(req, 'tentativas', 429);
  const v = await um(env, 'select 1 as ok from codigos where email = ? and hash is not null and ate > ?', email, t);
  if (!v) return erro(req, 'codigo-vencido');
  // gasta a tentativa antes de comparar: palpites em paralelo não passam do teto
  const c = await um(env, 'update codigos set tentativas = tentativas + 1 where email = ? and hash is not null and ate > ? and tentativas < ? returning sal, hash, tentativas', email, t, PALPITES);
  if (!c) return erro(req, 'tentativas', 429);
  if (await sha256(c.sal + codigo) !== c.hash) return erro(req, 'codigo-errado', 400, { restam: PALPITES - c.tentativas });
  const usado = await um(env, 'update codigos set hash = null where email = ? and hash = ? returning email', email, c.hash);
  if (!usado) return erro(req, 'codigo-vencido'); // uso único
  await roda(env, 'insert into usuarios (email, criado, atualizado) values (?,?,?) on conflict(email) do nothing', email, t, t);
  const token = sorteio(32);
  await roda(env, 'insert into sessoes (hash, usuario, ate) select ?, id, ? from usuarios where email = ?', await sha256(token), t + SESSAO, email);
  return json(req, { token, email });
}

async function gravar(req, env, u) {
  const texto = await req.text();
  if (texto.length > TAMANHO_MAX) return erro(req, 'grande', 413);
  let b; try { b = JSON.parse(texto); } catch { b = null; }
  const d = b?.dados;
  if (!Number.isInteger(b?.versao) || !d || typeof d.ajustes !== 'object' || !d.ajustes || !Array.isArray(d.orcamentos)) return erro(req, 'dados');
  const dados = JSON.stringify({ ajustes: d.ajustes, orcamentos: d.orcamentos });
  if (new TextEncoder().encode(dados).length > TAMANHO_MAX) return erro(req, 'grande', 413);
  if (await estourou(env, 'grava:' + u.id, GRAVACOES_HORA, HORA)) return erro(req, 'espere', 429);
  const r = await um(env, 'update usuarios set dados = ?, versao = versao + 1, atualizado = ? where id = ? and versao = ? returning versao', dados, Date.now(), u.id, b.versao);
  if (r) return json(req, { versao: r.versao });
  return json(req, { erro: 'versao', ...(await ler(env, u)) }, 409); // outro aparelho gravou antes
}
async function ler(env, u) {
  const r = await um(env, 'select email, versao, dados from usuarios where id = ?', u.id);
  return { email: r.email, versao: r.versao, dados: r.dados ? JSON.parse(r.dados) : null };
}

export default {
  async fetch(req, env) {
    const p = new URL(req.url).pathname, m = req.method;
    if (m === 'OPTIONS') return new Response(null, { headers: cors(req) });
    try {
      if (m === 'POST' && p === '/api/entrar') return await entrar(req, env);
      if (m === 'POST' && p === '/api/confirmar') return await confirmar(req, env);
      const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const hash = token && await sha256(token);
      const u = hash && await um(env, 'select u.id, s.ate from sessoes s join usuarios u on u.id = s.usuario where s.hash = ? and s.ate > ?', hash, Date.now());
      if (!u) return erro(req, 'login', 401);
      if (m === 'GET' && p === '/api/dados') {
        if (u.ate - Date.now() < SESSAO - 7 * DIA) await roda(env, 'update sessoes set ate = ? where hash = ?', Date.now() + SESSAO, hash);
        return json(req, await ler(env, u));
      }
      if (m === 'PUT' && p === '/api/dados') return await gravar(req, env, u);
      if (m === 'POST' && p === '/api/sair') { await roda(env, 'delete from sessoes where hash = ?', hash); return json(req, { ok: true }); }
      if (m === 'POST' && p === '/api/conta/excluir') {
        await env.DB.batch([
          env.DB.prepare('delete from sessoes where usuario = ?').bind(u.id),
          env.DB.prepare('delete from codigos where email = (select email from usuarios where id = ?)').bind(u.id),
          env.DB.prepare('delete from usuarios where id = ?').bind(u.id),
        ]);
        return json(req, { ok: true });
      }
      return erro(req, 'nao-achei', 404);
    } catch (e) {
      console.error(e);
      return erro(req, 'interno', 500);
    }
  },
};
