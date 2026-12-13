// Lista do dia (TELAS §3.12, 390 px): cards por horário, com as ações do card logo abaixo. No
// celular o dedo é grosso e a tela é curta, então a lista vence a grade: nada de rolagem em duas
// direções.
import { AlertTriangle, Calendar, CheckCircle, LogIn01, SlashCircle01, XCircle } from "@untitledui/icons";
import { AppointmentCard } from "@/components/features/agenda/appointment-card";
import { EmptyState } from "@/components/shared/empty-state";
import { type RowAction, RowActions } from "@/components/shared/row-actions";
import type { Agendamento, BloqueioDaAgenda, DiaDaAgenda } from "@/lib/api/agenda";
import { longDateLabel, workingHoursLabel } from "@/lib/labels/agenda";
import { cx } from "@/utils/cx";

export interface DayListProps {
    dia: DiaDaAgenda;
    onSelecionar: (agendamento: Agendamento) => void;
    onNovo?: () => void;
    /** Ações do card; cada uma recebe o agendamento. Ausente = card só abre o detalhe. */
    acoes?: {
        chegou?: (a: Agendamento) => void;
        confirmar?: (a: Agendamento) => void;
        naoCompareceu?: (a: Agendamento) => void;
        remarcar?: (a: Agendamento) => void;
        cancelar?: (a: Agendamento) => void;
    };
    /**
     * A ação em voo, para o botão DELA girar — e só o dela.
     *
     * Era um `salvando?: boolean` que desabilitava os cinco botões de TODOS os cards: confirmar um
     * agendamento congelava o dia inteiro, e quem olha vê a tela travar sem saber por causa de quê.
     * Com o par (id, ação) o giro fica onde a pessoa tocou.
     */
    emAcao?: { id: string; acao: keyof NonNullable<DayListProps["acoes"]> } | null;
    className?: string;
}

export function DayList({ dia, onSelecionar, onNovo, acoes, emAcao, className }: DayListProps) {
    const abertos = dia.agendamentos;

    return (
        <div className={cx("flex flex-col gap-3", className)}>
            <header className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-md font-semibold text-primary">{longDateLabel(dia.data)}</h2>
                <p className="text-sm text-tertiary">
                    {workingHoursLabel(dia.horario.abre, dia.horario.fecha, dia.horario.fechado)}
                    {dia.horario.almocoInicio && dia.horario.almocoFim ? ` · almoço ${dia.horario.almocoInicio}–${dia.horario.almocoFim}` : ""}
                </p>
            </header>

            {dia.bloqueios.length > 0 && (
                <ul className="flex flex-col gap-2">
                    {dia.bloqueios.map((b) => (
                        <li key={`${b.id}-${b.inicio}`}>
                            <BloqueioLinha bloqueio={b} />
                        </li>
                    ))}
                </ul>
            )}

            {abertos.length === 0 ? (
                <EmptyState
                    compact
                    icon={Calendar}
                    title="Nenhum agendamento neste dia"
                    description="Marque um horário ou escolha outro dia nos chips acima."
                    action={onNovo ? { label: "Agendar", onClick: onNovo } : undefined}
                />
            ) : (
                <ul className="flex flex-col gap-3">
                    {abertos.map((a) => (
                        <li key={a.id} className="flex flex-col gap-2 rounded-xl border border-secondary bg-primary p-1">
                            <AppointmentCard agendamento={a} onClick={onSelecionar} className="border-0" />
                            {acoes && <AcoesDoCard agendamento={a} acoes={acoes} emAcao={emAcao} />}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function BloqueioLinha({ bloqueio }: { bloqueio: BloqueioDaAgenda }) {
    const alvo = bloqueio.oficinaToda ? "Oficina toda" : (bloqueio.baiaNome ?? bloqueio.mecanicoNome ?? "Recurso");

    return (
        <div className="flex items-start gap-2 rounded-lg border border-secondary bg-secondary px-3 py-2">
            <SlashCircle01 className="mt-0.5 size-4 shrink-0 text-fg-quaternary" />
            <div className="min-w-0">
                <p className="truncate text-sm font-medium text-primary">{bloqueio.motivo}</p>
                <p className="text-xs text-tertiary">
                    {bloqueio.inicio}–{bloqueio.fim} · {alvo}
                    {bloqueio.recorrente ? " · repete" : ""}
                </p>
            </div>
        </div>
    );
}

function AcoesDoCard({
    agendamento: a,
    acoes,
    emAcao,
}: {
    agendamento: Agendamento;
    acoes: NonNullable<DayListProps["acoes"]>;
    emAcao?: DayListProps["emAcao"];
}) {
    const encerrado = a.status === "Cancelled" || a.status === "NoShow" || a.status === "Arrived";
    if (encerrado) {
        return (
            <p className="px-2 pb-1 text-xs text-tertiary">
                {a.status === "Arrived"
                    ? a.osNumero !== null
                        ? `Cliente recebido na OS #${a.osNumero}.`
                        : "Cliente recebido."
                    : a.motivoCancelamento
                      ? `Encerrado: ${a.motivoCancelamento}.`
                      : "Encerrado."}
            </p>
        );
    }

    // DUAS AÇÕES E UM MENU, como toda linha e todo card do sistema (`RowActions`).
    //
    // Eram CINCO botões soltos, em quatro cores diferentes — `primary`, `secondary`, `tertiary` e
    // `link-destructive` — embrulhando em duas ou três fileiras em 390 px. Dois problemas, e o
    // segundo é o grave:
    //   1. os quatro primeiros saíam com 36 px de altura (`size="sm"` cru), apesar do comentário
    //      que prometia 44 px aqui mesmo. O `min-h-11` vem do `RowActions` agora;
    //   2. "Cancelar" ficava na mesma fileira que "Chegou", a um polegar de distância. Cancelar
    //      avisa o cliente e encerra o horário; receber abre OS. Ter as duas lado a lado numa tela
    //      que se usa em pé, com a mão suja, é desenho pedindo o erro.
    //
    // "Não compareceu" vai para o menu por motivo parecido: é um julgamento sobre o cliente, é o
    // OPOSTO de "Chegou" e não se desfaz. Botão de significado contrário não fica colado no outro.
    const ocupada = (qual: keyof NonNullable<DayListProps["acoes"]>) => emAcao?.id === a.id && emAcao.acao === qual;

    const lista: RowAction[] = [
        // A ordem é a prioridade: a linha leva as duas primeiras que existirem. "Chegou" é a ação
        // do momento — o cliente está na porta — e é a única `principal` do card.
        ...(acoes.chegou && a.podeDarEntrada
            ? [{ chave: "chegou", rotulo: "Chegou", icone: LogIn01, principal: true, isLoading: ocupada("chegou"), onAction: () => acoes.chegou!(a) }]
            : []),
        ...(acoes.confirmar && a.status === "Scheduled"
            ? [{ chave: "confirmar", rotulo: "Confirmar", icone: CheckCircle, isLoading: ocupada("confirmar"), onAction: () => acoes.confirmar!(a) }]
            : []),
        ...(acoes.remarcar ? [{ chave: "remarcar", rotulo: "Remarcar", icone: Calendar, onAction: () => acoes.remarcar!(a) }] : []),
        ...(acoes.naoCompareceu
            ? [{ chave: "naoCompareceu", rotulo: "Não compareceu", icone: AlertTriangle, soNoMenu: true, onAction: () => acoes.naoCompareceu!(a) }]
            : []),
        ...(acoes.cancelar ? [{ chave: "cancelar", rotulo: "Cancelar", icone: XCircle, destrutiva: true, onAction: () => acoes.cancelar!(a) }] : []),
    ];

    return <RowActions className="px-1 pb-1" menuLabel={`Mais ações do agendamento de ${a.cliente.nome}`} acoes={lista} />;
}
