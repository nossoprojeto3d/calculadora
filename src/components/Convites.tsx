import { ArrowUpRight } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { t } from "../lib/i18n";

/* Convites abaixo do orçamento: Voolt3D (link de afiliado), Malha e o grupo
   Nossos Achadinhos. No celular ficam um embaixo do outro; no computador, a
   Voolt3D em cima e os outros dois menores embaixo. O clique é medido pelo medicao.js via data-evento. */
const CUPOM = "NOSSOPROJETO";

type Convite = {
  id: string;
  url: string;
  rel: string;
  dados: Record<`data-${string}`, string>;
  descricao: string;
  marca: ReactNode;
  titulo: string;
  /** versão curta, para o cartão menor do computador */
  tituloCurto?: string;
  apoio: ReactNode;
  apoioCurto?: string;
};

function listaDeConvites(): Convite[] {
  const assets = `${import.meta.env.BASE_URL}assets/`;
  return [
    {
      id: "voolt3d",
      url: "https://afiliado.c2cseller.com/voolt3d-nosso-projeto-6cd02a0e9be16375",
      rel: "sponsored noopener",
      dados: { "data-evento": "clique_afiliado", "data-parceiro": "voolt3d" },
      descricao: t("Até 8% de desconto em filamentos na Voolt3D com o cupom {cupom} (abre em nova aba)", { cupom: CUPOM }),
      marca: <img src={`${assets}voolt3d.webp`} alt="" width={640} height={162} className="h-auto w-full" loading="lazy" decoding="async" />,
      titulo: t("Até 8% off em filamentos"),
      apoio: <>{t("cupom")} <span className="mono font-medium text-accent-text">{CUPOM}</span></>,
    },
    {
      id: "malha",
      url: "https://nossoprojeto3d.com.br/stl/?o=calculadora",
      rel: "noopener",
      dados: { "data-evento": "clique_projeto", "data-projeto": "malha", "data-link": "malha.site:calculadora" },
      descricao: t("Malha: arquivos 3D prontos, testados por nós (abre em nova aba)"),
      marca: <img src={`${assets}malha.svg`} alt="" width={855} height={176} className="h-auto w-full" loading="lazy" decoding="async" />,
      titulo: t("Arquivos 3D prontos"),
      tituloCurto: t("Arquivos 3D"),
      apoio: t("testados por nós"),
    },
    {
      id: "achadinhos",
      url: "https://chat.whatsapp.com/JR9AaEzSapHIg5DwC2Vizz",
      rel: "noopener noreferrer",
      dados: { "data-evento": "clique_grupo", "data-grupo": "achadinhos", "data-link": "grupos.achadinhos:calculadora" },
      descricao: t("Nossos Achadinhos: cupons para maker no grupo do WhatsApp (abre em nova aba)"),
      // cor fixa: a etiqueta da marca é branca nos dois temas
      marca: <span className="font-bold text-[#5a2be0]">Achadinhos</span>,
      titulo: t("Cupons para maker"),
      tituloCurto: t("Cupons maker"),
      apoio: t("no grupo do WhatsApp"),
      apoioCurto: t("no WhatsApp"),
    },
  ];
}

function Cartao({ convite, compacto = false, className = "" }: { convite: Convite; compacto?: boolean; className?: string }) {
  return (
    <a
      href={convite.url}
      target="_blank"
      rel={convite.rel}
      {...convite.dados}
      style={{ background: "var(--parceiro)" }}
      aria-label={convite.descricao}
      className={`parceiro group flex min-w-0 items-center rounded-[10px] ${compacto ? "min-h-[48px] gap-[9px] px-2 py-1.5" : "min-h-[56px] gap-3 px-3 py-2"} ${className}`}
    >
      {/* fundo branco fixo: as logos são escuras e somem no tema escuro */}
      <span className={`flex flex-none items-center justify-center rounded-md bg-white ${compacto ? "h-8 w-20 px-1.5 text-[12.5px]" : "h-9 w-[96px] px-2 text-[14px]"}`}>
        {convite.marca}
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className={`block font-bold text-ink transition-colors group-hover:text-accent-text ${compacto ? "text-[13.5px]" : "text-[15px]"}`}>
          {compacto ? convite.tituloCurto ?? convite.titulo : convite.titulo}
        </span>
        <span className={`block text-ink-2 ${compacto ? "text-[12.5px]" : "text-[13.5px]"}`}>
          {compacto ? convite.apoioCurto ?? convite.apoio : convite.apoio}
        </span>
      </span>
      {!compacto && (
        <ArrowUpRight size={16} weight="bold" aria-hidden
          className="flex-none text-ink-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent-text" />
      )}
    </a>
  );
}

/** Celular: os três, um embaixo do outro. */
export function ConvitesLista() {
  return (
    <div className="flex flex-col gap-2">
      {listaDeConvites().map((c) => <Cartao key={c.id} convite={c} />)}
    </div>
  );
}

/** Computador: Voolt3D inteira em cima e os outros dois menores embaixo. */
export function ConvitesColuna({ className = "" }: { className?: string }) {
  const [principal, ...menores] = listaDeConvites();
  return (
    <div className={`grid flex-none grid-cols-2 gap-2 ${className}`}>
      <Cartao convite={principal} className="col-span-2" />
      {menores.map((c) => <Cartao key={c.id} convite={c} compacto />)}
    </div>
  );
}
