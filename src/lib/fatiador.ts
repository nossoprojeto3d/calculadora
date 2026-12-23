/* =========================================================
   ARQUIVO DO FATIADOR: tempo e peso do .3mf fatiado ou do .gcode
   Tudo no aparelho: lê só os pedaços que interessam, nada é enviado.
   O peso gravado pelos fatiadores já inclui a purga da troca de cor.
   ========================================================= */

/** Uma mesa (placa) do arquivo, com o peso de todas as cores somado. gramas 0 = o arquivo não traz o peso (Cura). */
export interface Mesa { segundos: number; gramas: number }

const soma = (ns: number[]) => ns.reduce((s, n) => s + (n || 0), 0);

export type MotivoErro = "naoFatiado" | "invalido";
export class ErroFatiador extends Error {
  motivo: MotivoErro;
  constructor(motivo: MotivoErro) { super(motivo); this.motivo = motivo; }
}

const PEDACO = 512 * 1024;
const LIMITE_CONFIG = 5 * 1024 * 1024;

export async function lerFatiado(arquivo: Blob): Promise<Mesa[]> {
  const inicio = new Uint8Array(await arquivo.slice(0, 4).arrayBuffer());
  const zip = inicio[0] === 0x50 && inicio[1] === 0x4b;
  if (zip) return lerSliceInfo(await textoDoZip(arquivo, "Metadata/slice_info.config"));
  // o resumo fica no começo (Bambu, Orca, Cura) ou no fim (Prusa); o meio são só movimentos
  const texto = arquivo.size <= PEDACO * 2 ? await arquivo.text()
    : `${await arquivo.slice(0, PEDACO).text()}\n${await arquivo.slice(-PEDACO).text()}`;
  return [lerGcode(texto)];
}

/** Junta várias mesas numa impressão só. */
export const somarMesas = (mesas: Mesa[]): Mesa => ({ segundos: soma(mesas.map((m) => m.segundos)), gramas: soma(mesas.map((m) => m.gramas)) });

// ---------------------------------------------------------
// .3MF (Bambu Studio e OrcaSlicer)
// ---------------------------------------------------------
export function lerSliceInfo(xml: string): Mesa[] {
  const mesas = xml.split(/<plate>/).slice(1).map((parte) => {
    const placa = parte.split("</plate>")[0];
    const segundos = Number(placa.match(/key="prediction"\s+value="([\d.]+)"/)?.[1]) || 0;
    const gramas = soma([...placa.matchAll(/<filament\s[^>]*\sused_g="([\d.]+)"/g)].map((f) => Number(f[1])));
    return { segundos, gramas };
  }).filter((m) => m.segundos > 0);
  if (!mesas.length) throw new ErroFatiador("naoFatiado");
  return mesas;
}

/** Extrai um arquivo de texto do ZIP lendo só o índice e ele (o .3mf pode ter centenas de MB). */
async function textoDoZip(arquivo: Blob, nome: string): Promise<string> {
  const ler = async (de: number, ate: number) => new DataView(await arquivo.slice(de, ate).arrayBuffer());
  try {
    const base = Math.max(0, arquivo.size - 65557);
    const fim = await ler(base, arquivo.size);
    let p = fim.byteLength - 22;
    while (p >= 0 && fim.getUint32(p, true) !== 0x06054b50) p--;
    if (p < 0) throw new ErroFatiador("invalido");
    const inicioIndice = fim.getUint32(p + 16, true);
    const indice = await ler(inicioIndice, inicioIndice + fim.getUint32(p + 12, true));
    for (let i = 0; i + 46 <= indice.byteLength && indice.getUint32(i, true) === 0x02014b50;) {
      const tamanhoNome = indice.getUint16(i + 28, true);
      const atual = new TextDecoder().decode(new Uint8Array(indice.buffer, i + 46, tamanhoNome));
      if (atual === nome) {
        const metodo = indice.getUint16(i + 10, true);
        const tamanho = indice.getUint32(i + 20, true);
        const local = indice.getUint32(i + 42, true);
        if (tamanho > LIMITE_CONFIG) throw new ErroFatiador("invalido");
        const cabecalho = await ler(local, local + 30);
        const de = local + 30 + cabecalho.getUint16(26, true) + cabecalho.getUint16(28, true);
        const dados = arquivo.slice(de, de + tamanho);
        if (metodo === 0) return await dados.text();
        return await new Response(dados.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
      }
      i += 46 + tamanhoNome + indice.getUint16(i + 30, true) + indice.getUint16(i + 32, true);
    }
  } catch (e) {
    throw e instanceof ErroFatiador ? e : new ErroFatiador("invalido");
  }
  // .3mf só com o modelo (Printables, MakerWorld, CAD): ainda não passou pelo fatiador
  throw new ErroFatiador("naoFatiado");
}

// ---------------------------------------------------------
// .GCODE (Bambu Studio, OrcaSlicer, PrusaSlicer, Creality Print e Cura)
// ---------------------------------------------------------
export function lerGcode(texto: string): Mesa {
  const tempo = texto.match(/total estimated time\s*[:=]\s*([\ddhms ]+)/)?.[1]
    ?? texto.match(/estimated printing time(?: \(normal mode\))?\s*=\s*([\ddhms ]+)/)?.[1];
  const segundos = tempo ? duracao(tempo) : Number(texto.match(/^;TIME:(\d+)/m)?.[1]) || 0;
  if (!segundos) throw new ErroFatiador("invalido");

  const pesos = texto.match(/^; (?:total filament weight \[g\]\s*:|filament used \[g\]\s*=)\s*([\d., ]+)/m)?.[1] ?? "";
  return { segundos, gramas: soma(pesos.split(",").map(Number)) };
}

/** "1d 2h 3m 4s" em segundos. */
function duracao(texto: string) {
  const n = (letra: string) => Number(texto.match(new RegExp(`(\\d+)\\s*${letra}`))?.[1]) || 0;
  return n("d") * 86400 + n("h") * 3600 + n("m") * 60 + n("s");
}
