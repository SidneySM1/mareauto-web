// Rótulos pt-BR do módulo financeiro, espelhando `MareAuto.API.Common.Rotulos.Financeiro`.
// O integrador re-exporta em `src/lib/labels.ts`.
//
// A API já devolve `metodoRotulo`, `statusRotulo` e `vencimentoRotulo` prontos. Estes rótulos existem
// porque a tela também monta situações que NÃO vêm de uma linha da API: as opções do seletor de forma
// de pagamento, o chip da aba, o texto do estado vazio e a prévia das parcelas antes de salvar.
//
// Nomes com prefixo PAGAMENTO_/PARCELA_/COMISSAO_ de propósito: `PAYMENT_STATUS_LABELS` seria a
// quinta constante de "status" do barril de rótulos, e `PaymentStatus` (a situação da OS) já é do
// módulo `os`.
import type {
    CommissionStatus,
    PayableOrigin,
    PayableRecurrence,
    PayableScheduleStatus,
    PayableStatus,
    PayableWeekendRule,
    PaymentChargeStatus,
    PaymentKind,
    PaymentMethod,
    PaymentProvider,
    PaymentRecordStatus,
    ReceivableStatus,
} from "@/lib/api/types";
import { formatMoney } from "@/utils/money";

/** Formas de pagamento (FIN-01), na ordem em que o balcão usa. */
export const PAGAMENTO_FORMA_LABELS: Record<PaymentMethod, string> = {
    Pix: "PIX",
    Cash: "Dinheiro",
    Debit: "Cartão de débito",
    Credit: "Cartão de crédito",
    Transfer: "Transferência",
    Boleto: "Boleto",
    Check: "Cheque",
    Other: "Outra forma",
};

/** Ordem do seletor: PIX primeiro porque é o que mais entra; "Outra forma" por último. */
export const PAGAMENTO_FORMAS: PaymentMethod[] = ["Pix", "Cash", "Debit", "Credit", "Transfer", "Boleto", "Check", "Other"];

export const PAGAMENTO_NATUREZA_LABELS: Record<PaymentKind, string> = {
    Advance: "Sinal",
    Settlement: "Pagamento",
    Refund: "Estorno",
};

export const PAGAMENTO_STATUS_LABELS: Record<PaymentRecordStatus, string> = {
    Paid: "Recebido",
    Refunded: "Estornado",
    Cancelled: "Cancelado",
};

/** Cor do selo por situação da LINHA de pagamento (tokens do Badge; nunca cor literal). */
export const PAGAMENTO_STATUS_COLORS: Record<PaymentRecordStatus, "success" | "warning" | "gray"> = {
    Paid: "success",
    Refunded: "warning",
    Cancelled: "gray",
};

export const PARCELA_STATUS_LABELS: Record<ReceivableStatus, string> = {
    Pending: "Em aberto",
    Paid: "Quitada",
    Overdue: "Vencida",
    Cancelled: "Cancelada",
};

export const PARCELA_STATUS_COLORS: Record<ReceivableStatus, "blue" | "success" | "error" | "gray"> = {
    Pending: "blue",
    Paid: "success",
    Overdue: "error",
    Cancelled: "gray",
};

export const COMISSAO_STATUS_LABELS: Record<CommissionStatus, string> = {
    Pending: "Pendente",
    Approved: "Aprovada",
    Paid: "Paga",
};

export const COMISSAO_STATUS_COLORS: Record<CommissionStatus, "warning" | "blue" | "success"> = {
    Pending: "warning",
    Approved: "blue",
    Paid: "success",
};

/** Quem gera o PIX da oficina (INTEGRACOES §7). */
export const PIX_PROVEDOR_LABELS: Record<PaymentProvider, string> = {
    Static: "Sem intermediário",
    Asaas: "Asaas",
    Stripe: "Stripe",
};

/** Situação da COBRANÇA emitida — não é a do recebimento. */
export const COBRANCA_STATUS_LABELS: Record<PaymentChargeStatus, string> = {
    Pending: "Esperando pagamento",
    Paid: "Pago",
    Expired: "QR vencido",
    Cancelled: "Cancelada",
    Failed: "Recusada",
};

export const COBRANCA_STATUS_COLORS: Record<PaymentChargeStatus, "blue" | "success" | "warning" | "gray" | "error"> = {
    Pending: "blue",
    Paid: "success",
    Expired: "warning",
    Cancelled: "gray",
    Failed: "error",
};

export const formaDePagamento = (metodo: PaymentMethod) => PAGAMENTO_FORMA_LABELS[metodo] ?? metodo;
export const naturezaDoPagamento = (tipo: PaymentKind) => PAGAMENTO_NATUREZA_LABELS[tipo] ?? tipo;
export const statusDoPagamento = (status: PaymentRecordStatus) => PAGAMENTO_STATUS_LABELS[status] ?? status;
export const statusDaParcela = (status: ReceivableStatus) => PARCELA_STATUS_LABELS[status] ?? status;
export const statusDaComissao = (status: CommissionStatus) => COMISSAO_STATUS_LABELS[status] ?? status;

/** Formas que aceitam parcelamento (FIN-01: só o crédito, 1–12×). */
export const aceitaParcelamento = (metodo: PaymentMethod) => metodo === "Credit";

/** Formas que pedem referência (txid, NSU, número do cheque) — a chave da conciliação manual. */
export const pedeReferencia = (metodo: PaymentMethod) => metodo === "Pix" || metodo === "Transfer" || metodo === "Boleto" || metodo === "Check";

/** Abas de `/financeiro` (TELAS §3.20), na ordem em que a oficina usa. */
export const ABAS_DO_FINANCEIRO = [
    { id: "hoje", label: "Hoje", href: "/financeiro" },
    { id: "receber", label: "A receber", href: "/financeiro/receber" },
    { id: "a-pagar", label: "A pagar", href: "/financeiro/a-pagar" },
    { id: "comissoes", label: "Comissões", href: "/financeiro/comissoes" },
] as const;

export type AbaDoFinanceiro = (typeof ABAS_DO_FINANCEIRO)[number]["id"];

/** Filtros do painel A receber e as situações que cada um pede à API. */
export const FILTROS_DE_RECEBER = [
    { id: "abertas", label: "Em aberto" },
    { id: "vencidas", label: "Vencidas" },
    { id: "quitadas", label: "Quitadas" },
    { id: "todas", label: "Todas" },
] as const;

export type FiltroDeReceber = (typeof FILTROS_DE_RECEBER)[number]["id"];

export const STATUS_DO_FILTRO: Record<FiltroDeReceber, ReceivableStatus[] | null> = {
    abertas: ["Pending", "Overdue"],
    vencidas: ["Overdue"],
    quitadas: ["Paid"],
    todas: null,
};

/** Data sem hora (`YYYY-MM-DD`) como a tela mostra ("06/03/2027"); "—" quando não há. */
export function dataDeVencimento(iso: string | null | undefined): string {
    if (!iso) return "—";
    // Só a parte da data: `new Date("2027-03-06")` é UTC e viraria 05/03 em fuso negativo.
    const [ano, mes, dia] = iso.slice(0, 10).split("-");
    if (!ano || !mes || !dia) return "—";
    return `${dia}/${mes}/${ano}`;
}

/** "vence em 9 dias", "vence hoje", "venceu há 3 dias" — o mesmo texto do back. */
export function vencimentoDaParcela(diasDeAtraso: number | null | undefined): string {
    if (diasDeAtraso === null || diasDeAtraso === undefined) return "sem prazo";
    if (diasDeAtraso === 0) return "vence hoje";
    if (diasDeAtraso === -1) return "vence amanhã";
    if (diasDeAtraso < -1) return `vence em ${-diasDeAtraso} dias`;
    if (diasDeAtraso === 1) return "venceu ontem";
    return `venceu há ${diasDeAtraso} dias`;
}

/**
 * Urgência do vencimento para a cor do texto na lista. O nome leva "DaParcela" porque
 * `tomDoVencimento` já existe em `labels/garantia.ts` com outra assinatura (dias PARA vencer, e não
 * dias DE atraso) — e os dois arquivos são re-exportados no mesmo barril `lib/labels.ts`.
 */
export function tomDoVencimentoDaParcela(diasDeAtraso: number | null | undefined): "default" | "warning" | "error" {
    if (diasDeAtraso === null || diasDeAtraso === undefined) return "default";
    if (diasDeAtraso > 0) return "error";
    return diasDeAtraso >= -7 ? "warning" : "default";
}

/** `AAAA-MM` de hoje — o período que a tela de comissões abre. */
export function periodoAtual(hoje = new Date()): string {
    return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "dezembro de 2026" a partir de `AAAA-MM`; devolve o próprio texto se não for período. */
export function rotuloDoPeriodo(periodo: string | null | undefined): string {
    if (!periodo || periodo.length !== 7 || periodo[4] !== "-") return periodo ?? "";
    const ano = Number(periodo.slice(0, 4));
    const mes = Number(periodo.slice(5));
    if (!Number.isFinite(ano) || !Number.isFinite(mes) || mes < 1 || mes > 12) return periodo;
    return `${MESES[mes - 1]} de ${ano}`;
}

/** Últimos `quantos` períodos (`AAAA-MM`), do mais recente — alimenta o seletor de período. */
export function periodosRecentes(quantos = 12, hoje = new Date()): string[] {
    const lista: string[] = [];
    for (let i = 0; i < quantos; i++) {
        const data = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
        lista.push(`${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`);
    }
    return lista;
}

/**
 * Divide um saldo em `quantidade` parcelas que SOMAM o saldo (o centavo da sobra vai na última), com
 * vencimentos de mês em mês. É a MESMA conta do backend (`ReceivableService.MontarParcelas`): a
 * prévia na tela precisa bater com o que vai ser gravado, senão o passo Pagamento mostra 333,33 e o
 * servidor grava 333,34 na última.
 */
export function dividirEmParcelas(saldo: number, quantidade: number, primeiroVencimento: string): { vencimento: string; valor: number }[] {
    const qtd = Math.max(1, Math.min(24, Math.trunc(quantidade)));
    const centavos = Math.round(saldo * 100);
    const base = Math.floor(centavos / qtd);
    const parcelas: { vencimento: string; valor: number }[] = [];

    for (let i = 0; i < qtd; i++) {
        const ultima = i === qtd - 1;
        const valor = ultima ? centavos - base * (qtd - 1) : base;
        parcelas.push({ vencimento: somarMeses(primeiroVencimento, i), valor: valor / 100 });
    }
    return parcelas;
}

/** `YYYY-MM-DD` + n meses, sem passar por Date (fuso não entra na conta de vencimento). */
export function somarMeses(iso: string, meses: number): string {
    const [ano, mes, dia] = iso.slice(0, 10).split("-").map(Number);
    if (!ano || !mes || !dia) return iso;
    const total = ano * 12 + (mes - 1) + meses;
    const novoAno = Math.floor(total / 12);
    const novoMes = (total % 12) + 1;
    // Dia 31 em mês de 30 cai no último dia do mês, como qualquer carnê de papel faz.
    const ultimoDia = new Date(Date.UTC(novoAno, novoMes, 0)).getUTCDate();
    const novoDia = Math.min(dia, ultimoDia);
    return `${novoAno}-${String(novoMes).padStart(2, "0")}-${String(novoDia).padStart(2, "0")}`;
}

/** `YYYY-MM-DD` de hoje + n dias, no fuso local (é data de balcão, não instante). */
export function hojeMaisDias(dias = 0, hoje = new Date()): string {
    const data = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + dias);
    return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
}

/** Dias padrão do primeiro vencimento do "pagar depois" (o mesmo do backend). */
export const DIAS_PADRAO_DO_VENCIMENTO = 30;

/** Teto de parcelas de um acordo (o mesmo do backend). */
export const MAX_PARCELAS_DO_ACORDO = 24;

/** Limite do motivo de estorno/cancelamento (coluna `Notes` tem 500). */
export const MAX_MOTIVO_FINANCEIRO = 500;

// ════════════════════════════════════════════════════════════════════════════════════════════
//  CONTAS A PAGAR (FIN-05)
// ════════════════════════════════════════════════════════════════════════════════════════════

/**
 * Classe do texto do vencimento conforme a urgência. Estava solto em `pages/financeiro/receber.tsx`;
 * mudou de casa quando a tela A pagar passou a precisar do MESMO tom — duas cópias divergiriam no
 * primeiro ajuste de cor, e aí a mesma urgência teria duas aparências no mesmo módulo.
 */
export const CLASSE_DO_TOM_DE_VENCIMENTO = {
    default: "text-tertiary",
    warning: "font-medium text-warning-primary",
    error: "font-medium text-error-primary",
} as const;

export const CONTA_STATUS_LABELS: Record<PayableStatus, string> = {
    Pending: "Em aberto",
    Paid: "Paga",
    Overdue: "Vencida",
    Cancelled: "Cancelada",
};

export const CONTA_STATUS_COLORS: Record<PayableStatus, "blue" | "success" | "error" | "gray"> = {
    Pending: "blue",
    Paid: "success",
    Overdue: "error",
    Cancelled: "gray",
};

export const CONTA_ORIGEM_LABELS: Record<PayableOrigin, string> = {
    Manual: "Lançada na mão",
    Recurrence: "Conta fixa",
    PurchaseOrder: "Pedido de compra",
    Commission: "Comissão da equipe",
    Payroll: "Salário",
};

export const CONTA_FIXA_STATUS_LABELS: Record<PayableScheduleStatus, string> = {
    Active: "Ativa",
    Paused: "Pausada",
    Ended: "Encerrada",
};

export const CONTA_FIXA_STATUS_COLORS: Record<PayableScheduleStatus, "success" | "warning" | "gray"> = {
    Active: "success",
    Paused: "warning",
    Ended: "gray",
};

/**
 * A pergunta do formulário é "Com que frequência?", e a palavra "recorrência" não aparece em lugar
 * nenhum da tela: quem lança a conta de luz não pensa em recorrência, pensa em "todo mês".
 */
export const CONTA_PERIODICIDADE_LABELS: Record<PayableRecurrence, string> = {
    Weekly: "Toda semana",
    Biweekly: "A cada 15 dias",
    Monthly: "Todo mês",
    Quarterly: "A cada 3 meses",
    Semiannual: "A cada 6 meses",
    Annual: "Todo ano",
};

/** A ordem do seletor: as que uma oficina de bairro usa primeiro. */
export const CONTA_PERIODICIDADES: PayableRecurrence[] = ["Monthly", "Weekly", "Biweekly", "Quarterly", "Semiannual", "Annual"];

export const CONTA_FIM_DE_SEMANA_LABELS: Record<PayableWeekendRule, string> = {
    KeepDay: "Mantém a data",
    PreviousBusinessDay: "Antecipa para a sexta",
    NextBusinessDay: "Adia para a segunda",
};

/** Filtros do painel A pagar e as situações que cada um pede à API. */
export const FILTROS_DE_PAGAR = [
    { id: "abertas", label: "Em aberto" },
    { id: "vence_hoje", label: "Vence hoje" },
    { id: "vencidas", label: "Vencidas" },
    { id: "pagas", label: "Pagas" },
    { id: "todas", label: "Todas" },
] as const;

export type FiltroDePagar = (typeof FILTROS_DE_PAGAR)[number]["id"];

export const STATUS_DO_FILTRO_DE_PAGAR: Record<FiltroDePagar, PayableStatus[] | undefined> = {
    abertas: ["Pending", "Overdue"],
    vence_hoje: ["Pending", "Overdue"],
    vencidas: ["Overdue"],
    pagas: ["Paid"],
    todas: undefined,
};

/** Teto de repetições de uma conta fixa (o mesmo do backend). */
export const MAX_VEZES_DA_CONTA_FIXA = 60;

/** Quantos vencimentos a prévia do formulário mostra. */
export const OCORRENCIAS_NA_PREVIA = 3;

/**
 * `YYYY-MM-DD` + n dias, sem passar por `Date` local. A irmã de `somarMeses`, para a periodicidade
 * semanal e quinzenal — ali não há "dia do mês" para escorregar, é contagem de dias.
 */
export function somarDias(iso: string, dias: number): string {
    const [ano, mes, dia] = iso.slice(0, 10).split("-").map(Number);
    if (!ano || !mes || !dia) return iso;
    const d = new Date(Date.UTC(ano, mes - 1, dia + dias));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/**
 * Sábado ou domingo?
 *
 * Usa `Date.UTC` e NUNCA `new Date(iso)`: a segunda forma interpreta a string como meia-noite UTC
 * e, em fuso negativo, devolve o dia ANTERIOR — a mesma armadilha que `dataDeVencimento` já
 * documenta neste arquivo.
 */
export function caiNoFimDeSemana(iso: string): boolean {
    const [ano, mes, dia] = iso.slice(0, 10).split("-").map(Number);
    if (!ano || !mes || !dia) return false;
    const semana = new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
    return semana === 0 || semana === 6;
}

/** Desloca sábado e domingo conforme a regra. Nunca fala em "dia útil" — não há feriados aqui. */
export function ajustarFimDeSemana(iso: string, regra: PayableWeekendRule): string {
    if (regra === "KeepDay" || !caiNoFimDeSemana(iso)) return iso;

    const [ano, mes, dia] = iso.slice(0, 10).split("-").map(Number);
    const sabado = new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay() === 6;

    return regra === "PreviousBusinessDay" ? somarDias(iso, sabado ? -1 : -2) : somarDias(iso, sabado ? 2 : 1);
}

/** Quantos meses cada ciclo avança. Semanal e quinzenal não passam por aqui. */
function mesesPorCiclo(periodicidade: PayableRecurrence): number {
    if (periodicidade === "Quarterly") return 3;
    if (periodicidade === "Semiannual") return 6;
    if (periodicidade === "Annual") return 12;
    return 1;
}

/**
 * OS PRÓXIMOS VENCIMENTOS de uma conta fixa — a prévia que o formulário mostra.
 *
 * <b>Cada data sai da ÂNCORA, nunca da anterior.</b> Encadear produz 31/01 → 28/02 → 28/03, e daí
 * em diante o aluguel é todo dia 28 para sempre: o defeito nasce em janeiro e só aparece em março.
 * É o mesmo princípio que `dividirEmParcelas` já usa para o carnê, e o mesmo do backend — se os
 * dois divergirem, a prévia mente sobre o que vai ser criado.
 *
 * O ajuste de fim de semana é da OCORRÊNCIA e não vira a nova âncora, senão um deslocamento
 * arrastaria a série inteira.
 */
export function proximasOcorrencias(
    ancora: string,
    periodicidade: PayableRecurrence,
    quantidade: number,
    regraFimDeSemana: PayableWeekendRule = "KeepDay",
): string[] {
    const quantas = Math.max(0, Math.trunc(quantidade));
    const datas: string[] = [];

    for (let i = 0; i < quantas; i++) {
        const bruta =
            periodicidade === "Weekly"
                ? somarDias(ancora, 7 * i)
                : periodicidade === "Biweekly"
                  ? somarDias(ancora, 14 * i)
                  : somarMeses(ancora, mesesPorCiclo(periodicidade) * i);

        datas.push(ajustarFimDeSemana(bruta, regraFimDeSemana));
    }
    return datas;
}

/** "dia 5" / "dia 31" a partir de `YYYY-MM-DD`. */
export function rotuloDoDiaDoMes(iso: string): string {
    const dia = Number(iso.slice(8, 10));
    return Number.isFinite(dia) && dia > 0 ? `dia ${dia}` : "";
}

/** A regra numa frase, como a lista de contas fixas mostra. */
export function resumoDaContaFixa(
    periodicidade: PayableRecurrence,
    vencimento: string,
    regraFimDeSemana: PayableWeekendRule = "KeepDay",
): string {
    const quando = CONTA_PERIODICIDADE_LABELS[periodicidade];
    const dia = periodicidade === "Weekly" || periodicidade === "Biweekly" ? "" : `, ${rotuloDoDiaDoMes(vencimento)}`;

    const fds =
        regraFimDeSemana === "PreviousBusinessDay"
            ? " Sábado ou domingo antecipa para a sexta."
            : regraFimDeSemana === "NextBusinessDay"
              ? " Sábado ou domingo adia para a segunda."
              : "";

    return `${quando}${dia}.${fds}`;
}

/**
 * O dia escolhido não existe em todo mês? É aviso, nunca erro: a conta cai no último dia do mês
 * curto e VOLTA ao dia escolhido no mês seguinte.
 */
export function diaQueNaoExisteEmTodoMes(vencimento: string, periodicidade: PayableRecurrence): boolean {
    if (periodicidade === "Weekly" || periodicidade === "Biweekly") return false;
    return Number(vencimento.slice(8, 10)) >= 29;
}

/**
 * O que a linha da Equipe mostra no lugar do salário. TRÊS estados, e o do meio é o que importa:
 * salário gravado SEM conta fixa não vira nada, e a linha tem de dizer isso.
 *
 * Antes mostrava só "R$ 2.800,00", que lê como pronto — e quem definiu o salário ia procurar a
 * conta em A pagar, não achava, e não havia nada na tela explicando. Encontrado pelo dono usando.
 */
export function rotuloDoSalarioNaEquipe(salario: number | null, temContaFixa: boolean): string {
    if (!salario) return "Definir salário";
    return `${formatMoney(salario)} · ${temContaFixa ? "todo mês" : "sem conta fixa"}`;
}
