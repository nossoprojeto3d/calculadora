// O servidor da conta (worker/) de verdade, com o schema real num SQLite na memória.
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
// @ts-ignore worker em JavaScript puro
import worker from "../worker/src/index.mjs";

export function servidorConta() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("worker/schema.sql", "utf8"));
  const enviados: string[] = [];
  const D1 = {
    prepare(sql: string) {
      let p: any[] = [];
      const q = {
        bind: (...x: any[]) => { p = x; return q; },
        first: async () => db.prepare(sql).get(...p) ?? null,
        run: async () => db.prepare(sql).run(...p),
      };
      return q;
    },
    batch: async (l: { run: () => Promise<unknown> }[]) => { for (const q of l) await q.run(); },
  };
  const env = { DB: D1, CORREIO: { humano: async (t: string) => t === "gente", codigoCalculadora: async (_: string, c: string) => { enviados.push(c); } } };
  return { db, enviados, fetch: (r: Request): Promise<Response> => worker.fetch(r, env) };
}
