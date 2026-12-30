-- npx wrangler d1 execute calculadora --remote --config worker/wrangler.toml --file worker/schema.sql
-- dados: JSON com ajustes e orçamentos (src/lib/conta.ts); versao sobe a cada gravação
create table if not exists usuarios (id integer primary key, email text unique not null, dados text, versao integer not null default 0, criado integer not null, atualizado integer not null);
create table if not exists codigos (email text primary key, sal text, hash text, ate integer, tentativas integer not null default 0, envios text not null default '[]');
create table if not exists sessoes (hash text primary key, usuario integer not null, ate integer not null);
create index if not exists sessoes_usuario on sessoes (usuario);
create table if not exists limites (chave text primary key, n integer not null, ate integer not null);
