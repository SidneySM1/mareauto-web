// Contas fixas (FIN-05) — as REGRAS que fabricam as contas a pagar.
//
// Rota separada e NÃO uma quarta aba: a pergunta das 9h é "o que eu pago hoje?", e uma regra não
// responde isso — ela fabrica as contas que respondem. Na mesma lista o aluguel apareceria 12 vezes
// (poluição) ou 1 vez, e aí a conta de março não existiria em lugar nenhum. "Editar" também viraria
// ambíguo: esta parcela ou a série toda?
//
// Fica como rota filha e não como aba porque cinco abas começam a cortar em 390 px, mesmo com o
// scroll horizontal que `AbasDoFinanceiro` já tem. A aba continua marcada como "A pagar": a pessoa
// não saiu dali.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, PauseCircle, Play, Repeat01, XClose } from "@untitledui/icons";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { MobileList } from "@/components/application/table/mobile-list";
import { Table, TableCard } from "@/components/application/table/table";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { RowActions } from "@/components/shared/row-actions";
import { SkeletonList } from "@/components/shared/skeleton-list";
import { Can } from "@/components/shared/role-gate";
import { AbasDoFinanceiro } from "@/components/features/financeiro/abas";
import { errorMessage } from "@/lib/api";
import { financeiroKeys } from "@/lib/api/financeiro";
import { contasAPagarApi } from "@/lib/api/financeiro-pagar";
import type { ContaFixa } from "@/lib/api/financeiro-pagar";
import { useAuth } from "@/lib/auth";
import { CONTA_FIXA_STATUS_COLORS, dataDeVencimento } from "@/lib/labels/financeiro";
import { notify } from "@/lib/notify";
import { formatMoney } from "@/utils/money";

export default function ContasFixasPage() {
    const { tenant } = useAuth();
    const queryClient = useQueryClient();

    const lista = useQuery({
        queryKey: financeiroKeys.contasFixas(tenant?.id),
        queryFn: () => contasAPagarApi.fixas(),
    });

    function aoMudar(titulo: string, descricao?: string) {
        queryClient.invalidateQueries({ queryKey: financeiroKeys.todas(tenant?.id) });
        notify.success(titulo, descricao);
    }

    const pausar = useMutation({
        mutationFn: (regra: ContaFixa) => contasAPagarApi.pausarFixa(regra.id),
        onSuccess: () => aoMudar("Conta fixa pausada", "Nenhuma conta nova vai nascer dela enquanto estiver pausada."),
        onError: (e) => notify.warning("Não deu para pausar", errorMessage(e)),
    });

    const retomar = useMutation({
        mutationFn: (regra: ContaFixa) => contasAPagarApi.retomarFixa(regra.id),
        onSuccess: () => aoMudar("Conta fixa retomada", "O período pausado não é cobrado."),
        onError: (e) => notify.warning("Não deu para retomar", errorMessage(e)),
    });

    const encerrar = useMutation({
        mutationFn: (regra: ContaFixa) => contasAPagarApi.encerrarFixa(regra.id),
        onSuccess: () => aoMudar("Conta fixa encerrada", "As contas que já existem continuam lá."),
        onError: (e) => notify.warning("Não deu para encerrar", errorMessage(e)),
    });

    const regras = lista.data ?? [];

    return (
        <div className="flex flex-col gap-6 px-4 py-6 lg:px-8">
            <header className="flex flex-col gap-3">
                <Button size="sm" color="link-gray" className="min-h-11 w-max" iconLeading={ArrowLeft} href="/financeiro/a-pagar">
                    Voltar para A pagar
                </Button>
                <div className="flex flex-col gap-1">
                    <h1 className="text-display-xs font-semibold text-primary">Contas fixas</h1>
                    <p className="text-md text-tertiary">
                        O que se repete: aluguel, contador, internet, salário. Cada uma vai criando as contas a pagar sozinha.
                    </p>
                </div>
            </header>

            <AbasDoFinanceiro atual="a-pagar" />

            {lista.isError ? (
                <ErrorState error={lista.error} onRetry={() => lista.refetch()} isRetrying={lista.isFetching} />
            ) : lista.isPending ? (
                <SkeletonList count={3} variant="row" />
            ) : regras.length === 0 ? (
                <EmptyState
                    icon={Repeat01}
                    title="Nenhuma conta fixa"
                    description="Lance uma conta em A pagar e escolha uma frequência — todo mês, toda semana — para ela voltar sozinha."
                    action={{ label: "Ir para A pagar", href: "/financeiro/a-pagar" }}
                />
            ) : (
                <TableCard.Root>
                    <MobileList
                        items={regras}
                        getKey={(r) => r.id}
                        actions={(regra) => (
                            <AcoesDaRegra
                                regra={regra}
                                aoPausar={pausar.mutate}
                                aoRetomar={retomar.mutate}
                                aoEncerrar={encerrar.mutate}
                                compacto
                            />
                        )}
                    >
                        {(regra) => (
                            <div className="flex w-full min-w-0 flex-col gap-2 py-1">
                                <div className="flex items-start justify-between gap-2">
                                    <span className="min-w-0 truncate font-medium text-primary">{regra.descricao}</span>
                                    <Badge size="sm" type="pill-color" color={CONTA_FIXA_STATUS_COLORS[regra.status]} className="shrink-0">
                                        {regra.statusRotulo}
                                    </Badge>
                                </div>
                                <span className="min-w-0 truncate text-xs text-quaternary">
                                    {[regra.favorecido, regra.categoriaRotulo].filter(Boolean).join(" · ")}
                                </span>
                                <span className="text-xl font-semibold text-primary tabular-nums">{formatMoney(regra.valor)}</span>
                                <span className="text-xs text-tertiary">{regra.resumo}</span>
                                {regra.proximoVencimento && (
                                    <span className="text-xs text-quaternary tabular-nums">
                                        Próxima: {dataDeVencimento(regra.proximoVencimento)}
                                    </span>
                                )}
                            </div>
                        )}
                    </MobileList>

                    <div className="hidden md:block">
                        <Table aria-label="Contas fixas">
                            <Table.Header>
                                <Table.Head id="conta" label="Conta" isRowHeader />
                                <Table.Head id="regra" label="Quando" className="w-full" />
                                <Table.Head id="proxima" label="Próxima" />
                                <Table.Head id="valor" label="Valor" />
                                <Table.Head id="situacao" label="Situação" />
                                <Table.Head id="acoes" label="" />
                            </Table.Header>
                            <Table.Body items={regras}>
                                {(regra: ContaFixa) => (
                                    <Table.Row id={regra.id}>
                                        <Table.Cell>
                                            <div className="flex min-w-0 flex-col">
                                                <span className="truncate font-medium text-primary">{regra.descricao}</span>
                                                <span className="truncate text-xs text-quaternary">
                                                    {[regra.favorecido, regra.categoriaRotulo].filter(Boolean).join(" · ")}
                                                </span>
                                            </div>
                                        </Table.Cell>

                                        <Table.Cell className="text-tertiary">
                                            <div className="flex min-w-0 flex-col">
                                                <span className="truncate">{regra.resumo}</span>
                                                {regra.ocorrencias && (
                                                    <span className="text-xs text-quaternary">
                                                        {regra.geradas} de {regra.ocorrencias} já geradas
                                                    </span>
                                                )}
                                            </div>
                                        </Table.Cell>

                                        <Table.Cell className="text-secondary tabular-nums">
                                            {regra.proximoVencimento ? dataDeVencimento(regra.proximoVencimento) : "—"}
                                        </Table.Cell>

                                        <Table.Cell>
                                            <span className="font-semibold text-primary tabular-nums whitespace-nowrap">
                                                {formatMoney(regra.valor)}
                                            </span>
                                        </Table.Cell>

                                        <Table.Cell>
                                            <Badge size="sm" type="pill-color" color={CONTA_FIXA_STATUS_COLORS[regra.status]}>
                                                {regra.statusRotulo}
                                            </Badge>
                                        </Table.Cell>

                                        <Table.Cell>
                                            <AcoesDaRegra
                                                regra={regra}
                                                aoPausar={pausar.mutate}
                                                aoRetomar={retomar.mutate}
                                                aoEncerrar={encerrar.mutate}
                                            />
                                        </Table.Cell>
                                    </Table.Row>
                                )}
                            </Table.Body>
                        </Table>
                    </div>
                </TableCard.Root>
            )}
        </div>
    );
}

function AcoesDaRegra({
    regra,
    aoPausar,
    aoRetomar,
    aoEncerrar,
    compacto = false,
}: {
    regra: ContaFixa;
    aoPausar: (r: ContaFixa) => void;
    aoRetomar: (r: ContaFixa) => void;
    aoEncerrar: (r: ContaFixa) => void;
    /** Celular: tudo no menu — botão em linha ao lado do cartão rouba a largura do conteúdo. */
    compacto?: boolean;
}) {
    const acoes = [
        ...(regra.status === "Active" ? [{ chave: "pausar", rotulo: "Pausar", icone: PauseCircle, onAction: () => aoPausar(regra) }] : []),
        ...(regra.status === "Paused" ? [{ chave: "retomar", rotulo: "Retomar", icone: Play, onAction: () => aoRetomar(regra) }] : []),
        ...(regra.status !== "Ended"
            ? [{ chave: "encerrar", rotulo: "Encerrar", icone: XClose, onAction: () => aoEncerrar(regra), soNoMenu: true, destrutiva: true }]
            : []),
    ];

    if (acoes.length === 0) return null;

    return (
        <Can permission="financeiro.pagar">
            <RowActions menuLabel={`Mais ações da conta fixa ${regra.descricao}`} acoes={acoes} maxInline={compacto ? 0 : 2} />
        </Can>
    );
}
