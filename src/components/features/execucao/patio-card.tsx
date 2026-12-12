// Card do pátio (TELAS §3.3). Esta é a tela de oficina: o mecânico está de pé, de luva, com o
// celular numa bancada suja, e precisa decidir em um toque.
//
// Por isso: UM botão primário de 56 px com a próxima ação certa (o SERVIDOR decide qual — API §9
// `acaoPrimaria`), pouca informação por card (placa, modelo, cliente, queixa em 2 linhas, prazo,
// itens, peças), nada dependendo de hover e o resto das ações escondido no menu "…".
import type { FC } from "react";
import { AlertTriangle, Camera01, ClipboardCheck, Clock, DotsVertical, Package, Play, User01 } from "@untitledui/icons";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { Button } from "@/components/base/buttons/button";
import { VehiclePreview } from "@/components/shared/vehicle-preview";
import { ContactActions } from "@/components/shared/contact-actions";
import { PlateBadge } from "@/components/shared/plate-badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { Stopwatch } from "@/components/shared/stopwatch";
import type { AcaoPatio, PatioCard as PatioCardDados } from "@/lib/api/execucao";
import { duracaoLabel, progressoLabel } from "@/lib/labels/execucao";
import { prazoRelativo } from "@/lib/labels/os";
import { cx } from "@/utils/cx";

export interface PatioCardProps {
    card: PatioCardDados;
    /** Executa a ação primária (a tela decide o que cada uma faz). */
    onAcao: (acao: AcaoPatio) => void;
    onPedirPeca: () => void;
    onChecklist: () => void;
    onFotos: () => void;
    onAbrirOs: () => void;
    /** Telefone liberado (`clientes.telefone_completo`): mostra Ligar/WhatsApp. */
    telefone?: string | null;
    isBusy?: boolean;
    /** Esconde as ações (recepção em leitura, gerente vendo o card de outra pessoa). */
    readOnly?: boolean;
    className?: string;
}

const ICONE_DA_ACAO: Record<AcaoPatio, FC<{ className?: string }> | undefined> = {
    iniciar: Play,
    pausar: undefined,
    retomar: Play,
    marcar_pronto: ClipboardCheck,
    ver: undefined,
};

export function PatioCard({
    card,
    onAcao,
    onPedirPeca,
    onChecklist,
    onFotos,
    onAbrirOs,
    telefone,
    isBusy,
    readOnly,
    className,
}: PatioCardProps) {
    const { os, cronometro, itensResumo, pedidosPeca } = card;
    const atrasada = os.atrasada;
    const emExecucao = os.status === "InProgress";

    return (
        <article
            className={cx(
                // `h-full` + `mt-auto` no rodapé: os cards do pátio ficam numa grade de duas
                // colunas e o conteúdo tem altura variável (queixa de uma ou duas linhas, com ou sem
                // apontamento). Sem isso o botão de ação parava numa altura diferente em cada card,
                // e a grade virava uma escada — justamente no botão que o mecânico procura primeiro.
                // `overflow-hidden`: a foto encosta nas bordas do card, e sem isto os cantos da
                // imagem passariam por fora do arredondamento do card.
                "flex h-full flex-col overflow-hidden rounded-2xl bg-primary shadow-xs ring-1 ring-secondary ring-inset",
                atrasada && "ring-error",
                emExecucao && !atrasada && "ring-brand",
                className,
            )}
        >
            {/* ── Identificação: a foto do carro, com placa e situação por cima ──────────────
                O card já era o jeito de reconhecer o carro no pátio, mas reconhecia por TEXTO. Quem
                está de pé no meio da oficina acha o carro olhando para ele, não lendo — e um Argo
                prata entre dois Strada se resolve antes pela imagem do que pela placa.

                A foto é a DAQUELE carro quando a oficina já tirou uma no check-in; sem ela entra a
                imagem do modelo e, sem nem isso, a silhueta da categoria (o `VehiclePreview` cuida
                dos três casos e nunca deixa retângulo vazio).

                O banner ABSORVEU a linha de cabeçalho que existia aqui: a placa e a situação agora
                moram sobre a imagem. O card cresce bem menos do que uma faixa a mais custaria, e a
                placa continua sendo a coisa mais legível do conjunto — que é o que decide quando a
                foto é só do modelo e o carro de verdade é de outra cor. */}
            <header className="relative shrink-0">
                <VehiclePreview
                    brand={os.veiculo.marca}
                    modelFamily={os.veiculo.familia}
                    year={os.veiculo.anoModelo}
                    imageUrl={os.veiculo.imagemUrl}
                    logoUrl={os.veiculo.logoUrl}
                    category={os.veiculo.categoria}
                    size="md"
                    className="rounded-none"
                />

                {/* Degradê para a placa ficar legível sobre foto clara. `pointer-events-none`
                    porque isto cobre a imagem inteira. */}
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-b from-transparent to-black/55"
                />

                <div className="absolute top-2 right-2">
                    <StatusBadge status={os.status} size="sm" />
                </div>

                <div className="absolute inset-x-3 bottom-2 flex items-end justify-between gap-2">
                    <PlateBadge plate={os.veiculo.placa} format={os.veiculo.formatoPlaca} size="md" />
                    <span className="shrink-0 text-xs font-semibold text-white tabular-nums drop-shadow">#{os.numero}</span>
                </div>
            </header>

            <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
                {/* A COR ENTRA AQUI, e não é enfeite: enquanto a foto for a do modelo, ela é o que
                    separa "o Argo" de "o Argo prata". Some quando o cadastro não tem a cor. */}
                <p className="truncate text-md font-semibold text-primary">
                    {os.veiculo.familia || os.veiculo.modelo}
                    {os.veiculo.anoModelo ? ` · ${os.veiculo.anoModelo}` : ""}
                    {os.veiculo.cor ? <span className="font-normal text-tertiary"> · {os.veiculo.cor}</span> : null}
                </p>

            {/* Cliente e contato */}
            <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-sm text-tertiary">{os.cliente.nome}</p>
                {/* Era telefone como ícone e WhatsApp como TEXTO, lado a lado: dois pesos para duas
                    ações irmãs. O componente usa o mesmo padrão do card de cliente e monta os links
                    em E.164 (o `replace(/\D/g,"")` daqui errava número sem o país). */}
                <ContactActions nome={os.cliente.nome} telefone={telefone} temWhatsApp={os.cliente.temWhatsApp} />
            </div>

            {/* Queixa: duas linhas, nas palavras do cliente */}
            {card.queixa && <p className="line-clamp-2 text-sm text-secondary">{card.queixa}</p>}

            {/* Sinais lidos de longe */}
            <div className="flex flex-wrap items-center gap-1.5">
                {os.clienteAguardando && (
                    <Marca tom="warning" icone={User01}>
                        Cliente aguardando
                    </Marca>
                )}
                {atrasada && (
                    <Marca tom="error" icone={AlertTriangle}>
                        Atrasada
                    </Marca>
                )}
                {pedidosPeca.abertos > 0 && (
                    <Marca tom={pedidosPeca.bloqueantes > 0 ? "error" : "brand"} icone={Package}>
                        {pedidosPeca.abertos === 1 ? "1 peça pedida" : `${pedidosPeca.abertos} peças pedidas`}
                    </Marca>
                )}
                {itensResumo.total > 0 && (
                    <Marca tom="neutro" icone={ClipboardCheck}>
                        {progressoLabel(itensResumo.concluidos, itensResumo.total)} itens
                    </Marca>
                )}
                <span className={cx("ml-auto flex items-center gap-1 text-xs", atrasada ? "text-error-primary" : "text-tertiary")}>
                    <Clock className="size-3.5 shrink-0" />
                    {prazoRelativo(os.prazo)}
                </span>
            </div>

            {/* Cronômetro só quando é esta pessoa que está com o carro */}
            {cronometro.ativo && (
                <Stopwatch
                    startedAt={cronometro.inicioEm}
                    accumulatedMinutes={cronometro.minutosAcumulados}
                    readOnly
                />
            )}
            {!cronometro.ativo && cronometro.minutosAcumulados > 0 && (
                <p className="text-xs text-tertiary">{duracaoLabel(cronometro.minutosAcumulados)} apontados</p>
            )}

            {/* Uma ação primária grande + o resto no menu */}
            {!readOnly && (
                <footer className="mt-auto flex items-center gap-2 pt-1">
                    <Button
                        size="lg"
                        color={card.acaoPrimaria === "pausar" ? "secondary" : "primary"}
                        className="min-h-14 flex-1"
                        iconLeading={ICONE_DA_ACAO[card.acaoPrimaria]}
                        isLoading={isBusy}
                        onClick={() => onAcao(card.acaoPrimaria)}
                    >
                        {card.acaoPrimariaRotulo}
                    </Button>

                    <Dropdown.Root>
                        {/* Alvo de 56 px: o menu também é tocado com a mão suja */}
                        <Dropdown.DotsButton className="flex size-14 items-center justify-center" />
                        <Dropdown.Popover className="w-min">
                            <Dropdown.Menu
                                onAction={(key) => {
                                    if (key === "peca") onPedirPeca();
                                    else if (key === "checklist") onChecklist();
                                    else if (key === "fotos") onFotos();
                                    else onAbrirOs();
                                }}
                            >
                                <Dropdown.Item id="peca" icon={Package} label="Pedir peça" />
                                <Dropdown.Item id="checklist" icon={ClipboardCheck} label="Checklist" />
                                <Dropdown.Item id="fotos" icon={Camera01} label="Fotos" />
                                <Dropdown.Item id="os" icon={DotsVertical} label="Abrir OS" />
                            </Dropdown.Menu>
                        </Dropdown.Popover>
                    </Dropdown.Root>
                </footer>
            )}
            </div>
        </article>
    );
}

const TONS = {
    warning: "bg-warning-primary text-warning-primary",
    error: "bg-error-primary text-error-primary",
    brand: "bg-brand-primary text-brand-secondary",
    neutro: "bg-secondary text-secondary",
} as const;

function Marca({ tom, icone: Icone, children }: { tom: keyof typeof TONS; icone: FC<{ className?: string }>; children: React.ReactNode }) {
    return (
        <span className={cx("flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", TONS[tom])}>
            <Icone className="size-3.5 shrink-0" />
            {children}
        </span>
    );
}
