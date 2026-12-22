// Contas a pagar (API §18.1; FIN-05) — o outro lado do caixa.
//
// ARQUIVO PRÓPRIO porque `financeiro.ts` já passa de 400 linhas, mas as CHAVES DE QUERY continuam
// lá: `financeiroKeys.todas()` é o prefixo que invalida o módulo inteiro de uma vez, e duas fontes
// de chave para o mesmo módulo é exatamente como se perde uma invalidação em silêncio.
//
// NOTA PARA QUEM FOR FAZER O CAIXA (FIN-05 completo): "conta paga" não pode virar TAMBÉM "saída de
// caixa" no dia em que o caixa entrar, senão a mesma despesa é contada duas vezes. O desembolso
// está em `payable_payments.cash_out`, somado pela data do extrato.
import type {
    ExpenseCategoryKind,
    PayableOrigin,
    PayableRecurrence,
    PayableScheduleStatus,
    PayableStatus,
    PayableWeekendRule,
    PaymentMethod,
    PaymentRecordStatus,
} from "./types";
import { buildQuery, request } from "./client";
import type { PageParams } from "./client";

// ── Leitura ────────────────────────────────────────────────────────────────

export interface ContaAPagar {
    id: string;
    numero: number;
    descricao: string;
    favorecido: string | null;
    fornecedorId: string | null;
    categoriaId: string;
    categoriaRotulo: string;
    /** `YYYY-MM-DD`. */
    vencimento: string;
    /** "vence hoje", "venceu há 3 dias" — já pronto do servidor. */
    vencimentoRotulo: string;
    /** Positivo = atrasado. Mesma convenção da parcela a receber. */
    diasDeAtraso: number;
    valor: number;
    pago: number;
    saldo: number;
    status: PayableStatus;
    statusRotulo: string;
    origem: PayableOrigin;
    origemRotulo: string;
    /** "Pedido #7" — o que a tela mostra ao lado do selo. */
    origemDescricao: string | null;
    /** Caminho PRONTO para a origem. O front não monta rota de outro módulo. */
    origemLink: string | null;
    contaFixaId: string | null;
    /** "todo mês" — minúsculo, para entrar no meio da frase do cartão. */
    recorrenciaRotulo: string | null;
    /** "3 de 12", "recorrente" ou "única". */
    rotulo: string;
    emissao: string | null;
    competencia: string | null;
    linhaDigitavel: string | null;
    documentoUrl: string | null;
    observacao: string | null;
    pagaEm: string | null;
    podeEditar: boolean;
    podeCancelar: boolean;
    rowVersion: number | null;
}

export interface BaixaDaConta {
    id: string;
    valor: number;
    juros: number | null;
    desconto: number | null;
    /** O que de fato saiu do caixa: principal + juros − desconto. */
    desembolso: number;
    metodo: PaymentMethod;
    metodoRotulo: string;
    pagoEm: string;
    referencia: string | null;
    comprovanteUrl: string | null;
    autor: string | null;
    status: PaymentRecordStatus;
    ehEstorno: boolean;
}

export interface APagarResposta {
    items: ContaAPagar[];
    total: number;
    page: number;
    pageSize: number;
    /** Totais do RECORTE inteiro, não da página: quem paga conta soma antes de decidir. */
    totalEmAberto: number;
    totalVencido: number;
    vencidas: number;
    totalVenceHoje: number;
    venceHoje: number;
    totalProximos7: number;
}

export interface ContaDetalhe {
    conta: ContaAPagar;
    baixas: BaixaDaConta[];
}

export interface ResumoAPagar {
    venceHoje: number;
    qtdVenceHoje: number;
    vencido: number;
    qtdVencidas: number;
    proximos7: number;
    pagoNoMes: number;
}

export interface CategoriaDeDespesa {
    id: string;
    codigo: string;
    nome: string;
    natureza: ExpenseCategoryKind;
    naturezaRotulo: string;
    ativa: boolean;
    doSistema: boolean;
    ordem: number;
}

export interface ContaFixa {
    id: string;
    descricao: string;
    favorecido: string | null;
    fornecedorId: string | null;
    categoriaId: string;
    categoriaRotulo: string;
    valor: number;
    periodicidade: PayableRecurrence;
    periodicidadeRotulo: string;
    intervalo: number;
    diaDoVencimento: number;
    ultimoDiaDoMes: boolean;
    regraFimDeSemana: PayableWeekendRule;
    regraFimDeSemanaRotulo: string;
    inicio: string;
    fim: string | null;
    ocorrencias: number | null;
    geradas: number;
    proximoVencimento: string | null;
    status: PayableScheduleStatus;
    statusRotulo: string;
    /** "Todo mês, dia 5. Sábado ou domingo antecipa para a sexta." */
    resumo: string;
    rowVersion: number | null;
}

export interface ContaFixaCriada {
    regra: ContaFixa;
    /** As contas que já nasceram da regra — a tela mostra na hora. */
    geradas: ContaAPagar[];
}

export interface ContaFixaEditada {
    regra: ContaFixa;
    atualizadas: number;
    regeradas: number;
}

// ── Filtros e corpos ───────────────────────────────────────────────────────

export interface APagarFiltro extends PageParams {
    status?: PayableStatus[] | null;
    categoriaId?: string | null;
    fornecedorId?: string | null;
    contaFixaId?: string | null;
    /** `YYYY-MM-DD` — é o que "Vence hoje" e "Próximos 7 dias" usam. */
    venceAte?: string | null;
    venceDe?: string | null;
}

export interface ContaPayload {
    categoriaId: string;
    descricao: string;
    vencimento: string;
    valor: number;
    fornecedorId?: string | null;
    favorecido?: string | null;
    emissao?: string | null;
    competencia?: string | null;
    linhaDigitavel?: string | null;
    documentoChave?: string | null;
    observacao?: string | null;
    rowVersion?: number | null;
}

export interface PagarContaPayload {
    metodo: PaymentMethod;
    valor?: number | null;
    pagoEm?: string | null;
    /** Juros e multa pagos: entram no desembolso, NUNCA no principal. */
    juros?: number | null;
    desconto?: number | null;
    referencia?: string | null;
    comprovanteChave?: string | null;
    observacao?: string | null;
    rowVersion?: number | null;
}

export interface ContaFixaPayload {
    categoriaId: string;
    descricao: string;
    valor: number;
    periodicidade: PayableRecurrence;
    inicio: string;
    intervalo?: number;
    diaDoMes?: number | null;
    ultimoDiaDoMes?: boolean;
    regraFimDeSemana?: PayableWeekendRule;
    fim?: string | null;
    ocorrencias?: number | null;
    fornecedorId?: string | null;
    favorecido?: string | null;
    observacao?: string | null;
    rowVersion?: number | null;
}

// ── Chamadas ───────────────────────────────────────────────────────────────

export const contasAPagarApi = {
    listar: (filtro: APagarFiltro = {}) =>
        request<APagarResposta>(
            `/financeiro/a-pagar${buildQuery({
                // CSV, igual a `listarParcelas`: a API lê `status=Pending,Overdue`.
                status: filtro.status?.length ? filtro.status.join(",") : undefined,
                categoriaId: filtro.categoriaId ?? undefined,
                fornecedorId: filtro.fornecedorId ?? undefined,
                contaFixaId: filtro.contaFixaId ?? undefined,
                venceAte: filtro.venceAte ?? undefined,
                venceDe: filtro.venceDe ?? undefined,
                q: filtro.q,
                page: filtro.page,
                pageSize: filtro.pageSize,
                sort: filtro.sort,
            })}`,
        ),

    resumo: () => request<ResumoAPagar>("/financeiro/a-pagar/resumo"),

    detalhe: (id: string) => request<ContaDetalhe>(`/financeiro/a-pagar/${id}`),

    criar: (dados: ContaPayload) => request<ContaAPagar>("/financeiro/a-pagar", { method: "POST", body: dados }),

    atualizar: (id: string, dados: ContaPayload) =>
        request<ContaAPagar>(`/financeiro/a-pagar/${id}`, { method: "PUT", body: dados }),

    pagar: (id: string, dados: PagarContaPayload) =>
        request<ContaAPagar>(`/financeiro/a-pagar/${id}/pagar`, { method: "POST", body: dados }),

    cancelar: (id: string, motivo: string, rowVersion?: number | null) =>
        request<ContaAPagar>(`/financeiro/a-pagar/${id}/cancelar`, { method: "POST", body: { motivo, rowVersion } }),

    adiar: (id: string, vencimento: string, rowVersion?: number | null) =>
        request<ContaAPagar>(`/financeiro/a-pagar/${id}/adiar`, { method: "POST", body: { vencimento, rowVersion } }),

    estornar: (baixaId: string, motivo: string) =>
        request<ContaAPagar>(`/financeiro/a-pagar/pagamentos/${baixaId}/estornar`, { method: "POST", body: { motivo } }),

    fixas: () => request<ContaFixa[]>("/financeiro/contas-fixas"),

    criarFixa: (dados: ContaFixaPayload) =>
        request<ContaFixaCriada>("/financeiro/contas-fixas", { method: "POST", body: dados }),

    atualizarFixa: (id: string, dados: ContaFixaPayload) =>
        request<ContaFixaEditada>(`/financeiro/contas-fixas/${id}`, { method: "PUT", body: dados }),

    pausarFixa: (id: string, motivo?: string) =>
        request<ContaFixa>(`/financeiro/contas-fixas/${id}/pausar`, { method: "POST", body: { motivo } }),

    retomarFixa: (id: string) => request<ContaFixa>(`/financeiro/contas-fixas/${id}/retomar`, { method: "POST" }),

    encerrarFixa: (id: string, cancelarFuturas = false) =>
        request<ContaFixaEditada>(
            `/financeiro/contas-fixas/${id}/encerrar${buildQuery({ cancelarFuturas: cancelarFuturas || undefined })}`,
            { method: "POST" },
        ),

    categorias: () => request<CategoriaDeDespesa[]>("/financeiro/categorias"),
};
