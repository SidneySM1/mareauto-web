// Card do agendamento (TELAS §3.12): hora, cliente, família + placa, serviço e avatar do mecânico.
// Dois tamanhos: `compact` para a grade da semana (coluna estreita, altura proporcional à duração) e
// completo para a lista do dia no celular. A cor da borda esquerda é a do mecânico (`CalendarColor`),
// que é como a oficina identifica "o carro do João" de longe.
import type { CSSProperties } from "react";
import { Clock, User01 } from "@untitledui/icons";
import { Badge } from "@/components/base/badges/badges";
import { HoverCard } from "@/components/shared/hover-card";
import { PlateBadge } from "@/components/shared/plate-badge";
import type { Agendamento } from "@/lib/api/agenda";
import { appointmentStatusColor, durationLabel } from "@/lib/labels/agenda";
import { cx } from "@/utils/cx";

export interface AppointmentCardProps {
    agendamento: Agendamento;
    onClick?: (agendamento: Agendamento) => void;
    /** Versão estreita da grade da semana. */
    compact?: boolean;
    /** Altura em px (a grade calcula pela duração). */
    heightPx?: number;
    className?: string;
}

export function AppointmentCard({ agendamento: a, onClick, compact, heightPx, className }: AppointmentCardProps) {
    const encerrado = a.status === "Cancelled" || a.status === "NoShow";
    const cor = a.mecanico?.cor ?? null;
    // A cor do mecânico é DADO (`AppUser.CalendarColor`), não cor de tema: vai em style, não em classe.
    const estilo: CSSProperties = {
        ...(heightPx ? { minHeight: `${heightPx}px` } : {}),
        ...(cor ? { borderLeftColor: cor, borderLeftWidth: 3 } : {}),
    };

    const card = (
        <button
            type="button"
            onClick={onClick ? () => onClick(a) : undefined}
            style={estilo}
            // O status entra no nome acessível porque o selo dele TRUNCA na coluna da semana (ver
            // abaixo) e o popover não o repete. Sem isto a situação do agendamento existiria só na
            // cor do selo, que leitor de tela não lê.
            aria-label={`${a.inicio} — ${a.cliente.nome}, ${a.motivo}. ${a.statusRotulo}`}
            className={cx(
                "group flex w-full flex-col gap-1 overflow-hidden rounded-lg border border-secondary bg-primary p-2 text-left",
                "transition hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
                // Alvo de toque confortável só no modo completo; na grade a altura vem da duração.
                compact ? "min-h-11" : "min-h-16 gap-1.5 p-3",
                encerrado && "opacity-60",
                className,
            )}
        >
            {/* O SELO TRUNCA, como todo o resto deste card — e esse é o conserto.
                Medido na coluna da semana em 390 px: "Confirmado" saía CORTADO em 47,8 px, fatiado
                no meio da palavra pelo `overflow-hidden` do card, sem reticências e sem a borda
                arredondada do lado direito. A coluna da semana tem ~85 px (`min-w-[640px]` dividido
                por sete) e a hora já come metade: nenhum selo de status cabe inteiro ali, então
                truncar é a política declarada deste arquivo, não uma desistência.
                Por que `min-w-0 truncate` e não `shrink-0`: `shrink-0` manda o selo não encolher, e
                aí quem corta é o pai, no lugar errado e sem aviso. O `Badge` é `flex` com
                `size-max`, então o `truncate` vai no `<span>` de dentro (text-overflow não
                ellipsiza item anônimo de flex) e o `min-w-0` nos dois autoriza a encolher abaixo do
                min-content. A borda arredondada fica inteira porque agora é o selo que se ajusta.
                A hora é o que identifica o card e ganha `shrink-0`: ela nunca pode ser a cortada. */}
            <span className="flex items-center gap-2">
                <span className={cx("flex shrink-0 items-center gap-1 font-semibold text-primary", compact ? "text-xs" : "text-sm")}>
                    <Clock className={cx("shrink-0 text-fg-quaternary", compact ? "size-3" : "size-3.5")} />
                    {a.inicio}
                </span>
                {!compact && <span className="text-xs text-tertiary">{durationLabel(a.minutos)}</span>}
                {/* Pedido do link à espera da recepção: o selo tem de competir com o status, porque
                    é ação pendente — alguém precisa confirmar com o cliente (AGE-06). */}
                {a.pedidoPublico && a.status === "Scheduled" && (
                    <Badge size="sm" color="warning" className="ml-auto min-w-0">
                        <span className="min-w-0 truncate">{compact ? "Pelo link" : "Pedido pelo link"}</span>
                    </Badge>
                )}
                <Badge
                    size="sm"
                    color={appointmentStatusColor(a.status)}
                    className={cx("min-w-0", !(a.pedidoPublico && a.status === "Scheduled") && "ml-auto")}
                >
                    <span className="min-w-0 truncate">{a.statusRotulo}</span>
                </Badge>
            </span>

            <span className="flex min-w-0 items-center gap-1.5">
                <span className={cx("truncate font-medium text-primary", compact ? "text-xs" : "text-sm")}>{a.cliente.nome}</span>
                {/* Card que subiu na faixa por causa do nível (NIVEIS §1.4). Sem o selo, a recepção vê
                    a ordem mudar e não sabe por quê — e ordem que muda sozinha destrói a confiança na
                    agenda. Só aparece acima de 0, ou seja, só onde houve disputa de horário. */}
                {a.prioridadeNivel > 0 && (
                    <Badge size="sm" color="brand" className="shrink-0">
                        {compact ? "Prior." : "Prioridade do nível"}
                    </Badge>
                )}
            </span>

            {a.veiculo ? (
                <span className="flex min-w-0 items-center gap-1.5">
                    <span className={cx("truncate text-tertiary", compact ? "text-xs" : "text-sm")}>
                        {a.veiculo.familia}
                        {a.veiculo.anoModelo ? ` ${a.veiculo.anoModelo}` : ""}
                    </span>
                    {a.veiculo.placa && <PlateBadge plate={a.veiculo.placa} format={a.veiculo.formatoPlaca} size="sm" />}
                </span>
            ) : (
                // Pedido do link traz o veículo nas palavras do cliente; sem isso o card diria só
                // "Sem veículo cadastrado" e a recepção teria de abrir o agendamento para saber o carro.
                <span className={cx("truncate text-tertiary", compact ? "text-xs" : "text-sm")}>{a.veiculoInformado ?? "Sem veículo cadastrado"}</span>
            )}

            {!compact && <span className="truncate text-sm text-tertiary">{a.motivo}</span>}

            <span className="flex min-w-0 items-center gap-2 text-xs text-quaternary">
                {a.baia && <span className="truncate">{a.baia.nome}</span>}
                {a.mecanico && (
                    <span className="flex min-w-0 items-center gap-1">
                        <User01 className="size-3 shrink-0" />
                        <span className="truncate">{a.mecanico.nome}</span>
                    </span>
                )}
                {a.osNumero !== null && <span className="ml-auto shrink-0 font-medium">OS #{a.osNumero}</span>}
            </span>
        </button>
    );

    // O card corta quase tudo: na coluna da semana sobram poucos caracteres por linha, e nome,
    // veículo, serviços, mecânico e observação saem todos com `truncate`. O popover mostra o que foi
    // cortado — sem substituir o detalhe completo, que continua a um clique.
    return <HoverCard conteudo={<FichaDoAgendamento agendamento={a} />}>{card}</HoverCard>;
}

/**
 * O conteúdo do popover. Mostra o que o card TRUNCA, na ordem em que a recepção precisa ao atender
 * o telefone: quem é, que carro, o que vai fazer, com quem e onde.
 *
 * Não repete o que o card já mostra inteiro (hora e status), porque popover que repete o card não
 * ensina nada — só tapa a tela.
 *
 * RESSALVA MEDIDA (13/12/2026): na coluna da SEMANA o selo de status também trunca — "Confirmado"
 * não cabe em ~85 px ao lado da hora. Hoje o status truncado sobrevive na COR do selo e no
 * `aria-label` do card. Trazer o status para esta ficha é decisão de produto (muda o que a tela
 * mostra), e está relatada em vez de decidida aqui.
 */
function FichaDoAgendamento({ agendamento: a }: { agendamento: Agendamento }) {
    const telefone = a.cliente.telefone ?? a.cliente.telefoneMascarado;

    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-0.5">
                <p className="text-sm font-semibold text-primary">{a.cliente.nome}</p>
                {telefone && <p className="text-xs text-tertiary tabular-nums">{telefone}</p>}
                {/* Agendamento só com nome e telefone: a recepção precisa saber que ainda não há
                    cliente cadastrado ANTES de procurar a ficha dele e não achar. */}
                {!a.cliente.cadastrado && <p className="text-xs text-warning-primary">Ainda não cadastrado</p>}
            </div>

            <div className="flex flex-col gap-0.5">
                {a.veiculo ? (
                    <p className="text-sm text-secondary">
                        {[a.veiculo.marca, a.veiculo.familia, a.veiculo.anoModelo].filter(Boolean).join(" ")}
                        {a.veiculo.placaFormatada ? ` · ${a.veiculo.placaFormatada}` : ""}
                    </p>
                ) : (
                    <p className="text-sm text-secondary">{a.veiculoInformado ?? "Sem veículo cadastrado"}</p>
                )}
                <p className="text-xs text-tertiary">
                    {a.inicio}–{a.fim} · {durationLabel(a.minutos)} · {a.origemRotulo}
                </p>
            </div>

            <p className="text-sm text-secondary">{a.motivo}</p>

            {a.servicos.length > 0 && (
                <div className="flex flex-col gap-0.5">
                    <p className="text-xs font-semibold text-tertiary uppercase">{a.servicos.length === 1 ? "Serviço" : "Serviços"}</p>
                    <p className="text-sm text-secondary">{a.servicos.map((s) => s.nome).join(" · ")}</p>
                </div>
            )}

            {(a.mecanico || a.baia) && <p className="text-xs text-tertiary">{[a.mecanico?.nome, a.baia?.nome].filter(Boolean).join(" · ")}</p>}

            {/* Observação é o campo que mais some no card compacto — e é onde mora o "cliente vai
                esperar" ou "trocar só se estiver gasto". */}
            {a.observacao && <p className="border-t border-secondary pt-2 text-xs text-secondary">{a.observacao}</p>}

            {a.motivoCancelamento && <p className="text-xs text-error-primary">Cancelado: {a.motivoCancelamento}</p>}
        </div>
    );
}
