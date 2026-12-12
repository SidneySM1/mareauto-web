// Aba "Radar" da ficha do veículo (/veiculos/:id). O histórico de tudo que o Radar já sugeriu
// para AQUELE carro — na fila, enviado, recusado, expirado.
//
// POR QUE ESTE COMPONENTE MORA NO MÓDULO `radar` E NÃO EM `veiculos`: o assunto é do Radar, e é
// ele quem sabe o que um estado significa e como se chama na tela. A ficha só monta o slot, do
// mesmo jeito que faria com o plano preventivo do módulo `manutencao`.
//
// Até 12/12/2026 a aba era um `EmptyState` fixo com o texto "aparece aqui quando o módulo Radar
// estiver ligado" — e continuava dizendo isso com o módulo ligado e o veículo tendo sugestão viva
// na fila. Não havia defeito a corrigir: havia uma promessa que ninguém tinha cumprido.
import { useQuery } from "@tanstack/react-query";
import { Target04 } from "@untitledui/icons";
import { Badge } from "@/components/base/badges/badges";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { SkeletonCard } from "@/components/shared/skeleton-card";
import { type SugestaoAnterior, radarApi, radarKeys } from "@/lib/api/radar";
import { useAuth } from "@/lib/auth";
import { radarPriorityLabel } from "@/lib/labels/base";
import { NOT_APPLICABLE_REASON_LABELS, RADAR_PRIORITY_COLORS, radarStatusLabel } from "@/lib/labels/radar";

/** Mesma formatação curta que o painel lateral do deck usa. */
function dataBr(iso: string | null | undefined) {
    if (!iso) return "—";
    const [ano, mes, dia] = iso.slice(0, 10).split("-");
    return dia && mes && ano ? `${dia}/${mes}/${ano}` : "—";
}

/** Estados que ainda estão na fila — ganham destaque, porque são os que alguém pode agir agora. */
const VIVOS = new Set(["Queued", "Snoozed"]);

export function VehicleRadarTab({ veiculoId }: { veiculoId: string }) {
    const { tenant } = useAuth();

    const sugestoes = useQuery({
        queryKey: radarKeys.doVeiculo(tenant?.id, veiculoId),
        queryFn: () => radarApi.doVeiculo(veiculoId),
    });

    if (sugestoes.isLoading) return <SkeletonCard lines={3} />;
    if (sugestoes.isError) return <ErrorState error={sugestoes.error} onRetry={() => sugestoes.refetch()} isRetrying={sugestoes.isFetching} compact />;

    const lista = sugestoes.data ?? [];
    if (lista.length === 0) {
        return (
            <EmptyState
                compact
                icon={Target04}
                title="Nada do Radar para este veículo"
                description="Quando o Radar sugerir uma manutenção para este carro, o histórico aparece aqui."
            />
        );
    }

    return (
        <ul className="flex flex-col gap-2">
            {lista.map((s) => (
                <ItemDoRadar key={s.id} sugestao={s} />
            ))}
        </ul>
    );
}

function ItemDoRadar({ sugestao }: { sugestao: SugestaoAnterior }) {
    const vivo = VIVOS.has(sugestao.status);

    return (
        <li className="flex flex-col gap-1.5 rounded-xl border border-secondary bg-primary p-3">
            <div className="flex flex-wrap items-center gap-1.5">
                <Badge size="sm" color={RADAR_PRIORITY_COLORS[sugestao.prioridade]}>
                    {radarPriorityLabel(sugestao.prioridade)}
                </Badge>
                <Badge size="sm" color={vivo ? "brand" : "gray"}>
                    {radarStatusLabel(sugestao.status)}
                </Badge>
                {/* O motivo do "não se aplica" é a informação mais útil da lista inteira: evita
                    que alguém sugira de novo o que o cliente já recusou e por quê. */}
                {sugestao.motivo && (
                    <Badge size="sm" color="gray">
                        {NOT_APPLICABLE_REASON_LABELS[sugestao.motivo] ?? sugestao.motivo}
                    </Badge>
                )}
            </div>

            <p className="text-sm font-medium text-primary">{sugestao.headline}</p>

            <p className="text-xs text-tertiary">
                Gerada em {dataBr(sugestao.geradaEm)}
                {sugestao.decididaEm && ` · decidida em ${dataBr(sugestao.decididaEm)}`}
            </p>
        </li>
    );
}
