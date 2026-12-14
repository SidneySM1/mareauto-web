// borda do cartão em foco. O corpo fica em tokens semânticos, porque isto é lido no sol do pátio.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronUp, Eye, HelpCircle, MagicWand01, RefreshCw01, XClose } from "@untitledui/icons";
import { useNavigate, useSearchParams } from "react-router";
import { Button } from "@/components/base/buttons/button";
import { Select } from "@/components/base/select/select";
import { MatchSheet } from "@/components/features/radar/match-sheet";
import { NotApplicableSheet } from "@/components/features/radar/not-applicable-sheet";
import { RadarCard } from "@/components/features/radar/radar-card";
import { RadarFocusModal } from "@/components/features/radar/radar-focus-modal";
import { RadarSidePanel } from "@/components/features/radar/radar-side-panel";
import { ReelsDeck, usePrefersReducedMotion } from "@/components/features/radar/reels-deck";
import { BottomSheet } from "@/components/shared/bottom-sheet";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { SkeletonCard } from "@/components/shared/skeleton-card";
import { errorMessage } from "@/lib/api";
import { ApiError } from "@/lib/api/client";
import type { CartaoDoRadar, MatchRequest, NaoSeAplicaRequest, RadarFiltro } from "@/lib/api/radar";
import { radarApi, radarKeys } from "@/lib/api/radar";
import type { RadarPriority } from "@/lib/api/types";
import { RADAR_PRIORITIES } from "@/lib/api/types";
import { useAuth } from "@/lib/auth";
import { radarPriorityLabel } from "@/lib/labels/base";
import {
    RADAR_COMO_FUNCIONA,
    RADAR_SHORTCUTS,
    RADAR_SIGNAL_CODES,
    RADAR_SNOOZE_DAYS,
    RADAR_TEXTS,
    type RadarTone,
    precisaProximaPagina,
    radarSignalLabel,
    radarSnoozeLabel,
} from "@/lib/labels/radar";
import { notify } from "@/lib/notify";
import { cx } from "@/utils/cx";

/** Espera antes de mandar as exibições em lote (um POST por cartão rolado gastaria 4G do pátio). */
const INTERVALO_DO_LOTE_MS = 4000;

/** Quanto tempo o cartão mostra "Enviado · OS #1234" antes de o deck avançar (TELAS §5.4 passo 3). */
const PAUSA_DO_SUCESSO_MS = 600;

export default function RadarPage() {
    const { tenant, can } = useAuth();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [params, setParams] = useSearchParams();
    const reduzirMovimento = usePrefersReducedMotion();

    const prioridade = (RADAR_PRIORITIES as readonly string[]).includes(params.get("prioridade") ?? "") ? (params.get("prioridade") as RadarPriority) : null;
    const sinal = RADAR_SIGNAL_CODES.includes(params.get("sinal") ?? "") ? params.get("sinal") : null;
    const incluirPuladas = params.get("puladas") === "true";

    const filtro = useMemo<RadarFiltro>(() => ({ prioridade, sinal, incluirPuladas, limite: 10 }), [prioridade, sinal, incluirPuladas]);

    const [ativo, setAtivo] = useState(0);
    const [matchDe, setMatchDe] = useState<CartaoDoRadar | null>(null);
    const [naoSeAplicaDe, setNaoSeAplicaDe] = useState<CartaoDoRadar | null>(null);
    const [adiarDe, setAdiarDe] = useState<CartaoDoRadar | null>(null);
    // Cartão em FOCO (clique no cartão ou no "Ver mais"): o mesmo cartão, com a descrição inteira
    // e os chips/tarjas nas laterais. Ver `radar-focus-modal.tsx`.
    const [focoDe, setFocoDe] = useState<CartaoDoRadar | null>(null);
    const [atalhosAbertos, setAtalhosAbertos] = useState(false);
    const [sucessoPorId, setSucessoPorId] = useState<Record<string, string>>({});

    // A FILA INTEIRA, E NÃO SÓ OS 10 PRIMEIROS.
    //
    // Relato do dono, 13/12/2026: *"diz 10 de 37, mas já exibiu o 'gerar mais sugestões', por que
    // mesmo?"*. Porque a tela nunca pedia a segunda página. O servidor pagina desde sempre
    // (`RadarEndpoints.cs`: `LimitePadrao = 10`) e devolve `proximoCursor`; isto aqui era um
    // `useQuery` comum, que recebia o cursor e o jogava fora. As outras 27 sugestões existiam no
    // banco e ninguém nunca as via — e o rodapé ainda oferecia GERAR MAIS, que gasta cota do dia
    // para criar sugestão nova enquanto as antigas esperavam.
    const fila = useInfiniteQuery({
        queryKey: radarKeys.fila(tenant?.id, filtro),
        queryFn: ({ pageParam }) => radarApi.fila({ ...filtro, cursor: pageParam }),
        initialPageParam: null as string | null,

        // O CURSOR NÃO PODE SE REPETIR, e isto não é zelo teórico.
        //
        // O cursor do servidor é o ID DO ÚLTIMO ITEM da página, e ele reprocura esse id na fila a
        // cada pedido (`RadarEndpoints.cs:622`). Quando o id some — alguém deu match ou pulou
        // aquele cartão entre uma página e outra — o `FindIndex` devolve -1, o início volta a zero
        // e a resposta é A PÁGINA 1 DE NOVO, com o mesmo `proximoCursor`. Sem este guarda, o
        // efeito de pré-carga abaixo pediria a mesma página para sempre.
        getNextPageParam: (ultima, _todas, ultimoParam) => (ultima.proximoCursor && ultima.proximoCursor !== ultimoParam ? ultima.proximoCursor : undefined),

        enabled: !!tenant?.id,
        // A fila muda por lote (03:00) e por refil; 60 s evita recarregar a cada troca de aba.
        staleTime: 60_000,
    });

    // Emenda das páginas, SEM REPETIDO. Mesma causa do guarda acima: o cursor é um id que pode ter
    // saído da fila, e numa revalidação o TanStack refaz cada página com o cursor que guardou. Se
    // uma delas voltar ao começo, o deck mostraria o mesmo carro duas vezes — e no deck isso não é
    // um item repetido numa lista, é a pessoa decidindo duas vezes sobre o mesmo cliente.
    const cartoes = useMemo(() => {
        const vistos = new Set<string>();
        const emenda: CartaoDoRadar[] = [];
        for (const pagina of fila.data?.pages ?? []) {
            for (const cartao of pagina.items) {
                if (vistos.has(cartao.id)) continue;
                vistos.add(cartao.id);
                emenda.push(cartao);
            }
        }
        return emenda;
    }, [fila.data]);
    const cartaoAtivo = cartoes[Math.min(ativo, Math.max(cartoes.length - 1, 0))] ?? null;

    // Mantém o índice dentro da lista quando ela encolhe (depois de pular ou dar match).
    useEffect(() => {
        if (ativo > cartoes.length - 1) setAtivo(Math.max(cartoes.length - 1, 0));
    }, [cartoes.length, ativo]);

    // PUXA A PRÓXIMA PÁGINA ANTES DE O DEDO CHEGAR NELA.
    //
    // Três cartões de antecedência, e não "ao chegar no último": o deck é de encaixe obrigatório
    // (`snap-mandatory`), então quem desliza vai parar no próximo cartão de qualquer jeito. Esperar
    // o fim significaria parar no rodapé e ficar olhando um carregando — exatamente a emenda visível
    // que o deck existe para não ter.
    const { hasNextPage, isFetchingNextPage, fetchNextPage } = fila;
    useEffect(() => {
        if (precisaProximaPagina(ativo, cartoes.length, hasNextPage, isFetchingNextPage)) void fetchNextPage();
    }, [ativo, cartoes.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

    // ── Exibições em lote ───────────────────────────────────────────────────
    const pendentes = useRef(new Map<string, number>());

    const registrarExibicao = useCallback((id: string) => {
        pendentes.current.set(id, (pendentes.current.get(id) ?? 0) + 1);
    }, []);

    useEffect(() => {
        const timer = setInterval(() => {
            if (pendentes.current.size === 0) return;
            const lote = [...pendentes.current.entries()];
            pendentes.current.clear();
            // Falha de contador não merece toast: é estatística, não trabalho de ninguém.
            for (const [id, vezes] of lote) void radarApi.exibida(id, vezes).catch(() => {});
        }, INTERVALO_DO_LOTE_MS);
        return () => clearInterval(timer);
    }, []);

    // ── Prévia e Match ─────────────────────────────────────────────────────
    const previa = useQuery({
        queryKey: radarKeys.previa(tenant?.id, matchDe?.id ?? ""),
        queryFn: () => radarApi.previa(matchDe!.id),
        enabled: !!matchDe?.id,
        staleTime: 30_000,
    });

    const detalhe = useQuery({
        queryKey: radarKeys.detalhe(tenant?.id, cartaoAtivo?.id ?? ""),
        queryFn: () => radarApi.detalhe(cartaoAtivo!.id),
        // Só o desktop tem painel lateral: no celular não se gasta requisição com ele.
        enabled: !!cartaoAtivo?.id,
        staleTime: 60_000,
    });

    const invalidarFila = () => queryClient.invalidateQueries({ queryKey: radarKeys.todas(tenant?.id) });

    const match = useMutation({
        mutationFn: ({ id, corpo }: { id: string; corpo: MatchRequest }) => radarApi.match(id, corpo),
        onSuccess: (resposta, { id }) => {
            const cartao = cartoes.find((c) => c.id === id);
            const nome = cartao?.cliente?.primeiroNome ?? "o cliente";
            const texto = resposta.outbox ? `Enviado para ${nome} · OS #${resposta.os.numero} em Contato` : `OS #${resposta.os.numero} aberta em Contato`;

            setSucessoPorId((atual) => ({ ...atual, [id]: texto }));
            setMatchDe(null);

            notify.success(texto, "Abrir OS");
            if (resposta.avisos.includes("sem_consentimento")) notify.warning("Mensagem não enviada", "O cliente não autorizou mensagens de marketing.");

            // Deixa o cartão mostrar o sucesso antes de a fila se refazer sem ele.
            window.setTimeout(() => {
                setSucessoPorId((atual) => {
                    const copia = { ...atual };
                    delete copia[id];
                    return copia;
                });
                void invalidarFila();
            }, PAUSA_DO_SUCESSO_MS);
        },
        onError: (erro) => {
            const api = erro instanceof ApiError ? erro : null;
            const osNumero = api?.data?.osNumero;
            notify.warning(errorMessage(erro), osNumero ? `Abra a OS #${osNumero}.` : "Tente de novo.");
            if (api?.code === "sugestao_invalida") void invalidarFila();
        },
    });

    const regenerar = useMutation({
        mutationFn: ({ id, tom, mensagemAtual }: { id: string; tom: RadarTone; mensagemAtual: string }) => radarApi.regenerar(id, tom, mensagemAtual),
    });

    const pular = useMutation({
        mutationFn: (id: string) => radarApi.pular(id),
        onSuccess: (_resposta, id) => {
            notify.success("Sugestão pulada", "Desfazer");
            desfazer.current = id;
            void invalidarFila();
        },
        onError: (erro) => notify.warning(errorMessage(erro)),
    });

    const adiar = useMutation({
        mutationFn: ({ id, dias }: { id: string; dias: number }) => radarApi.adiar(id, dias),
        onSuccess: (_r, { id, dias }) => {
            setAdiarDe(null);
            notify.success(`Adiada por ${radarSnoozeLabel(dias)}`, "Desfazer");
            desfazer.current = id;
            void invalidarFila();
        },
        onError: (erro) => notify.warning(errorMessage(erro)),
    });

    const naoSeAplica = useMutation({
        mutationFn: ({ id, corpo }: { id: string; corpo: NaoSeAplicaRequest }) => radarApi.naoSeAplica(id, corpo),
        onSuccess: (resposta, { id, corpo }) => {
            setNaoSeAplicaDe(null);
            notify.success("Marcada como não se aplica", "Desfazer");
            desfazer.current = id;

            if (resposta.sinaisParaRevisar?.length)
                notify.warning("Regra do Radar para revisar", `${radarSignalLabel(resposta.sinaisParaRevisar[0])} foi marcada três vezes seguidas.`);

            if (corpo.motivo === "WrongData") {
                const cartao = cartoes.find((c) => c.id === id);
                if (cartao?.veiculo) navigate(`/veiculos/${cartao.veiculo.id}`);
            }

            void invalidarFila();
        },
        onError: (erro) => notify.warning(errorMessage(erro)),
    });

    /** Última decisão desfazível (o toast do sistema não carrega ação; o botão fica no cabeçalho). */
    const desfazer = useRef<string | null>(null);

    const desfazerUltima = useMutation({
        mutationFn: (id: string) => radarApi.desfazer(id),
        onSuccess: () => {
            desfazer.current = null;
            notify.success("Decisão desfeita");
            void invalidarFila();
        },
        onError: (erro) => notify.warning(errorMessage(erro), "O prazo para desfazer pode ter passado."),
    });

    const gerar = useMutation({
        mutationFn: () => radarApi.gerar(),
        onSuccess: (resposta) => {
            notify.success(
                resposta.geradas > 0 ? `${resposta.geradas} sugestões novas` : "Nada novo para sugerir agora",
                `Restam ${resposta.limiteRestanteHoje} gerações hoje.`,
            );
            void invalidarFila();
        },
        onError: (erro) => notify.warning(errorMessage(erro)),
    });

    // ── Atalhos de teclado (desktop) ───────────────────────────────────────
    useEffect(() => {
        const digitando = (alvo: EventTarget | null) => {
            const el = alvo as HTMLElement | null;
            if (!el) return false;
            return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
        };

        const ouvir = (evento: KeyboardEvent) => {
            if (evento.ctrlKey || evento.metaKey || evento.altKey || digitando(evento.target)) return;
            if (matchDe || naoSeAplicaDe || adiarDe) return;

            const atual = cartoes[ativo];
            switch (evento.key) {
                case "ArrowDown":
                case "j":
                case "J":
                    evento.preventDefault();
                    setAtivo((i) => Math.min(i + 1, cartoes.length - 1));
                    break;
                case "ArrowUp":
                case "k":
                case "K":
                    evento.preventDefault();
                    setAtivo((i) => Math.max(i - 1, 0));
                    break;
                case "Enter":
                case "m":
                case "M":
                    if (atual && can("radar.match")) setMatchDe(atual);
                    break;
                case "s":
                case "S":
                    if (atual) pular.mutate(atual.id);
                    break;
                case "a":
                case "A":
                    if (atual) setAdiarDe(atual);
                    break;
                case "x":
                case "X":
                    if (atual) setNaoSeAplicaDe(atual);
                    break;
                case "?":
                    setAtalhosAbertos(true);
                    break;
                case "Escape":
                    navigate(-1);
                    break;
                default:
                    break;
            }
        };

        window.addEventListener("keydown", ouvir);
        return () => window.removeEventListener("keydown", ouvir);
    }, [ativo, cartoes, matchDe, naoSeAplicaDe, adiarDe, can, navigate, pular]);

    const trocarFiltro = (chave: string, valor: string | null) => {
        const novos = new URLSearchParams(params);
        if (valor) novos.set(chave, valor);
        else novos.delete(chave);
        setParams(novos, { replace: true });
        setAtivo(0);
    };

    const abrirOs = (osId: string) => navigate(`/os/${osId}`);
    const verVeiculo = (cartao: CartaoDoRadar) => cartao.veiculo && navigate(`/veiculos/${cartao.veiculo.id}`);

    // ── Estados ────────────────────────────────────────────────────────────
    if (fila.isError) {
        return (
            <div className="flex h-dvh items-center justify-center p-6">
                <ErrorState title={RADAR_TEXTS.erroTitulo} description={errorMessage(fila.error)} onRetry={() => fila.refetch()} />
            </div>
        );
    }

    // `!fila.data` e não só `isLoading`: com a consulta DESLIGADA (sessão ainda carregando, sem
    // tenant) o TanStack não está "carregando" e `data` é undefined. Ler `dados.totalHoje` ali
    // derrubaria a tela inteira — é exatamente a classe de defeito que faz uma página subir em branco.
    if (fila.isLoading || !fila.data) {
        return (
            <div className="flex h-dvh flex-col gap-4 bg-primary p-4">
                <SkeletonCard media="top" lines={3} chips={2} buttons={2} className="flex-1" />
            </div>
        );
    }

    // Os contadores vêm da ÚLTIMA página buscada, não da primeira: toda resposta da fila traz os
    // contadores do momento, e a primeira página pode ter minutos de idade quando a quarta chega.
    const dados = fila.data.pages[fila.data.pages.length - 1];
    const temFiltro = !!prioridade || !!sinal || incluirPuladas;

    // CABEÇALHO: SÓ NO CELULAR (`lg:hidden`), desde 13/12/2026.
    //
    // No celular ele é necessário: `/radar` é rota de tela cheia, o header e a barra inferior do
    // app se escondem, e sem esta faixa não há como sair nem saber em que ponto da fila se está.
    //
    // No desktop era uma faixa atravessando a tela para dizer "1 de 12" — e a barra lateral já
    // mostra a fila inteira em números, com mais informação e sem roubar altura do cartão. A
    // posição na fila foi para lá, embaixo de "Gerar mais agora"; o Desfazer também, no mesmo
    // lugar onde ficam as outras ações da sessão. Os dois não se duplicam em tela nenhuma: este
    // bloco é `lg:hidden` e a coluna é `hidden lg:flex`.
    const cabecalho = (
        <header className="relative z-10 flex items-center gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 lg:hidden">
            {/* O cabeçalho do deck é uma das superfícies que usam o degradê (como acento, translúcido). */}
            <div className="absolute inset-0 -z-10 bg-radar-soft" aria-hidden="true" />

            {/* SAIR DO RADAR. `/radar` é rota de tela cheia no celular
                (`FULLSCREEN_ROUTE_PATTERNS`): o header e a barra inferior do app se escondem, e sem
                este X não há como sair. No desktop a barra lateral do sistema está ao lado o tempo
                todo — por isso o cabeçalho inteiro é `lg:hidden` e este botão não precisa repetir. */}
            <Button color="tertiary" size="lg" className="min-h-11 min-w-11" iconLeading={XClose} aria-label="Sair do Radar" onClick={() => navigate("/")} />

            <div className="min-w-0 flex-1 text-center">
                <p className="text-sm font-semibold text-primary">
                    {cartoes.length > 0 ? `${Math.min(ativo + 1, cartoes.length)} de ${dados.totalHoje}` : `${dados.totalHoje} na fila`}
                    {dados.matchesHoje > 0 && <span className="font-normal text-tertiary"> · {dados.matchesHoje} matches hoje</span>}
                </p>
                {incluirPuladas && <p className="text-xs text-tertiary">Mostrando as que você pulou</p>}
            </div>

            {desfazer.current && (
                <Button
                    color="tertiary"
                    size="sm"
                    className="min-h-11"
                    iconLeading={RefreshCw01}
                    isLoading={desfazerUltima.isPending}
                    onClick={() => desfazer.current && desfazerUltima.mutate(desfazer.current)}
                >
                    Desfazer
                </Button>
            )}

            {/* INFO, só no celular — o cabeçalho inteiro já é `lg:hidden`, então não precisa repetir.
                Duas razões, e a segunda é a que importa:

                1. EQUILÍBRIO. Com o X à esquerda e nada à direita, o contador do meio não fica
                   centrado de verdade: ele é `flex-1` entre um botão e o vazio.
                2. A TELA NÃO SE EXPLICA. O Radar é um baralho de tela cheia sem menu, sem título e
                   sem texto de apoio; no celular nem o cabeçalho do app aparece. Quem chega pela
                   barra inferior vê uma foto e dois botões. No desktop havia "Atalhos do teclado"
                   na coluna lateral — que no celular não existe, e nem faria sentido.

                Abre a MESMA gaveta do desktop: explicação primeiro, atalhos escondidos por `lg:`. */}
            <Button
                color="tertiary"
                size="lg"
                className="min-h-11 min-w-11"
                iconLeading={HelpCircle}
                aria-label="Como funciona o Radar"
                onClick={() => setAtalhosAbertos(true)}
            />

            {/* ── Marca de "dá para deslizar", só no celular ──────────────────────────────
                O deck ocupa a tela inteira e não tem borda nem barra de rolagem (o encaixe esconde),
                então nada na tela diz que existe um próximo cartão. Quem nunca viu fica olhando o
                primeiro e vai embora achando que a fila tem um item.

                A alça é permanente e discreta: é a mesma marca que toda gaveta de celular usa para
                dizer "esta superfície se arrasta", então não precisa ser explicada. A seta e a
                palavra só aparecem no PRIMEIRO cartão: depois que a pessoa deslizou uma vez, ela já
                sabe, e dica que continua pedindo atenção depois de cumprida vira estorvo.

                `pointer-events-none` porque isto fica POR CIMA da área de rolagem: sem isso o dedo
                que começasse o gesto em cima da alça não arrastaria nada.

                A DICA É ABSOLUTA E A ALÇA NÃO — e isto é conserto de defeito relatado, não estilo.
                Relato do dono, 13/12/2026: "quando desce para a segunda opção, a barrinha central
                pequena desce e fica no meio da tela, acho que por causa do 'deslize', que some".
                Estava certo. A caixa era ancorada pelo RODAPÉ (`-bottom-6`) com os dois no fluxo:
                com a dica dentro, a caixa era alta e o topo dela subia; no segundo cartão a dica
                desmontava, a caixa encolhia, o rodapé continuava pregado e a ALÇA DESCIA a altura
                inteira da dica. MEDIDO com Playwright em 390×844 e 390×640: 33 px, de y=47 para
                y=80 — o mesmo salto nas duas, porque não depende da altura da tela.

                Agora quem está no fluxo é só a alça, e `bottom-2` a prende 8 px acima da borda de
                baixo do cabeçalho (y≈47, que é onde ela já ficava no primeiro cartão — a posição
                que o dono vinha vendo). A dica pendura por `top-full`, fora do fluxo: pode
                aparecer e sumir à vontade que não mexe em quem está em cima. `alca.spec.ts` mede
                os dois cartões e exige o mesmo lugar. */}
            {cartoes.length > 1 && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-2 flex flex-col items-center lg:hidden">
                    <span data-testid="radar-alca" className="h-1 w-10 rounded-full bg-radar opacity-70" />
                    {ativo === 0 && (
                        <span className="absolute top-full mt-1 flex flex-col items-center gap-0.5 text-quaternary">
                            <ChevronUp className={cx("size-3.5", !reduzirMovimento && "animate-bounce")} />
                            <span className="text-[10px] font-medium tracking-wide uppercase">deslize</span>
                        </span>
                    )}
                </div>
            )}
        </header>
    );

    const banners = (
        <div className="flex flex-col gap-1 px-3">
            {!dados.whatsappConectado && <Banner texto={RADAR_TEXTS.semWhatsapp} />}
            {!dados.iaDisponivel && <Banner texto={RADAR_TEXTS.semIa} />}
        </div>
    );

    const vazio = (
        <EmptyState
            icon={MagicWand01}
            title={dados.totalHoje === 0 && !temFiltro ? RADAR_TEXTS.vazioTitulo : "Nada com estes filtros"}
            description={dados.totalHoje === 0 && !temFiltro ? RADAR_TEXTS.vazioDescricao : "Limpe os filtros para ver a fila inteira."}
            action={
                temFiltro
                    ? { label: "Limpar filtros", onClick: () => setParams(new URLSearchParams(), { replace: true }) }
                    : can("radar.gerar_mais")
                      ? { label: "Gerar mais sugestões agora", onClick: () => gerar.mutate(), icon: MagicWand01, isLoading: gerar.isPending }
                      : undefined
            }
            secondary={
                dados.puladasHoje > 0 && !incluirPuladas
                    ? { label: `Ver as ${dados.puladasHoje} que pulei`, onClick: () => trocarFiltro("puladas", "true") }
                    : incluirPuladas
                      ? { label: "Voltar para a fila", onClick: () => trocarFiltro("puladas", null) }
                      : undefined
            }
        />
    );
    // O FIM DO DECK SÓ DIZ "ACABOU" QUANDO ACABOU.
    //
    // O `vazio` é o mesmo componente da fila vazia, e ele oferece "Gerar mais sugestões agora" —
    // que gasta cota do dia. Oferecer isso com 27 sugestões ainda não buscadas era o defeito que o
    // dono enxergou pelo contador. Com página pendente, o rodapé mostra que ainda vem coisa; só
    // quando o cursor termina é que ele vira o convite de gerar.
    //
    // TEXTO SIMPLES, E NÃO `SkeletonCard` — isto foi MEDIDO em 13/12/2026, não é preferência.
    // Com o `SkeletonCard` aqui dentro, a RAIZ DA PÁGINA rolava 60 px sozinha ao carregar: o
    // cabeçalho ia para -60 e o X de "Sair do Radar", que no celular é a única saída da tela,
    // saía de vista. É o defeito de `4111bf0` de novo — `overflow-hidden` não impede rolagem
    // PROGRAMÁTICA, e algo no esqueleto (ele é `role="status"` com um `sr-only` absoluto) a
    // dispara. Seis testes de `radar.spec.ts` acusaram. Medido com o texto no lugar: raiz em 0.
    const rodapeDoDeck = fila.hasNextPage ? <p className="text-center text-sm text-tertiary">Carregando mais sugestões…</p> : vazio;

    const sheets = (
        <>
            <RadarFocusModal
                cartao={focoDe}
                enviando={match.isPending && matchDe?.id === focoDe?.id}
                onClose={() => setFocoDe(null)}
                onMatch={() => focoDe && setMatchDe(focoDe)}
                onPular={() => focoDe && pular.mutate(focoDe.id)}
                onAdiar={() => focoDe && setAdiarDe(focoDe)}
                onNaoSeAplica={() => focoDe && setNaoSeAplicaDe(focoDe)}
                onVerVeiculo={() => focoDe && verVeiculo(focoDe)}
                onAbrirOs={abrirOs}
            />
            {matchDe && (
                <MatchSheet
                    open
                    cartao={matchDe}
                    previa={previa.data ?? null}
                    carregando={previa.isLoading}
                    enviando={match.isPending}
                    regenerando={regenerar.isPending}
                    whatsappConectado={dados.whatsappConectado}
                    onClose={() => setMatchDe(null)}
                    onEnviar={(corpo) => match.mutate({ id: matchDe.id, corpo })}
                    onRegenerar={async (tom, mensagemAtual) => {
                        const resposta = await regenerar.mutateAsync({ id: matchDe.id, tom, mensagemAtual }).catch(() => null);
                        if (!resposta?.ok) {
                            notify.warning(resposta?.aviso ?? "Não deu para regenerar agora");
                            return null;
                        }
                        return resposta.messagePreview;
                    }}
                    onAbrirOs={abrirOs}
                />
            )}

            {naoSeAplicaDe && (
                <NotApplicableSheet
                    open
                    cartao={naoSeAplicaDe}
                    salvando={naoSeAplica.isPending}
                    onClose={() => setNaoSeAplicaDe(null)}
                    onConfirmar={(corpo) => naoSeAplica.mutate({ id: naoSeAplicaDe.id, corpo })}
                />
            )}

            {adiarDe && (
                <BottomSheet
                    open
                    onClose={() => setAdiarDe(null)}
                    title="Adiar sugestão"
                    description="Ela sai do Radar de todos e volta quando o prazo vencer, se ainda fizer sentido."
                >
                    <div className="flex flex-col gap-2 pb-4">
                        {RADAR_SNOOZE_DAYS.map((dias) => (
                            <Button
                                key={dias}
                                color="secondary"
                                size="xl"
                                className="min-h-14 justify-start"
                                isLoading={adiar.isPending}
                                onClick={() => adiar.mutate({ id: adiarDe.id, dias })}
                            >
                                {radarSnoozeLabel(dias)} ({dias} dias)
                            </Button>
                        ))}
                    </div>
                </BottomSheet>
            )}

            {/* UMA gaveta para os dois tamanhos, e não duas. O celular abre pelo "i" do cabeçalho; o
                desktop, pelo botão da coluna lateral. Duplicar daria dois textos para manter em dia,
                e o que a pessoa precisa saber é o mesmo nos dois.

                A ordem é deliberada: a EXPLICAÇÃO vem primeiro porque serve em qualquer tamanho, e
                os atalhos ficam por último e escondidos por `lg:` — num celular, "Enter / M" não
                significa nada e só empurraria o texto útil para baixo da dobra. */}
            <BottomSheet open={atalhosAbertos} onClose={() => setAtalhosAbertos(false)} title="Como funciona o Radar">
                <div className="flex flex-col gap-4 pb-4">
                    <dl className="flex flex-col gap-3">
                        {RADAR_COMO_FUNCIONA.map((item) => (
                            <div key={item.titulo} className="flex flex-col gap-0.5">
                                <dt className="text-sm font-semibold text-primary">{item.titulo}</dt>
                                <dd className="text-sm text-tertiary">{item.texto}</dd>
                            </div>
                        ))}
                    </dl>

                    <div className="hidden flex-col gap-2 border-t border-secondary pt-4 lg:flex">
                        <p className="text-sm font-semibold text-primary">Atalhos do teclado</p>
                        <dl className="flex flex-col gap-2">
                            {RADAR_SHORTCUTS.map((atalho) => (
                                <div key={atalho.keys} className="flex items-center justify-between gap-4">
                                    <dt className="text-sm text-secondary">{atalho.label}</dt>
                                    <dd>
                                        <kbd className="rounded-md bg-secondary px-2 py-1 font-mono text-xs text-tertiary ring-1 ring-secondary ring-inset">
                                            {atalho.keys}
                                        </kbd>
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                </div>
            </BottomSheet>
        </>
    );

    // ── Deck ───────────────────────────────────────────────────────────────
    return (
        <div
            data-testid="radar-raiz"
            // `h-dvh` AQUI É O QUE SUSTENTA A TELA, e isto foi medido em 13/12/2026 antes de
            // mexer. A suspeita registrada no plano era a oposta — que este `h-dvh` com
            // `overflow-hidden` fosse a causa da piora em 390 px. Trocar por `h-full` foi
            // tentado e MEDIDO: o `<main>` do layout é `flex-1` numa coluna `min-h-dvh`, não
            // oferece altura definida, e a porcentagem cai em `auto` até o fim da cadeia —
            // deck, item e cartão viraram conteúdo. Cada cartão passou de 733 para 6774 px, a
            // foto para 2710, e o deck deixou de rolar por dentro: a tela inteira virou uma
            // coluna de 67 mil px. Esta é a única altura definida da cadeia; quem tirar precisa
            // dar outra no lugar.
            className="flex h-dvh overflow-hidden bg-primary"
        >
            {/* Painel de filtros (só desktop, TELAS §5.1) */}
            <aside className="hidden w-60 shrink-0 flex-col gap-4 border-r border-secondary p-4 lg:flex">
                <h1 className="text-lg font-semibold">
                    <span className="text-radar">Radar</span>
                </h1>

                <Filtros prioridade={prioridade} sinal={sinal} onTrocar={trocarFiltro} empilhado />

                <dl className="flex flex-col gap-1.5 rounded-xl bg-secondary p-3 text-sm">
                    <Contador rotulo="Na fila" valor={dados.totalHoje} />
                    <Contador rotulo="Vistas hoje" valor={dados.vistosHoje} />
                    <Contador rotulo="Matches hoje" valor={dados.matchesHoje} />
                    <Contador rotulo="Que eu pulei" valor={dados.puladasHoje} />
                </dl>

                {dados.puladasHoje > 0 && (
                    <Button
                        color="secondary"
                        size="sm"
                        className="min-h-11"
                        iconLeading={Eye}
                        onClick={() => trocarFiltro("puladas", incluirPuladas ? null : "true")}
                    >
                        {incluirPuladas ? "Voltar para a fila" : "Ver as que pulei"}
                    </Button>
                )}

                {can("radar.gerar_mais") && (
                    <Button
                        color="secondary"
                        size="sm"
                        className="min-h-11"
                        iconLeading={MagicWand01}
                        isLoading={gerar.isPending}
                        onClick={() => gerar.mutate()}
                    >
                        Gerar mais agora
                    </Button>
                )}

                {/* POSIÇÃO NA FILA — veio do cabeçalho, que agora é só do celular (13/12/2026).
                    Fica embaixo de "Gerar mais agora" de propósito: logo acima estão os totais do
                    dia, e isto responde outra pergunta ("em que ponto eu estou"), que só muda
                    enquanto se desliza. Junto com os totais viraria mais uma linha de `dl` e se
                    perderia entre elas. */}
                {cartoes.length > 0 && (
                    <p className="text-center text-sm font-semibold text-primary">
                        {Math.min(ativo + 1, cartoes.length)} de {dados.totalHoje}
                        {incluirPuladas && <span className="block text-xs font-normal text-tertiary">das que você pulou</span>}
                    </p>
                )}

                {/* DESFAZER também veio do cabeçalho. Só aparece depois de pular, adiar ou marcar
                    "não se aplica" — é o que torna essas decisões baratas de tomar. Sem ele aqui,
                    no desktop a última ação ficaria sem volta. */}
                {desfazer.current && (
                    <Button
                        color="secondary"
                        size="sm"
                        className="min-h-11"
                        iconLeading={RefreshCw01}
                        isLoading={desfazerUltima.isPending}
                        onClick={() => desfazer.current && desfazerUltima.mutate(desfazer.current)}
                    >
                        Desfazer
                    </Button>
                )}

                {/* O MODO LISTA SAIU INTEIRO em 13/12/2026, a pedido do Sidney. O único jeito de
                    entrar nele era o botão "Lista" do cabeçalho; tirado o botão, o modo virava
                    código que ninguém alcança. Deixar o componente e o ramo no lugar seria pior
                    que apagar: quem lesse o arquivo acharia que o Radar tem duas vistas.
                    `radar-list-mode.tsx` foi junto. Está no git, se um dia voltar. */}
                <div className="mt-auto flex flex-col gap-2">
                    <Button color="link-gray" size="sm" iconLeading={HelpCircle} onClick={() => setAtalhosAbertos(true)}>
                        Como funciona
                    </Button>
                </div>
            </aside>

            {/* Palco do deck */}
            <div data-testid="radar-palco" className="flex min-w-0 flex-1 flex-col">
                {cabecalho}
                {banners}

                {cartoes.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center p-6">{vazio}</div>
                ) : (
                    <div className="min-h-0 flex-1">
                        <ReelsDeck
                            cartoes={cartoes}
                            ativo={ativo}
                            onAtivoChange={setAtivo}
                            onExibido={registrarExibicao}
                            rodape={<div className="w-full max-w-100">{rodapeDoDeck}</div>}
                        >
                            {(cartao, indice) => (
                                <div className={cx("flex h-full items-center justify-center lg:px-6 lg:py-4", reduzirMovimento && "h-auto")}>
                                    {/* `h-full` AQUI TAMBÉM — e isto é o conserto de 13/12/2026.
                                        Esta caixa era só `w-full`, sem altura. O `h-full` do
                                        `<article>` lá dentro resolvia contra ela, e porcentagem
                                        contra altura indefinida vira `auto`: o cartão passava a
                                        medir o próprio CONTEÚDO. Medido em 390 px: os 10 cartões
                                        da fila deram 544, 604, 611, 619, 624, 639, 650, 653, 694
                                        e 733 px — dez alturas diferentes, porque a foto também
                                        caía em `auto` e assumia a proporção do arquivo (193 a
                                        382 px). Num celular de 640 px de altura o item do deck
                                        tem 580, e OITO dos dez cartões eram mais altos que isso:
                                        o rodapé de Pular/Match ia para 76 px abaixo da dobra, e
                                        o `snap-mandatory` não deixa parar no meio — o botão
                                        ficava inalcançável. Com altura definida aqui, o cartão
                                        mede o espaço que tem, a foto volta a ser 2/5 dele e o
                                        rodapé não sai da tela.

                                        `lg:h-auto` porque no desktop quem manda é
                                        `lg:max-h-[85vh]` do cartão, dentro do `lg:py-4` desta
                                        caixa; ali `h-full` transbordaria o padding. */}
                                    <div className={cx("w-full lg:max-w-120", !reduzirMovimento && "h-full lg:h-auto")}>
                                        <RadarCard
                                            cartao={cartao}
                                            ativo={indice === ativo}
                                            enviando={match.isPending && matchDe?.id === cartao.id}
                                            sucesso={sucessoPorId[cartao.id] ?? null}
                                            onMatch={() => setMatchDe(cartao)}
                                            onPular={() => pular.mutate(cartao.id)}
                                            onAdiar={() => setAdiarDe(cartao)}
                                            onNaoSeAplica={() => setNaoSeAplicaDe(cartao)}
                                            onVerVeiculo={() => verVeiculo(cartao)}
                                            onAbrirOs={abrirOs}
                                            onAbrirFoco={() => setFocoDe(cartao)}
                                        />
                                    </div>
                                </div>
                            )}
                        </ReelsDeck>
                    </div>
                )}
            </div>

            {/* Painel lateral do veículo (só desktop) */}
            {cartaoAtivo && (
                <RadarSidePanel
                    cartao={cartaoAtivo}
                    detalhe={detalhe.data ?? null}
                    carregando={detalhe.isLoading}
                    onAbrirOs={abrirOs}
                    onVerVeiculo={() => verVeiculo(cartaoAtivo)}
                    className="hidden xl:flex"
                />
            )}

            {sheets}
        </div>
    );
}

/** Filtros de prioridade e tipo de sinal (API §14: `?prioridade=` e `?sinal=`). */
function Filtros({
    prioridade,
    sinal,
    onTrocar,
    empilhado,
}: {
    prioridade: RadarPriority | null;
    sinal: string | null;
    onTrocar: (chave: string, valor: string | null) => void;
    empilhado?: boolean;
}) {
    return (
        // `linha-de-filtros` dá 44 px a todo controle da linha (CONTEXTO §5.4) — sem min-h solto.
        <div className={cx("linha-de-filtros flex gap-2", empilhado ? "flex-col" : "flex-wrap items-end")}>
            <Select
                label="Prioridade"
                placeholder="Todas"
                size="sm"
                className={empilhado ? "w-full" : "w-40"}
                options={[{ id: "", label: "Todas" }, ...RADAR_PRIORITIES.map((p) => ({ id: p, label: radarPriorityLabel(p) }))]}
                value={prioridade ?? ""}
                onChange={(valor) => onTrocar("prioridade", valor || null)}
            />

            <Select
                label="Tipo de sinal"
                placeholder="Todos"
                size="sm"
                className={empilhado ? "w-full" : "w-56"}
                options={[{ id: "", label: "Todos" }, ...RADAR_SIGNAL_CODES.map((codigo) => ({ id: codigo, label: radarSignalLabel(codigo) }))]}
                value={sinal ?? ""}
                onChange={(valor) => onTrocar("sinal", valor || null)}
            />
        </div>
    );
}

function Contador({ rotulo, valor }: { rotulo: string; valor: number }) {
    return (
        <div className="flex items-center justify-between gap-2">
            <dt className="text-tertiary">{rotulo}</dt>
            <dd className="font-semibold text-primary">{valor}</dd>
        </div>
    );
}

function Banner({ texto }: { texto: string }) {
    return <p className="ring-warning_subtle rounded-lg bg-warning-primary px-3 py-2 text-xs text-warning-primary ring-1 ring-inset">{texto}</p>;
}
