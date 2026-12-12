// Portfólio público da oficina (`/port/{slug}`): a vitrine montada a partir do catálogo ativo.
//
// Duas APIs bem diferentes no mesmo arquivo, e a diferença importa:
//   · `portfolioPublicoApi` NÃO manda token e é a única chamada do sistema que qualquer pessoa na
//     internet faz. A resposta dela só sabe falar do que a oficina vende — nada de cliente,
//     veículo, OS ou faturamento;
//   · `portfolioApi` é o criador, com login e permissão `portfolio.editar`.
import { request } from "./client";

// ───────────────────────── Público ─────────────────────────

export interface EnderecoPublico {
    linha: string | null;
    cidade: string | null;
    estado: string | null;
    cep: string | null;
}

export interface ServicoDoPortfolio {
    id: string;
    nome: string;
    descricao: string | null;
    /** Só vem quando a oficina ligou "mostrar preços" — o backend omite, o front não esconde. */
    preco: number | null;
    tempoMinutos: number | null;
    garantiaDias: number | null;
    garantiaKm: number | null;
}

export interface CategoriaDoPortfolio {
    nome: string;
    servicos: ServicoDoPortfolio[];
}

export interface PortfolioPublico {
    oficina: string;
    /** Nome da filial; null quando a oficina tem endereço único. */
    filial: string | null;
    logoUrl: string | null;
    capaUrl: string | null;
    headline: string | null;
    sobre: string | null;
    destaques: string[];
    horarios: string | null;
    telefone: string | null;
    /** E.164, pronto para `https://wa.me/{whatsapp}`. */
    whatsapp: string | null;
    endereco: EnderecoPublico | null;
    mostraPrecos: boolean;
    categorias: CategoriaDoPortfolio[];
    totalDeServicos: number;
}

// ───────────────────────── Criador ─────────────────────────

export interface CategoriaEditavel {
    nome: string;
    servicos: number;
    visivel: boolean;
}

export interface ServicoEditavel {
    id: string;
    nome: string;
    categoria: string;
    preco: number;
    visivel: boolean;
}

export interface PortfolioEditavel {
    id: string;
    filialId: string | null;
    filialNome: string | null;
    slug: string;
    publicado: boolean;
    headline: string | null;
    sobre: string | null;
    capaUrl: string | null;
    mostraPrecos: boolean;
    destaques: string[];
    horarios: string | null;
    whatsapp: string | null;
    categorias: CategoriaEditavel[];
    servicos: ServicoEditavel[];
    /** URL completa, pronta para copiar e mandar no WhatsApp. */
    urlPublica: string;
    visualizacoes: number;
    ultimaVisualizacaoEm: string | null;
}

export interface PortfolioNaLista {
    id: string;
    filialId: string | null;
    filialNome: string | null;
    slug: string;
    publicado: boolean;
    servicos: number;
    visualizacoes: number;
    urlPublica: string;
}

/** Campo ausente = não mexe naquele campo. */
export interface SalvarPortfolio {
    slug?: string;
    headline?: string | null;
    sobre?: string | null;
    mostraPrecos?: boolean;
    destaques?: string[];
    horarios?: string | null;
    whatsapp?: string | null;
    categoriasOcultas?: string[];
    servicosOcultos?: string[];
}

/** Máximo de destaques — acima disso a página vira lista, e lista não destaca nada. */
export const MAXIMO_DE_DESTAQUES = 6;

// Sem `/api`: o cliente já prefixa (API_BASE).
const base = "/portfolio";

export const portfolioApi = {
    lista: () => request<PortfolioNaLista[]>(base),

    detalhe: (id: string) => request<PortfolioEditavel>(`${base}/${id}`),

    salvar: (id: string, corpo: SalvarPortfolio) => request<PortfolioEditavel>(`${base}/${id}`, { method: "PUT", body: corpo }),

    publicar: (id: string, publicado: boolean) =>
        request<PortfolioEditavel>(`${base}/${id}/publicar`, { method: "POST", body: { publicado } }),
};

export const portfolioPublicoApi = {
    /** `idOuSlug`: o slug da vitrine, o id da filial ou o slug/id da oficina — todos resolvem. */
    // `noRefresh`: não há sessão para renovar, e um 401 aqui não pode disparar o fluxo de
    // refresh — quem abre esta página é o cliente da oficina, não alguém logado.
    ver: (idOuSlug: string) => request<PortfolioPublico>(`/public/portfolio/${encodeURIComponent(idOuSlug)}`, { noRefresh: true }),
};

export const portfolioKeys = {
    todas: (tenantId: string | null | undefined) => ["portfolio", tenantId ?? null] as const,
    lista: (tenantId: string | null | undefined) => ["portfolio", tenantId ?? null, "lista"] as const,
    detalhe: (tenantId: string | null | undefined, id: string) => ["portfolio", tenantId ?? null, "item", id] as const,
    publico: (idOuSlug: string) => ["portfolio-publico", idOuSlug] as const,
};
