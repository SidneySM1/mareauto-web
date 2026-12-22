// Card do pátio (TELAS §3.3). Esta é a tela de oficina: o mecânico está de pé, de luva, com o
// celular numa bancada suja, e precisa decidir em um toque.
//
// Por isso: UM botão primário de 56 px com a próxima ação certa (o SERVIDOR decide qual — API §9
// `acaoPrimaria`), pouca informação por card (placa, modelo, cliente, queixa em 2 linhas, prazo,
// itens, peças), nada dependendo de hover e o resto das ações escondido no menu "…".
//
// ── Refinamento de 12/12/2026 (o dono olhou a tela e disse que não estava bonita) ──────────────
// Três coisas mudaram, e nenhuma delas acrescenta informação nova no card:
//
// 1. A FOTO virou um banner de altura fixa e maior (`size="lg"`), tratado como fundo de
//    identificação e não como foto de catálogo. As fontes são irregulares — foto de imprensa com
//    texto de propaganda gravado na lataria, carro cortado no meio, proporção diferente em cada
//    modelo. O que estabiliza isso está em `BANNER` e nos selos opacos por cima (ver ali).
// 2. O card diz DE QUEM é o carro. Havia filtro por mecânico no topo da tela e os chips de carga,
//    mas o card não mostrava o responsável: quem olhava o pátio inteiro tinha de filtrar para
//    descobrir de quem era cada carro. Agora o avatar + primeiro nome moram no banner, no canto
//    oposto à placa, com a cor de agenda da pessoa (`UsuarioResumo.cor`) em volta.
// 3. HIERARQUIA. Queixa, chips, apontamento e botão tinham o mesmo peso. A ordem agora é a da
//    pergunta que o mecânico faz: QUE CARRO É (banner + modelo grande) → ESTÁ ATRASADO? (tarja de
//    largura inteira, não um chip no meio de outros quatro) → O QUE FAZER (queixa com marca na
//    lateral) → detalhes (chips pequenos, inclusive as horas apontadas, que ocupavam uma linha
//    inteira só para si) → AÇÃO (o botão de 56 px, intocado).
import type { FC } from "react";
import { AlertTriangle, Camera01, ClipboardCheck, Clock, DotsVertical, Package, Play, User01, UserCheck01, UserX01 } from "@untitledui/icons";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button } from "@/components/base/buttons/button";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { BrandLogo } from "@/components/shared/brand-logo";
import { ContactActions } from "@/components/shared/contact-actions";
import { iniciaisDoNome } from "@/components/shared/customer-avatar";
import { PlateBadge } from "@/components/shared/plate-badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { Stopwatch } from "@/components/shared/stopwatch";
import { VehiclePreview } from "@/components/shared/vehicle-preview";
import type { AcaoPatio, PatioCard as PatioCardDados } from "@/lib/api/execucao";
import type { UsuarioResumo } from "@/lib/api/types";
import { duracaoLabel, progressoLabel } from "@/lib/labels/execucao";
import { prazoRelativo } from "@/lib/labels/os";
import { nomeDoCarro, nomeDoCliente } from "@/lib/cadastro-removido";
import { cx } from "@/utils/cx";

export interface PatioCardProps {
    card: PatioCardDados;
    /** Executa a ação primária (a tela decide o que cada uma faz). */
    onAcao: (acao: AcaoPatio) => void;
    onPedirPeca: () => void;
    onChecklist: () => void;
    onFotos: () => void;
    onAbrirOs: () => void;
    /**
     * Trocar o responsável. Ausente = o item não aparece no menu — é assim que a permissão chega
     * aqui, sem este componente precisar saber de papéis.
     */
    onAtribuir?: () => void;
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

/**
 * Ajustes da imagem feitos DE FORA do `VehiclePreview`.
 *
 * O `VehiclePreview` é compartilhado (cadastro de veículo, Radar, pátio) e não é deste módulo; em
 * vez de abrir um contrato novo nele só para o pátio, o banner corrige o que precisa por seletor de
 * descendente. Cada pedaço resolve um problema que estava na tela:
 *
 * · `[&>div]:rounded-none` — o quadro interno é `rounded-xl` e o `rounded-none` que o card passava
 *   caía no `<figure>`, não nele. Resultado: cunhas cinzas nos cantos de cima e uma dobra visível
 *   onde a foto encontrava o corpo do card.
 * · `[&>div]:ring-0` — o anel do quadro somado ao anel do card desenhava uma linha dupla.
 * · `[&>div]:bg-transparent` — deixa o fundo do `<header>` aparecer quando NÃO há foto: a silhueta
 *   sozinha num cinza chapado parecia imagem que falhou em carregar.
 * · `[&_img]:object-[50%_62%]` — as fotos de catálogo deixam o carro na metade de baixo do quadro,
 *   com céu e fundo em cima. Recortando a partir de 62% da altura sobra lataria e roda, em vez de
 *   céu — é o que resolve o "cortada no meio do carro".
 * · `saturate`/`contrast` — as fontes variam muito; isso aproxima um folheto de fábrica de uma foto
 *   de celular tirada no check-in, para a grade não parecer uma colagem.
 */
const BANNER = "[&>div]:rounded-none [&>div]:bg-transparent [&>div]:ring-0 [&_img]:object-[50%_62%] [&_img]:saturate-[.92] [&_img]:contrast-[1.04]";

export function PatioCard({ card, onAcao, onPedirPeca, onChecklist, onFotos, onAbrirOs, onAtribuir, telefone, isBusy, readOnly, className }: PatioCardProps) {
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
                "flex h-full flex-col overflow-hidden rounded-2xl bg-primary shadow-sm ring-1 ring-secondary ring-inset",
                atrasada && "ring-error",
                emExecucao && !atrasada && "ring-brand",
                className,
            )}
        >
            {/* ── Identificação: a foto do carro, com placa, marca, situação e responsável ──────
                O card já era o jeito de reconhecer o carro no pátio, mas reconhecia por TEXTO. Quem
                está de pé no meio da oficina acha o carro olhando para ele, não lendo — e um Argo
                prata entre dois Strada se resolve antes pela imagem do que pela placa.

                ATENÇÃO ao que o pátio recebe hoje: este card dizia que a foto era "a daquele carro
                quando a oficina tirou uma no check-in", e NÃO é. `ExecucaoMapas` chama
                `OsMapas.Veiculo(veiculo)` sem o parâmetro `fotoDoCarro`, então `imagemUrl` cai
                sempre na prévia do MODELO (Wikipedia) — um exemplar qualquer, às vezes de outra cor
                e com texto de propaganda na lataria. Sem nem isso, entra a silhueta da categoria (o
                `VehiclePreview` cuida dos dois casos e nunca deixa retângulo vazio). Enquanto o
                endpoint não mandar a foto real, o banner é tratado como ILUSTRAÇÃO de apoio: a
                placa, a cor no texto e o responsável é que identificam o carro.

                O banner ABSORVEU a linha de cabeçalho que existia aqui: placa, situação, marca e
                responsável moram sobre a imagem. O card cresce bem menos do que quatro faixas
                custariam, e a placa continua a coisa mais legível do conjunto — que é o que decide
                quando a foto é só do modelo e o carro de verdade é de outra cor.

                POR QUE OS SELOS SÃO OPACOS, e não texto branco com sombra: o que está por baixo
                pode ser foto escura, foto clara ou a silhueta sobre superfície de tema (claro OU
                escuro). Texto branco exige um véu preto forte, que fica sujo justamente quando não
                há foto. Selo opaco com token semântico lê igual nos quatro casos — e dispensa cor
                crua. Sobra só um véu suave embaixo, que assenta os selos e abafa o texto de
                propaganda que algumas fotos de imprensa têm gravado na lataria. */}
            <header className="relative shrink-0 border-b border-secondary bg-gradient-to-br from-secondary via-primary to-secondary">
                <VehiclePreview
                    brand={os.veiculo?.marca ?? ""}
                    modelFamily={os.veiculo?.familia ?? ""}
                    year={os.veiculo?.anoModelo ?? null}
                    imageUrl={os.veiculo?.imagemUrl ?? null}
                    category={os.veiculo?.categoria ?? "Car"}
                    size="lg"
                    // A bandeira do `VehiclePreview` nasce em `bottom-2 left-2`, exatamente onde o
                    // card põe a placa — as duas estavam uma por cima da outra. Aqui ela é
                    // posicionada à mão, no topo.
                    showLogo={false}
                    className={cx("rounded-none", BANNER)}
                />

                {/* Véu suave: só para assentar os selos de baixo. `pointer-events-none` porque
                    cobre a imagem inteira. */}
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/35 via-black/10 to-transparent"
                />

                <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
                    <BrandLogo brand={os.veiculo?.marca ?? ""} src={os.veiculo?.logoUrl ?? null} size="md" onPhoto />
                    <StatusBadge status={os.status} size="sm" />
                </div>

                <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
                    {os.veiculo && <PlateBadge plate={os.veiculo.placa} format={os.veiculo.formatoPlaca} size="md" />}
                    <SeloDoResponsavel mecanico={os.mecanico} />
                </div>
            </header>

            {/* ── Atraso: tarja de largura inteira, não um chip no meio de outros ───────────────
                Era um chip "Atrasada" disputando espaço com itens, peças e prazo, e o prazo ficava
                num canto, separado do atraso — dois pedaços do MESMO fato em lugares diferentes.
                Juntos numa tarja, o card atrasado se distingue de longe (é o que o mecânico procura
                primeiro) e o chip some da fila de baixo, que fica com três coisas em vez de cinco. */}
            {atrasada && (
                <p className="flex items-center gap-1.5 border-b border-secondary bg-error-primary px-4 py-2 text-sm font-semibold text-error-primary">
                    <AlertTriangle className="size-4 shrink-0" />
                    Atrasada{os.prazo ? ` · venceu ${prazoRelativo(os.prazo)}` : ""}
                </p>
            )}

            <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
                {/* Identidade em texto: modelo e cliente são UM bloco (que carro, de quem), com
                    espaço menor entre si do que até o resto do card.

                    A COR ENTRA AQUI, e não é enfeite: enquanto a foto for a do modelo, ela é o que
                    separa "o Argo" de "o Argo prata". Some quando o cadastro não tem a cor. */}
                <div className="flex flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 truncate text-lg font-semibold text-primary">
                            {nomeDoCarro(os.veiculo)}
                            {os.veiculo?.anoModelo ? ` · ${os.veiculo.anoModelo}` : ""}
                            {os.veiculo?.cor ? <span className="font-normal text-tertiary"> · {os.veiculo.cor}</span> : null}
                        </p>
                        <span className="mt-1 shrink-0 text-xs text-quaternary tabular-nums">#{os.numero}</span>
                    </div>

                    {/* Cliente e contato. Era telefone como ícone e WhatsApp como TEXTO, lado a
                        lado: dois pesos para duas ações irmãs. O componente usa o mesmo padrão do
                        card de cliente e monta os links em E.164 (o `replace(/\D/g,"")` daqui
                        errava número sem o país). */}
                    <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-sm text-tertiary">{nomeDoCliente(os.cliente)}</p>
                        <ContactActions nome={nomeDoCliente(os.cliente)} telefone={telefone} temWhatsApp={os.cliente?.temWhatsApp ?? false} />
                    </div>
                </div>

                {/* Queixa: duas linhas, nas palavras do cliente. A marca na lateral diz que o texto
                    é fala de outra pessoa, e é o que faz a queixa parar de parecer legenda da foto. */}
                {card.queixa && <p className="line-clamp-2 border-l-2 border-brand pl-3 text-sm text-secondary">{card.queixa}</p>}

                {/* Sinais lidos de longe. Tudo aqui é DETALHE: só o que o mecânico confere depois
                    de já saber qual carro é e se está atrasado. Por isso chip pequeno, e por isso
                    as horas apontadas entraram aqui — tinham uma linha inteira só para si. */}
                <div className="flex flex-wrap items-center gap-1.5">
                    {os.clienteAguardando && (
                        <Marca tom="warning" icone={User01}>
                            Cliente aguardando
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
                    {!cronometro.ativo && cronometro.minutosAcumulados > 0 && (
                        <Marca tom="neutro" icone={Clock}>
                            {duracaoLabel(cronometro.minutosAcumulados)} apontados
                        </Marca>
                    )}
                    {/* Sem atraso o prazo é informação calma, no canto. Com atraso ele já está na
                        tarja de cima — repetir aqui seria dizer a mesma coisa duas vezes. */}
                    {!atrasada && (
                        <span className="ml-auto flex items-center gap-1 text-xs text-tertiary">
                            <Clock className="size-3.5 shrink-0" />
                            {prazoRelativo(os.prazo)}
                        </span>
                    )}
                </div>

                {/* Cronômetro só quando é esta pessoa que está com o carro */}
                {cronometro.ativo && <Stopwatch startedAt={cronometro.inicioEm} accumulatedMinutes={cronometro.minutosAcumulados} readOnly />}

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
                            {/* Alvo de 56 px: o menu também é tocado com a mão suja. O anel é o que
                                faz dele um BOTÃO ao lado do primário, e não três pontos soltos no
                                branco — nada aqui pode depender de hover para ser descoberto.
                                O rótulo diz de qual OS é o menu: numa grade de vinte cards, vinte
                                "Abrir menu" iguais não dizem nada num leitor de tela. */}
                            <Dropdown.DotsButton
                                aria-label={`Mais ações da OS #${os.numero}`}
                                className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-primary ring-1 ring-secondary ring-inset hover:bg-primary_hover"
                            />
                            <Dropdown.Popover className="w-min">
                                <Dropdown.Menu
                                    onAction={(key) => {
                                        if (key === "peca") onPedirPeca();
                                        else if (key === "checklist") onChecklist();
                                        else if (key === "fotos") onFotos();
                                        else if (key === "atribuir") onAtribuir?.();
                                        else onAbrirOs();
                                    }}
                                >
                                    {/* Primeiro do menu quando existe: trocar o responsável é o que
                                        se procura com o carro parado na mão errada, e quem procura
                                        não quer caçar. Só aparece para quem pode atribuir — a tela
                                        decide, passando (ou não) o `onAtribuir`. */}
                                    {onAtribuir && <Dropdown.Item id="atribuir" icon={UserCheck01} label="Atribuir responsável" />}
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

/**
 * De quem é o carro, no banner.
 *
 * Primeiro nome, não o nome completo: é assim que se chama alguém na oficina, e "Diego" cabe onde
 * "Diego Nascimento da Silva" não cabe (390 px, dividindo a linha com a placa). A cor em volta é a
 * MESMA da agenda, então quem já olhou a agenda do dia reconhece a pessoa antes de ler.
 *
 * Sem responsável o selo não desaparece: carro sem dono é informação ACIONÁVEL para quem vê o pátio
 * inteiro — é o carro que ninguém pegou.
 */
function SeloDoResponsavel({ mecanico }: { mecanico: UsuarioResumo | null }) {
    const selo = "flex max-w-[60%] shrink items-center gap-1.5 rounded-full bg-primary/90 py-1 pr-2.5 pl-1 ring-1 ring-secondary ring-inset backdrop-blur-sm";

    if (!mecanico) {
        return (
            <span className={selo}>
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary">
                    <UserX01 className="size-3.5 text-fg-quaternary" />
                </span>
                <span className="truncate text-xs font-semibold text-tertiary">Sem responsável</span>
            </span>
        );
    }

    const primeiroNome = mecanico.nome.trim().split(/\s+/)[0] || mecanico.nome;

    return (
        <span className={selo} title={mecanico.nome}>
            <AvatarDoMecanico mecanico={mecanico} />
            <span className="truncate text-xs font-semibold text-primary">{primeiroNome}</span>
        </span>
    );
}

/**
 * Avatar do mecânico com a cor dele em volta.
 *
 * A cor é DADO (`AppUser.CalendarColor`, a mesma da agenda) e não cor de tema: vai em `style`, como
 * no card de agendamento. Como anel de `box-shadow` para não empurrar o layout em 2 px quando a
 * pessoa não tem cor definida.
 */
export function AvatarDoMecanico({ mecanico, size = "xs" }: { mecanico: UsuarioResumo; size?: "xs" | "sm" }) {
    return (
        <span className="inline-flex shrink-0 rounded-full" style={mecanico.cor ? { boxShadow: `0 0 0 2px ${mecanico.cor}` } : undefined}>
            <Avatar size={size} src={mecanico.avatarUrl ?? undefined} alt="" initials={iniciaisDoNome(mecanico.nome)} />
        </span>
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
