// /patio · O "Meu dia" do mecânico (TELAS §3.3; EXE-01).
//
// Esta é a tela mais física do sistema: o mecânico está de pé, de luva, com o celular numa bancada
// suja, e precisa decidir em um toque. Tudo aqui vem dessa restrição:
//   · um card por carro, pouca informação, texto grande;
//   · UM botão primário de 56 px, e QUAL botão é decisão do servidor (API §9 `acaoPrimaria`) — a tela
//     nunca oferece uma ação que o servidor vai recusar;
//   · filtro segmentado Hoje | Todas | Aguardando peças, e nada mais;
//   · gerente/dono/recepção veem o pátio inteiro (`execucao.patio_geral`), e aí a carga de cada
//     mecânico É o filtro: um chip por pessoa, com a cor da agenda e quantos carros estão com ela
//     (`CargaDeMecanicos`). Era uma linha de texto solta embaixo de um `Select` com os mesmos nomes.
//
// O relógio é SEMPRE o do servidor (RN-21): o card recebe `inicioEm` e conta a partir dele.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Package, RefreshCw01, Tool02, UserCheck01 } from "@untitledui/icons";
import { useNavigate } from "react-router";
import { ConfirmModal } from "@/components/application/modals/confirm-modal";
import { Button } from "@/components/base/buttons/button";
import { CargaDeMecanicos } from "@/components/features/execucao/carga-de-mecanicos";
import { PartRequestSheet } from "@/components/features/execucao/part-request-sheet";
import { PatioCard } from "@/components/features/execucao/patio-card";
import { PauseReasonSheet } from "@/components/features/execucao/pause-reason-sheet";
import { BottomSheet } from "@/components/shared/bottom-sheet";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FilterBar } from "@/components/shared/filter-bar";
import { SkeletonCard } from "@/components/shared/skeleton-card";
import { ApiError, errorMessage } from "@/lib/api";
import { type AcaoPatio, type PatioCard as PatioCardDados, type PatioFiltro, execucaoApi, execucaoKeys } from "@/lib/api/execucao";
import { osApi } from "@/lib/api/os";
import { useAuth } from "@/lib/auth";
import { PATIO_EMPTY_LABELS, PATIO_FILTER_LABELS, precisaAssumir } from "@/lib/labels/execucao";
import { notify } from "@/lib/notify";
import { cx } from "@/utils/cx";

const FILTROS: PatioFiltro[] = ["hoje", "todas", "aguardando_pecas"];

// O card ficou mais alto (a foto virou banner de verdade, e não uma fatia de 112 px), então a grade
// precisa das colunas que a largura permitir: duas já a partir de `md` e três em telas muito largas.
// Com duas colunas num monitor de 1600 px sobravam dois cards gordos e muito rolar para achar um
// carro — e rolar é o custo que esta tela tenta não ter.
const GRADE = "grid gap-4 md:grid-cols-2 2xl:grid-cols-3";

export default function PatioPage() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { tenant, user, can } = useAuth();

    const [filtro, setFiltro] = useState<PatioFiltro>("hoje");
    const [mecanicoId, setMecanicoId] = useState<string | null>(null);
    const [pausando, setPausando] = useState<PatioCardDados | null>(null);
    /** Pedido de assumir a OS de outra pessoa, esperando o sim. */
    const [assumindo, setAssumindo] = useState<{ card: PatioCardDados; acao: AcaoPatio; de: string } | null>(null);
    const [pedindoPeca, setPedindoPeca] = useState<PatioCardDados | null>(null);
    /** OS cujo responsável está sendo trocado pelo menu do card. */
    const [atribuindo, setAtribuindo] = useState<PatioCardDados | null>(null);
    const [osEmAcao, setOsEmAcao] = useState<string | null>(null);

    const patioGeral = can("execucao.patio_geral");
    // Trocar o responsável é `os.atribuir` (dono, gerente, recepção e comercial). O `patioGeral`
    // entra junto porque é ele que traz as `cargas` — sem a lista de mecânicos não há o que
    // escolher, e um menu que abre vazio é pior que um menu que não existe.
    const podeAtribuir = can("os.atribuir") && patioGeral;
    // Recepção vê o pátio, mas não aponta tempo: para ela a tela é leitura (TELAS §3.3).
    const podeAgir = can("execucao.apontar");

    const consulta = useQuery({
        queryKey: execucaoKeys.patio(tenant?.id, filtro, mecanicoId),
        queryFn: () => execucaoApi.patio(filtro, mecanicoId),
        // O pátio muda enquanto a tela está aberta (outro mecânico inicia, o estoque entrega peça).
        refetchInterval: 60_000,
    });

    const cards = consulta.data?.itens ?? [];
    // `cargas` já traz TODO mecânico ativo com a contagem do pátio inteiro (PatioService.CargasAsync
    // não olha o filtro). Era por isso que a tela também buscava a lista de equipe só para montar um
    // `Select` de mecânico: a mesma informação, numa segunda chamada HTTP. Saiu.
    const cargas = consulta.data?.cargas ?? [];

    async function recarregar() {
        await queryClient.invalidateQueries({ queryKey: execucaoKeys.todas(tenant?.id) });
    }

    const acao = useMutation({
        mutationFn: async ({ card, acao, assumir }: { card: PatioCardDados; acao: AcaoPatio; assumir?: boolean }) => {
            if (acao === "iniciar") return { tipo: acao, dados: await execucaoApi.iniciar(card.os.id, { assumir }) };
            if (acao === "retomar") return { tipo: acao, dados: await execucaoApi.retomar(card.os.id, { assumir }) };
            if (acao === "marcar_pronto") return { tipo: acao, dados: await execucaoApi.marcarPronto(card.os.id) };
            return { tipo: acao, dados: null };
        },
        onMutate: ({ card }) => setOsEmAcao(card.os.id),
        onSettled: () => setOsEmAcao(null),
        onSuccess: async (resultado, { card }) => {
            if (resultado.tipo === "iniciar" || resultado.tipo === "retomar") {
                const dados = resultado.dados as Awaited<ReturnType<typeof execucaoApi.iniciar>>;
                if (dados.fechouAnterior?.osNumero) {
                    notify.warning(`Cronômetro da OS #${dados.fechouAnterior.osNumero} foi parado`, "Só é possível ter um serviço em andamento por vez.");
                }
                notify.success(`Serviço iniciado · OS #${card.os.numero}`);
            } else if (resultado.tipo === "marcar_pronto") {
                notify.success(`OS #${card.os.numero} marcada como pronta`, "A recepção e o cliente foram avisados.");
            }
            await recarregar();
        },
        onError: (error, { card }) => {
            const motivos = error instanceof ApiError ? (error.data?.motivos as string[] | undefined) : undefined;
            notify.warning(`Não deu para concluir na OS #${card.os.numero}`, motivos?.length ? motivos[0] : errorMessage(error, "Tente de novo."));
        },
    });

    const atribuir = useMutation({
        mutationFn: ({ osId, mecanicoId }: { osId: string; mecanicoId: string }) => osApi.atribuir(osId, { mecanicoId }),
        onSuccess: async (_r, { mecanicoId }) => {
            const nome = cargas.find((c) => c.mecanicoId === mecanicoId)?.nome;
            notify.success(nome ? `OS agora é de ${nome}` : "Responsável trocado");
            setAtribuindo(null);
            await recarregar();
        },
        onError: (erro) => notify.warning("Não deu para trocar o responsável", errorMessage(erro, "Tente de novo.")),
    });

    function executar(card: PatioCardDados, qual: AcaoPatio) {
        if (qual === "pausar") {
            setPausando(card);
            return;
        }
        if (qual === "ver") {
            navigate(`/os/${card.os.id}?aba=execucao`);
            return;
        }
        // COMEÇAR O CARRO DE OUTRA PESSOA PERGUNTA ANTES.
        //
        // Quem começa o serviço passa a ser o responsável (o servidor exige `assumir`). Trocar o
        // dono de um carro é o tipo de coisa que não pode acontecer por um toque errado num botão
        // de 56 px, com a mão suja — e é pior ainda quando acontece em silêncio: o pátio passa a
        // mostrar uma pessoa e quem está com o carro é outra.
        //
        // A pergunta é feita AQUI com o dado que o card já tem, para a pessoa não levar um erro
        // depois de clicar. O servidor recusa de qualquer jeito sem a confirmação: ele é a
        // autoridade, esta tela é só a gentileza.
        const de = precisaAssumir(card.os.mecanico, user?.id);
        if ((qual === "iniciar" || qual === "retomar") && de !== null) {
            setAssumindo({ card, acao: qual, de });
            return;
        }

        acao.mutate({ card, acao: qual });
    }

    return (
        <div className="flex flex-col gap-6 px-4 py-6 lg:px-8">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-display-xs font-semibold text-primary">Pátio</h1>
                    <p className="text-md text-tertiary">{patioGeral ? "Os carros na oficina e quem está com cada um." : "Os carros que estão com você."}</p>
                </div>
                <div className="flex gap-2">
                    {can("execucao.separar_peca") && (
                        <Button size="md" color="secondary" className="min-h-11" iconLeading={Package} href="/patio/pedidos">
                            Pedidos de peça
                        </Button>
                    )}
                    <Button
                        size="md"
                        color="tertiary"
                        className="min-h-11"
                        iconLeading={RefreshCw01}
                        isLoading={consulta.isFetching && !consulta.isLoading}
                        onClick={() => recarregar()}
                    >
                        Atualizar
                    </Button>
                </div>
            </header>

            {/* Duas filas de filtro, não uma fila com um `Select` pendurado: a de cima é o RECORTE
                do pátio (Hoje | Todas | Aguardando peças) e a de baixo é QUEM. Empilhadas, as duas
                cabem em 390 px sem apertar nenhuma, e cada uma rola na horizontal por conta. */}
            <div className="flex flex-col gap-3">
                <FilterBar
                    aria-label="Filtro do pátio"
                    options={FILTROS.map((f) => ({ id: f, label: PATIO_FILTER_LABELS[f] }))}
                    value={filtro}
                    onChange={(id) => setFiltro(id as PatioFiltro)}
                />

                {patioGeral && <CargaDeMecanicos cargas={cargas} mecanicoId={mecanicoId} onChange={setMecanicoId} />}
            </div>

            {consulta.isError ? (
                <ErrorState error={consulta.error} onRetry={() => consulta.refetch()} isRetrying={consulta.isFetching} />
            ) : consulta.isLoading ? (
                // O esqueleto tem o FORMATO do card de verdade — banner em cima, duas linhas de
                // texto, chips e o par botão + menu. Esqueleto sem o banner fazia a grade saltar de
                // altura quando os dados chegavam.
                <div className={GRADE}>
                    {[0, 1, 2].map((i) => (
                        <SkeletonCard key={i} media="top" lines={2} chips={3} buttons={2} />
                    ))}
                </div>
            ) : cards.length === 0 ? (
                <EmptyState
                    icon={Tool02}
                    title={PATIO_EMPTY_LABELS[filtro].title}
                    description={PATIO_EMPTY_LABELS[filtro].description}
                    action={filtro !== "todas" ? { label: "Ver todas", onClick: () => setFiltro("todas") } : undefined}
                />
            ) : (
                <div className={GRADE}>
                    {cards.map((card) => (
                        <PatioCard
                            key={card.os.id}
                            card={card}
                            telefone={card.os.cliente?.telefone}
                            readOnly={!podeAgir}
                            isBusy={osEmAcao === card.os.id}
                            onAcao={(qual) => executar(card, qual)}
                            onPedirPeca={() => setPedindoPeca(card)}
                            onChecklist={() => navigate(`/os/${card.os.id}?aba=execucao#checklists`)}
                            onFotos={() => navigate(`/os/${card.os.id}?aba=midia`)}
                            onAbrirOs={() => navigate(`/os/${card.os.id}`)}
                            onAtribuir={podeAtribuir ? () => setAtribuindo(card) : undefined}
                        />
                    ))}
                </div>
            )}

            <PauseReasonSheet
                open={!!pausando}
                onClose={() => setPausando(null)}
                osId={pausando?.os.id ?? ""}
                osNumero={pausando?.os.numero}
                onPaused={() => recarregar()}
                onPedirPeca={() => setPedindoPeca(pausando)}
            />

            {/* A ESCOLHA MOSTRA A CARGA DE CADA UM.
                Uma lista de nomes faz quem atribui escolher pelo nome que lembrou; com "3 abertas,
                1 em execução" ao lado, ele escolhe por quem tem mão livre. O dado já vinha na
                resposta do pátio (é o mesmo da faixa de cima) — não custou chamada nova. */}
            <BottomSheet
                open={!!atribuindo}
                onClose={() => setAtribuindo(null)}
                title={`Responsável pela OS #${atribuindo?.os.numero ?? ""}`}
                description={
                    atribuindo?.os.mecanico
                        ? `Hoje é de ${atribuindo.os.mecanico.nome}. Escolha quem assume.`
                        : "Este carro ainda não tem responsável. Escolha quem assume."
                }
            >
                <div className="flex flex-col gap-2">
                    {cargas.length === 0 && <p className="text-sm text-tertiary">Nenhum mecânico ativo para escolher.</p>}
                    {cargas.map((carga) => {
                        const atual = carga.mecanicoId === atribuindo?.os.mecanico?.id;
                        return (
                            <button
                                key={carga.mecanicoId}
                                type="button"
                                disabled={atual || atribuir.isPending}
                                onClick={() => atribuindo && atribuir.mutate({ osId: atribuindo.os.id, mecanicoId: carga.mecanicoId })}
                                className={cx(
                                    "flex min-h-14 items-center gap-3 rounded-xl px-3 text-left ring-1 ring-secondary outline-focus-ring transition ring-inset focus-visible:outline-2",
                                    atual ? "cursor-default bg-secondary" : "bg-primary hover:bg-primary_hover",
                                )}
                            >
                                <span
                                    className="size-9 shrink-0 rounded-full bg-secondary"
                                    style={carga.cor ? { boxShadow: `0 0 0 2px ${carga.cor}` } : undefined}
                                    aria-hidden="true"
                                />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-md font-medium text-primary">{carga.nome}</span>
                                    <span className="block text-xs text-tertiary">
                                        {carga.abertas} aberta{carga.abertas === 1 ? "" : "s"} · {carga.emExecucao} em execução
                                    </span>
                                </span>
                                {atual && <span className="shrink-0 text-xs font-semibold text-tertiary">atual</span>}
                            </button>
                        );
                    })}
                </div>
            </BottomSheet>

            <PartRequestSheet open={!!pedindoPeca} onClose={() => setPedindoPeca(null)} osId={pedindoPeca?.os.id ?? ""} osNumero={pedindoPeca?.os.numero} />

            {/* A troca de responsável dita com todas as letras, com o NOME de quem perde o carro.
                "Deseja continuar?" não serve aqui: o que muda não é o cronômetro, é de quem é a OS. */}
            <ConfirmModal
                isOpen={!!assumindo}
                icon={UserCheck01}
                title={`Assumir a OS #${assumindo?.card.os.numero ?? ""}?`}
                confirmLabel="Assumir e começar"
                busy={acao.isPending}
                onConfirm={() => {
                    if (assumindo) acao.mutate({ card: assumindo.card, acao: assumindo.acao, assumir: true });
                    setAssumindo(null);
                }}
                onClose={() => setAssumindo(null)}
            >
                Esta OS é de <strong>{assumindo?.de}</strong>. Ao começar, você passa a ser o responsável e ela sai da lista dele. O tempo que ele já apontou
                continua registrado.
            </ConfirmModal>
        </div>
    );
}
