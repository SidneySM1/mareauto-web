// Chamadas de /api/integracoes (API.md §16). Só este arquivo fala HTTP pelo módulo.
// IMPORTANTE: o backend nunca devolve o valor de um segredo — só `{configurado, final4}`.
// Ao salvar, deixar o campo de segredo vazio MANTÉM o que está gravado; para apagar é preciso
// mandar `limparSegredos: ["token"]`.
//
// As rotas de placa, FIPE e imagens vivem no mesmo prefixo `/api/integracoes`, mas pertencem ao
// módulo `veiculos` (PLANO §3.4): estão em `lib/api/veiculos.ts`, não aqui.
import { type ApiOptions, request } from "./client";
import type { IntegrationStatus } from "./types";

/** Os 11 cards da tela (INTEGRACOES §0). */
export const INTEGRATION_PROVIDERS = [
    "uazapi",
    "kyllm",
    // Logo depois da uazapi de propósito: as duas são WhatsApp e CONVIVEM — a Meta manda para o
    // cliente com template aprovado, a uazapi responde pelo grupo da oficina, porque a Cloud API
    // não tem envio para grupo. Ficarem lado a lado na lista é o que deixa isso óbvio na tela.
    "meta",
    "plate",
    "fipe",
    "images",
    "pix",
    "storage",
    "email",
    "webhooks",
    "webpush",
    "fiscal",
] as const;

export type IntegrationProvider = (typeof INTEGRATION_PROVIDERS)[number];

/** `true` quando já dá para configurar; `"em_breve"` nos cards informativos. */
export type IntegracaoDisponibilidade = boolean | "em_breve";

export interface IntegracaoResumo {
    provider: IntegrationProvider;
    rotulo: string;
    enabled: boolean;
    status: IntegrationStatus;
    statusDetail: string | null;
    lastCheckedAt: string | null;
    hint: string;
    temSegredo: boolean;
    disponivel: IntegracaoDisponibilidade;
}

export interface SegredoResumo {
    configurado: boolean;
    /** Os 4 últimos caracteres do segredo gravado; o valor completo nunca vem. */
    final4: string | null;
}

export interface TesteResultado {
    ok: boolean;
    detalhe: string | null;
    codigo: string | null;
}

/** `config` e `extras` são abertos porque cada provedor tem campos próprios. */
export type IntegracaoConfig = Record<string, unknown>;
export type IntegracaoExtras = Record<string, unknown>;

export interface IntegracaoDetalhe {
    provider: IntegrationProvider;
    rotulo: string;
    hint: string;
    enabled: boolean;
    config: IntegracaoConfig;
    segredos: Record<string, SegredoResumo>;
    status: IntegrationStatus;
    statusDetail: string | null;
    lastCheckedAt: string | null;
    extras: IntegracaoExtras;
    disponivel: IntegracaoDisponibilidade;
    teste?: TesteResultado | null;
}

export interface SalvarIntegracaoPayload {
    enabled?: boolean;
    /** Campo ausente ou `null` não mexe; `""` limpa. */
    config?: IntegracaoConfig;
    /** Valor vazio NÃO apaga o segredo gravado. */
    segredos?: Record<string, string | null>;
    limparSegredos?: string[];
}

export type WhatsAppEstado = "connected" | "connecting" | "disconnected" | "hibernated" | "unknown";

export interface StatusWhatsApp {
    estado: WhatsAppEstado;
    numero: string | null;
    verificadoEm: string;
    provedor: string;
}

export interface GrupoWhatsApp {
    id: string;
    label: string;
}

export interface TesteEnvioResultado {
    ok: boolean;
    providerMessageId: string | null;
    erro: string | null;
    codigo: string | null;
}

export interface TesteIaResultado {
    ok: boolean;
    modelo: string;
    latenciaMs: number;
    tokens: number;
    resposta: string | null;
    chaveDeTeste: boolean;
    detalhe: string | null;
    codigo: string | null;
}

export type AiUseCaseKey =
    | "Radar"
    | "RadarRegenerate"
    | "Diagnosis"
    | "QuoteSuggest"
    | "MessageDraft"
    | "SurveyClassify"
    | "MaintenanceSchedule"
    | "Test";

export interface UsoIaPorCaso {
    caso: AiUseCaseKey;
    rotulo: string;
    chamadas: number;
    tokens: number;
    erros: number;
    fallbacks: number;
    latenciaMediaMs: number;
}

export interface UsoIa {
    periodo: string;
    de: string;
    ate: string;
    chamadas: number;
    tokens: number;
    erros: number;
    fallbacks: number;
    custoEstimado: number;
    porCaso: UsoIaPorCaso[];
}

export interface PixPrevia {
    copiaECola: string;
    /** SVG pronto para injetar; gerado no backend (nunca uma URL de terceiro). */
    qrSvg: string;
}

// ── Meta (WhatsApp Cloud API oficial) ───────────────────────────────────────
// CONVIVE com a uazapi, não a substitui: a Cloud API não envia para GRUPO, então o grupo da oficina
// e os avisos de equipe continuam na uazapi. O que vai pela Meta é a mensagem ao CLIENTE.
//
// Por que `meta` entra como string própria e NÃO na união `IntegrationProvider`: os mapas
// `Record<IntegrationProvider, …>` de rótulo (`lib/labels/integracoes.ts`) e de ícone são
// exaustivos. Acrescentar "meta" à união quebra a compilação desses mapas, e eles são de outro
// dono nesta onda. Quando o integrador juntar, basta mover a string para `INTEGRATION_PROVIDERS` e
// preencher os dois Records — as chamadas abaixo não mudam.
export const META_PROVIDER = "meta" as const;
export type MetaProvider = typeof META_PROVIDER;

/** Versão da Graph API usada quando a oficina não informa outra. */
export const META_API_VERSION_PADRAO = "v21.0";

/** Config não secreta do `meta` (o que volta em claro no GET). */
export interface MetaConfig {
    phoneNumberId: string;
    wabaId: string;
    apiVersion: string;
}

/** Segredos write-only do `meta` — mesma mecânica da uazapi: nunca voltam em claro. */
export const META_SEGREDOS = ["token", "appSecret", "webhookVerifyToken"] as const;
export type MetaSegredo = (typeof META_SEGREDOS)[number];

/** Qualidade do número na Meta. É o aviso que chega ANTES de a Meta limitar o envio. */
export type MetaQualidade = "GREEN" | "YELLOW" | "RED" | "UNKNOWN";

/** Mesmo formato dos outros provedores; só o `provider` é a string própria. */
export interface MetaDetalhe extends Omit<IntegracaoDetalhe, "provider"> {
    provider: MetaProvider;
}

/** O que o card mostra como estado do número, lido de `extras`. */
export interface MetaEstado {
    numero: string | null;
    /** Nome que o cliente da oficina vê como remetente. */
    nomeVerificado: string | null;
    qualidade: MetaQualidade;
    webhookUrl: string | null;
}

/** Primeira chave presente em `extras`, como texto. Aceita o nome em pt-BR e o da Graph API. */
function extraDe(extras: IntegracaoExtras | undefined, chaves: readonly string[]): string | null {
    for (const chave of chaves) {
        const valor = extras?.[chave];
        if (valor === null || valor === undefined || valor === "") continue;
        return typeof valor === "string" ? valor : String(valor);
    }
    return null;
}

export function metaEstado(detalhe: MetaDetalhe | null | undefined): MetaEstado {
    const extras = detalhe?.extras;
    const qualidade = (extraDe(extras, ["qualidade", "qualityRating", "quality_rating"]) ?? "").toUpperCase();

    return {
        numero: extraDe(extras, ["numero", "numeroExibicao", "displayPhoneNumber", "display_phone_number"]),
        nomeVerificado: extraDe(extras, ["nomeVerificado", "verifiedName", "verified_name"]),
        qualidade: qualidade === "GREEN" || qualidade === "YELLOW" || qualidade === "RED" ? qualidade : "UNKNOWN",
        webhookUrl: extraDe(extras, ["webhookUrl", "urlDoWebhook"]),
    };
}

/** Config com os padrões aplicados, para o formulário nunca começar com `undefined`. */
export function metaConfig(config: IntegracaoConfig | null | undefined): MetaConfig {
    const texto = (campo: string) => {
        const valor = config?.[campo];
        if (valor === null || valor === undefined) return "";
        return typeof valor === "string" ? valor : String(valor);
    };

    return {
        phoneNumberId: texto("phoneNumberId"),
        wabaId: texto("wabaId"),
        apiVersion: texto("apiVersion") || META_API_VERSION_PADRAO,
    };
}

export const integracoesApi = {
    listar: (opts?: ApiOptions) => request<IntegracaoResumo[]>("/integracoes", opts),

    obter: (provider: IntegrationProvider, opts?: ApiOptions) => request<IntegracaoDetalhe>(`/integracoes/${provider}`, opts),

    salvar: (provider: IntegrationProvider, body: SalvarIntegracaoPayload) =>
        request<IntegracaoDetalhe>(`/integracoes/${provider}`, { method: "PUT", body }),

    /** Teste genérico de um card (armazenamento, SMTP, webhooks, PIX, FIPE, imagens). */
    testar: (provider: IntegrationProvider) => request<TesteResultado>(`/integracoes/${provider}/testar`, { method: "POST" }),

    // ── WhatsApp (uazapi) ───────────────────────────────────────────────────
    statusWhatsApp: (opts?: ApiOptions) => request<StatusWhatsApp>("/integracoes/uazapi/status", opts),

    testarEnvioWhatsApp: (body: { numero: string; texto?: string }) =>
        request<TesteEnvioResultado>("/integracoes/uazapi/testar", { method: "POST", body }),

    listarGrupos: () => request<GrupoWhatsApp[]>("/integracoes/uazapi/grupos", { method: "POST" }),

    rotacionarWebhook: () => request<{ webhookUrl: string }>("/integracoes/uazapi/webhook/rotacionar", { method: "POST" }),

    // ── Meta (WhatsApp Cloud API) ───────────────────────────────────────────
    // Mesmo desenho dos outros provedores: GET, PUT e POST /testar no mesmo prefixo.
    obterMeta: (opts?: ApiOptions) => request<MetaDetalhe>(`/integracoes/${META_PROVIDER}`, opts),

    salvarMeta: (body: SalvarIntegracaoPayload) => request<MetaDetalhe>(`/integracoes/${META_PROVIDER}`, { method: "PUT", body }),

    testarMeta: () => request<TesteResultado>(`/integracoes/${META_PROVIDER}/testar`, { method: "POST" }),

    // ── IA (KyLLM) ──────────────────────────────────────────────────────────
    testarIa: (body?: { prompt?: string }) => request<TesteIaResultado>("/integracoes/kyllm/testar", { method: "POST", body: body ?? {} }),

    usoIa: (periodo: "1d" | "7d" | "30d" | "90d" = "7d", opts?: ApiOptions) =>
        request<UsoIa>("/integracoes/kyllm/uso", { ...opts, query: { periodo } }),

    // ── PIX ─────────────────────────────────────────────────────────────────
    previaPix: (body?: { valor?: number }) => request<PixPrevia>("/integracoes/pix/previa", { method: "POST", body: body ?? {} }),
};

// ── Chaves do TanStack Query ────────────────────────────────────────────────
// Sempre ["integracoes", tenantId, ...]: trocar de oficina nunca mostra dado da outra.
export const integracoesKeys = {
    todas: (tenantId: string | null | undefined) => ["integracoes", tenantId ?? null] as const,
    lista: (tenantId: string | null | undefined) => ["integracoes", tenantId ?? null, "lista"] as const,
    detalhe: (tenantId: string | null | undefined, provider: IntegrationProvider) =>
        ["integracoes", tenantId ?? null, "detalhe", provider] as const,
    statusWhatsApp: (tenantId: string | null | undefined) => ["integracoes", tenantId ?? null, "uazapi", "status"] as const,
    /** Mesma forma de `detalhe`, para a invalidação de `lista`/`todas` continuar valendo. */
    detalheMeta: (tenantId: string | null | undefined) => ["integracoes", tenantId ?? null, "detalhe", META_PROVIDER] as const,
    grupos: (tenantId: string | null | undefined) => ["integracoes", tenantId ?? null, "uazapi", "grupos"] as const,
    usoIa: (tenantId: string | null | undefined, periodo: string) => ["integracoes", tenantId ?? null, "kyllm", "uso", periodo] as const,
    previaPix: (tenantId: string | null | undefined, valor?: number) => ["integracoes", tenantId ?? null, "pix", "previa", valor ?? null] as const,
};
