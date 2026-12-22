// A pagar (FIN-05) — TELAS §3.20.
//
// A pergunta das 9h da manhã é "o que eu pago hoje?", e os três KPIs respondem nessa ordem: vence
// hoje, atrasado, e o que vem na semana. "Pago no mês" ficou de fora de propósito: é número de dono
// olhando resultado, não de quem vai pagar — e no mês do Hoje ele já existe.
//
// A CONTAGEM DO RODAPÉ TRAZ A SOMA, diferente da tela A receber: quem paga conta soma antes de
// decidir o que cabe no caixa de hoje.
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { AlertCircle, BankNote01, CalendarCheck01, Clock, Plus, Repeat01, SearchLg, Wallet02 } from "@untitledui/icons";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Select } from "@/components/base/select/select";
import { MobileList } from "@/components/application/table/mobile-list";
import { PaginationCardDefault } from "@/components/application/pagination/pagination";
import { Table, TableCard } from "@/components/application/table/table";
import { EmptyState, NoResults } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FilterBar } from "@/components/shared/filter-bar";
import { KpiStrip } from "@/components/shared/kpi-strip";
import type { KpiItem } from "@/components/shared/kpi-strip";
import { RowActions } from "@/components/shared/row-actions";
import { SkeletonList } from "@/components/shared/skeleton-list";
import { Can } from "@/components/shared/role-gate";
import { ContaSheet } from "@/components/features/financeiro/conta-sheet";
import { PagarSheet } from "@/components/features/financeiro/pagar-sheet";
import { SeloDeOrigem } from "@/components/features/financeiro/selo-de-origem";
import { AbasDoFinanceiro } from "@/components/features/financeiro/abas";
import { errorMessage } from "@/lib/api";
import { financeiroKeys } from "@/lib/api/financeiro";
import { contasAPagarApi } from "@/lib/api/financeiro-pagar";
import type { APagarFiltro, ContaAPagar } from "@/lib/api/financeiro-pagar";
import { useAuth } from "@/lib/auth";
import {
    CLASSE_DO_TOM_DE_VENCIMENTO,
    CONTA_STATUS_COLORS,
    FILTROS_DE_PAGAR,
    STATUS_DO_FILTRO_DE_PAGAR,
    dataDeVencimento,
    hojeMaisDias,
    tomDoVencimentoDaParcela,
    type FiltroDePagar,
} from "@/lib/labels/financeiro";
import { notify } from "@/lib/notify";
import { keepWithin } from "@/lib/query";
import { cx } from "@/utils/cx";
import { formatMoney } from "@/utils/money";

const TAMANHO_PAGINA = 20;

export default function APagarPage() {
    const { tenant } = useAuth();
    const queryClient = useQueryClient();
    const [params, setParams] = useSearchParams();

    // Situação e categoria vão para a URL: são o destino do deep link do sino e dos KPIs, e o link
    // que uma pessoa manda para a outra. A busca fica local — é exploração, não endereço.
    const filtro = (params.get("filtro") as FiltroDePagar | null) ?? "abertas";
    const categoria = params.get("categoria") ?? "";
    const [busca, setBusca] = useState("");
    const [pagina, setPagina] = useState(1);
    const [emPagamento, setEmPagamento] = useState<ContaAPagar | null>(null);
    const [emEdicao, setEmEdicao] = useState<ContaAPagar | null>(null);
    const [lancando, setLancando] = useState(false);

    const consulta = useMemo<APagarFiltro>(
        () => ({
            status: STATUS_DO_FILTRO_DE_PAGAR[filtro] ?? null,
            // "Vence hoje" é o mesmo recorte das abertas, cortado pela data.
            venceAte: filtro === "vence_hoje" ? hojeMaisDias(0) : null,
            categoriaId: categoria || null,
            q: busca.trim() || undefined,
            page: pagina,
            pageSize: TAMANHO_PAGINA,
        }),
        [filtro, categoria, busca, pagina],
    );

    useEffect(() => setPagina(1), [filtro, categoria, busca]);

    const lista = useQuery({
        queryKey: financeiroKeys.aPagar(tenant?.id, consulta),
        queryFn: () => contasAPagarApi.listar(consulta),
        placeholderData: keepWithin(tenant?.id ?? null),
    });

    const categorias = useQuery({
        queryKey: financeiroKeys.categoriasDeDespesa(tenant?.id),
        queryFn: () => contasAPagarApi.categorias(),
        staleTime: 5 * 60_000,
    });

    const cancelar = useMutation({
        mutationFn: (conta: ContaAPagar) => contasAPagarApi.cancelar(conta.id, "Cancelada na lista", conta.rowVersion),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: financeiroKeys.todas(tenant?.id) });
            notify.success("Conta cancelada");
        },
        onError: (e) => notify.warning("Não deu para cancelar", errorMessage(e)),
    });

    const dados = lista.data;
    const itens = dados?.items ?? [];
    const total = dados?.total ?? 0;
    const temFiltro = filtro !== "abertas" || !!categoria || busca.trim().length > 0;

    const kpis: KpiItem[] = [
        {
            key: "vence_hoje",
            label: "Vence hoje",
            value: formatMoney(dados?.totalVenceHoje ?? 0),
            hint: dados?.venceHoje ? `${dados.venceHoje} conta(s)` : "Nada para hoje",
            icon: Clock,
            tone: dados?.venceHoje ? "warning" : "default",
            href: "/financeiro/a-pagar?filtro=vence_hoje",
        },
        {
            key: "vencidas",
            label: "Vencidas",
            value: formatMoney(dados?.totalVencido ?? 0),
            hint: dados?.vencidas ? `${dados.vencidas} conta(s)` : "Nada em atraso",
            icon: AlertCircle,
            tone: dados?.vencidas ? "error" : "success",
            href: "/financeiro/a-pagar?filtro=vencidas",
        },
        {
            key: "proximos",
            label: "Próximos 7 dias",
            value: formatMoney(dados?.totalProximos7 ?? 0),
            hint: "Para programar o caixa",
            icon: CalendarCheck01,
        },
    ];

    function trocarFiltro(novo: string) {
        setParams(
            (atual) => {
                const p = new URLSearchParams(atual);
                if (novo === "abertas") p.delete("filtro");
                else p.set("filtro", novo);
                return p;
            },
            { replace: true },
        );
    }

    function trocarCategoria(nova: string) {
        setParams(
            (atual) => {
                const p = new URLSearchParams(atual);
                if (!nova || nova === "todas") p.delete("categoria");
                else p.set("categoria", nova);
                return p;
            },
            { replace: true },
        );
    }

    function limparTudo() {
        setBusca("");
        setParams({}, { replace: true });
    }

    return (
        <div className="flex flex-col gap-6 px-4 py-6 lg:px-8">
            <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-col gap-1">
                    <h1 className="text-display-xs font-semibold text-primary">A pagar</h1>
                    <p className="text-md text-tertiary">
                        O que a oficina deve: fornecedor, aluguel, imposto. O que nasce de um pedido recebido entra sozinho.
                    </p>
                </div>

                <Can permission="financeiro.pagar">
                    <div className="flex shrink-0 flex-wrap gap-2">
                        <Button size="md" color="secondary" className="min-h-11" iconLeading={Repeat01} href="/financeiro/contas-fixas">
                            Contas fixas
                        </Button>
                        <Button size="md" className="min-h-11" iconLeading={Plus} onClick={() => setLancando(true)}>
                            Nova conta
                        </Button>
                    </div>
                </Can>
            </header>

            <AbasDoFinanceiro atual="a-pagar" />

            <KpiStrip items={kpis} isLoading={lista.isPending} columns={3} />

            <FilterBar
                aria-label="Situação das contas"
                options={FILTROS_DE_PAGAR.map((f) => ({ id: f.id, label: f.label }))}
                value={filtro}
                onChange={trocarFiltro}
            >
                <Input
                    aria-label="Buscar por conta ou favorecido"
                    placeholder="Buscar conta ou favorecido"
                    icon={SearchLg}
                    size="sm"
                    value={busca}
                    onChange={setBusca}
                    className="w-full sm:w-64"
                />
                <Select
                    label="Categoria"
                    hideLabel
                    options={[
                        { id: "todas", label: "Todas as categorias" },
                        ...(categorias.data ?? []).filter((c) => c.ativa).map((c) => ({ id: c.id, label: c.nome })),
                    ]}
                    value={categoria || "todas"}
                    onChange={(v) => trocarCategoria(String(v ?? ""))}
                    size="sm"
                    className="w-full sm:w-52"
                />
            </FilterBar>

            {lista.isError ? (
                <ErrorState error={lista.error} onRetry={() => lista.refetch()} isRetrying={lista.isFetching} />
            ) : lista.isPending ? (
                <SkeletonList count={4} variant="row" />
            ) : itens.length === 0 && temFiltro ? (
                <NoResults description="Nenhuma conta com estes filtros." onClear={limparTudo} />
            ) : itens.length === 0 ? (
                <EmptyState
                    icon={BankNote01}
                    title="Nenhuma conta a pagar"
                    description="Lance aqui o que a oficina paga: aluguel, energia, fornecedor, imposto. O que nasce de um pedido de compra recebido entra sozinho."
                    action={{ label: "Nova conta", icon: Plus, onClick: () => setLancando(true) }}
                    secondary={{ label: "Contas fixas", href: "/financeiro/contas-fixas" }}
                />
            ) : (
                <TableCard.Root>
                    <MobileList
                        items={itens}
                        getKey={(c) => c.id}
                        // `compacto`: no celular as ações ficam AO LADO do cartão, e botão em linha
                        // ali rouba a largura do que importa — medido em 390 px, os dois botões
                        // comiam 265 dos 358 px e o cartão sobrava com 53. Tudo vai para o menu; o
                        // "Pagar" continua dentro do cartão, onde o polegar alcança.
                        actions={(conta) => (
                            <AcoesDaConta conta={conta} aoPagar={setEmPagamento} aoEditar={setEmEdicao} aoCancelar={cancelar.mutate} compacto />
                        )}
                    >
                        {(conta) => <ContaCard conta={conta} aoPagar={() => setEmPagamento(conta)} />}
                    </MobileList>

                    <div className="hidden md:block">
                        <Table aria-label="Contas a pagar">
                            <Table.Header>
                                <Table.Head id="conta" label="Conta" isRowHeader />
                                <Table.Head id="categoria" label="Categoria" />
                                <Table.Head id="vencimento" label="Vencimento" className="w-full" />
                                <Table.Head id="valor" label="Valor" />
                                <Table.Head id="situacao" label="Situação" />
                                <Table.Head id="acoes" label="" />
                            </Table.Header>
                            <Table.Body items={itens}>
                                {(conta: ContaAPagar) => (
                                    <Table.Row id={conta.id}>
                                        <Table.Cell>
                                            <div className="flex min-w-0 flex-col">
                                                <span className="truncate font-medium text-primary">{conta.descricao}</span>
                                                {/* O favorecido aparece SEMPRE, inclusive nas automáticas: "quem recebe" é o
                                                    dado mais útil da linha, e trocá-lo pelo selo tirava da tela justamente
                                                    o que a pessoa procura ao conferir o que vai pagar. */}
                                                <span className="truncate text-xs text-quaternary">{conta.favorecido ?? "—"}</span>
                                                {conta.origem !== "Manual" && <SeloDeOrigem conta={conta} />}
                                            </div>
                                        </Table.Cell>

                                        <Table.Cell className="text-tertiary">
                                            <div className="flex min-w-0 flex-col">
                                                <span className="truncate">{conta.categoriaRotulo}</span>
                                                {conta.recorrenciaRotulo && (
                                                    <span className="truncate text-xs text-quaternary">{conta.recorrenciaRotulo}</span>
                                                )}
                                            </div>
                                        </Table.Cell>

                                        <Table.Cell>
                                            <div className="flex flex-col">
                                                <span className="text-secondary tabular-nums">{dataDeVencimento(conta.vencimento)}</span>
                                                <span className={cx("text-xs", CLASSE_DO_TOM_DE_VENCIMENTO[tomDoVencimentoDaParcela(conta.diasDeAtraso)])}>
                                                    {conta.vencimentoRotulo}
                                                </span>
                                            </div>
                                        </Table.Cell>

                                        <Table.Cell>
                                            <div className="flex flex-col">
                                                <span className="font-semibold text-primary tabular-nums whitespace-nowrap">
                                                    {formatMoney(conta.saldo > 0 ? conta.saldo : conta.valor)}
                                                </span>
                                                {conta.pago > 0 && conta.saldo > 0 && (
                                                    <span className="text-xs text-quaternary tabular-nums">de {formatMoney(conta.valor)}</span>
                                                )}
                                            </div>
                                        </Table.Cell>

                                        <Table.Cell>
                                            <Badge size="sm" type="pill-color" color={CONTA_STATUS_COLORS[conta.status]}>
                                                {conta.statusRotulo}
                                            </Badge>
                                        </Table.Cell>

                                        <Table.Cell>
                                            <AcoesDaConta conta={conta} aoPagar={setEmPagamento} aoEditar={setEmEdicao} aoCancelar={cancelar.mutate} />
                                        </Table.Cell>
                                    </Table.Row>
                                )}
                            </Table.Body>
                        </Table>
                    </div>

                    <PaginationCardDefault
                        page={pagina}
                        total={Math.max(1, Math.ceil(total / TAMANHO_PAGINA))}
                        onPageChange={setPagina}
                    />
                </TableCard.Root>
            )}

            <p className="text-sm text-tertiary" aria-live="polite">
                {total === 1 ? "1 conta" : `${total.toLocaleString("pt-BR")} contas`}
                {" · "}
                {formatMoney(dados?.totalEmAberto ?? 0)} em aberto
                {lista.isFetching && " · atualizando…"}
            </p>

            <PagarSheet conta={emPagamento} open={!!emPagamento} onClose={() => setEmPagamento(null)} />
            <ContaSheet conta={emEdicao} open={!!emEdicao} onClose={() => setEmEdicao(null)} />
            <ContaSheet conta={null} open={lancando} onClose={() => setLancando(false)} />
        </div>
    );
}

/**
 * O cartão de 390 px. A regra que ele cumpre: NUNCA data, valor e situação na mesma faixa — em 358
 * px úteis os três brigam, e o que some é sempre o valor, que é o que decide.
 */
function ContaCard({ conta, aoPagar }: { conta: ContaAPagar; aoPagar: () => void }) {
    return (
        // `w-full` e não só `min-w-0`: o `MobileList` põe o cartão numa LINHA flex com as ações do
        // lado, e um filho que só pode encolher encolhe mesmo — medido em 390 px, o cartão caía
        // para 53 px e o valor, o selo e o botão saíam todos pela direita.
        <div className="flex w-full min-w-0 flex-col gap-2 py-1">
            <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 truncate font-medium text-primary">{conta.descricao}</span>
                <Badge size="sm" type="pill-color" color={CONTA_STATUS_COLORS[conta.status]} className="shrink-0">
                    {conta.statusRotulo}
                </Badge>
            </div>

            <span className="min-w-0 truncate text-xs text-quaternary">
                {[conta.favorecido, conta.recorrenciaRotulo].filter(Boolean).join(" · ") || conta.categoriaRotulo}
            </span>
            {conta.origem !== "Manual" && <SeloDeOrigem conta={conta} />}

            <div className="flex flex-col">
                <span className="text-xl font-semibold text-primary tabular-nums">
                    {formatMoney(conta.saldo > 0 ? conta.saldo : conta.valor)}
                </span>
                <span className={cx("text-xs", CLASSE_DO_TOM_DE_VENCIMENTO[tomDoVencimentoDaParcela(conta.diasDeAtraso)])}>
                    {dataDeVencimento(conta.vencimento)} · {conta.vencimentoRotulo}
                </span>
            </div>

            {conta.saldo > 0 && conta.status !== "Cancelled" && (
                <Can permission="financeiro.pagar">
                    <Button size="md" color="secondary" className="min-h-11 w-full" iconLeading={Wallet02} onClick={aoPagar}>
                        Pagar
                    </Button>
                </Can>
            )}
        </div>
    );
}

function AcoesDaConta({
    conta,
    aoPagar,
    aoEditar,
    aoCancelar,
    compacto = false,
}: {
    conta: ContaAPagar;
    aoPagar: (c: ContaAPagar) => void;
    aoEditar: (c: ContaAPagar) => void;
    aoCancelar: (c: ContaAPagar) => void;
    /** Celular: nada em linha, tudo no menu — e sem "Pagar", que já é botão dentro do cartão. */
    compacto?: boolean;
}) {
    // `RowActions` não tem "escondida": a lista chega pronta. Spread condicional é como o resto
    // da base monta isso, e deixa claro na leitura o que aparece e quando.
    const acoes = [
        ...(!compacto && conta.saldo > 0 && conta.status !== "Cancelled"
            ? [{ chave: "pagar", rotulo: "Pagar", icone: Wallet02, onAction: () => aoPagar(conta) }]
            : []),
        ...(conta.podeEditar ? [{ chave: "editar", rotulo: "Editar conta", onAction: () => aoEditar(conta) }] : []),
        ...(conta.origemLink
            ? [
                  {
                      chave: "origem",
                      rotulo: conta.origemDescricao ? `Abrir ${conta.origemDescricao.toLowerCase()}` : "Abrir a origem",
                      href: conta.origemLink,
                      soNoMenu: true,
                  },
              ]
            : []),
        ...(conta.podeCancelar
            ? [{ chave: "cancelar", rotulo: "Cancelar conta", onAction: () => aoCancelar(conta), soNoMenu: true, destrutiva: true }]
            : []),
    ];

    if (acoes.length === 0) return null;

    return (
        <Can permission="financeiro.pagar">
            <RowActions menuLabel={`Mais ações da conta ${conta.descricao}`} acoes={acoes} maxInline={compacto ? 0 : 2} />
        </Can>
    );
}
