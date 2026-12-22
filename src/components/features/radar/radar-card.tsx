// O CARTÃO do Radar — a tela mais vista da feature (TELAS §5.2).
//
// Três decisões de desenho que valem a pena justificar:
//
// 1. METADE SUPERIOR É A FOTO DO MODELO. O mecânico reconhece o carro antes de ler qualquer coisa,
//    e o dono pediu uma tela bonita. A foto vem da rota anônima do próprio backend, com fade-in e
//    silhueta por categoria quando não há imagem — nunca um retângulo vazio.
//
// 2. O DEGRADÊ DO RADAR É ACENTO, NÃO PAPEL DE PAREDE. Ele aparece na headline (`text-radar`), no
//    botão de Match (`bg-radar glow-radar`) e na borda do cartão em foco (`ring-radar`). O CORPO do
//    cartão fica em tokens semânticos (`text-primary`, `text-tertiary`), porque isso é lido no sol
//    do pátio, em celular, por quem está com a mão suja — contraste primeiro, estilo depois.
//
// 3. OS ALVOS DO RODAPÉ SÃO GRANDES (Pular 56 px, Match 64 px) e ficam LONGE um do outro: a ação
//    que manda mensagem para um cliente não pode estar a um polegar de distância da que descarta.
import { type FC, type MouseEvent as ReactMouseEvent, useEffect, useState } from "react";
import { Calendar, Car01, Clock, DotsHorizontal, Heart, SkipForward, XClose, Zap } from "@untitledui/icons";
import { Button as AriaButton } from "react-aria-components";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { SelosDoCliente } from "@/components/features/niveis/selo-de-nivel";
import { EvidenceChip } from "@/components/features/radar/evidence-chip";
import { BrandLogo } from "@/components/shared/brand-logo";
import { PlateBadge } from "@/components/shared/plate-badge";
import { SilhuetaDoVeiculo } from "@/components/shared/vehicle-preview";
import type { CartaoDoRadar } from "@/lib/api/radar";
import { RADAR_PRIORITY_CHIP, RADAR_TEXTS } from "@/lib/labels/radar";
import { VAR_VISIVEL } from "@/components/features/radar/reels-deck";
import { cx } from "@/utils/cx";

export interface RadarCardProps {
    cartao: CartaoDoRadar;
    /** `deck` = uma tela por cartão; `lista` = card compacto do modo lista. */
    variante?: "deck" | "lista";
    /** Cartão em foco no deck: ganha a borda no degradê e o brilho. */
    ativo?: boolean;
    /**
     * Modo FOCO (dentro do `RadarFocusModal`): a descrição aparece inteira e os chips/tarjas saem
     * do cartão — lá eles ficam nas laterais. O formato do cartão é o mesmo; só o miolo respira.
     */
    expandido?: boolean;
    /** Abre o foco. Chamado pelo "Ver mais" e pelo clique no cartão fora dos botões. */
    onAbrirFoco?: () => void;
    enviando?: boolean;
    /** Texto de sucesso depois do Match ("Enviado para Sidney · OS #1234 em Contato"). */
    sucesso?: string | null;
    onMatch?: () => void;
    onPular?: () => void;
    onAdiar?: () => void;
    onNaoSeAplica?: () => void;
    onVerVeiculo?: () => void;
    onAbrirOs?: (osId: string) => void;
    className?: string;
}

/** Quantos chips de evidência cabem antes de a linha virar rolagem (TELAS §5.2: até 4). */
const MAXIMO_DE_CHIPS = 4;

/** "cerca de 148 mil km" — é como se fala de km projetado, sem fingir precisão. */
function kmTexto(cartao: CartaoDoRadar) {
    const km = cartao.kmEstimado ?? cartao.veiculo?.kmAtual ?? 0;
    if (km <= 0) return null;
    const emMil = Math.round(km / 1000);
    const formatado = km < 1000 ? `${km} km` : `${emMil.toLocaleString("pt-BR")} mil km`;
    return cartao.kmEhEstimado ? `cerca de ${formatado}` : formatado;
}

/** "há 9 meses", "há 12 dias" — distância da última visita, em palavras. */
function desde(iso: string | null | undefined) {
    if (!iso) return null;
    const data = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
    if (Number.isNaN(data.getTime())) return null;

    const dias = Math.floor((Date.now() - data.getTime()) / 86_400_000);
    if (dias < 0) return null;
    if (dias <= 1) return "hoje";
    if (dias < 30) return `há ${dias} dias`;

    const meses = Math.floor(dias / 30);
    if (meses < 12) return `há ${meses} ${meses === 1 ? "mês" : "meses"}`;

    const anos = Math.floor(meses / 12);
    const resto = meses % 12;
    return resto === 0 ? `há ${anos} ${anos === 1 ? "ano" : "anos"}` : `há ${anos}a ${resto}m`;
}

/**
 * Uma coluna do rodapé de ações, no mesmo idioma da `BottomTabBar`: ícone em cima, rótulo pequeno
 * embaixo, centralizado. Fica numa constante porque são três botões de tipos DIFERENTES — um
 * `<button>`, outro `<button>` e o gatilho do menu, que é um `Button` do react-aria — e repetir a
 * lista de classes em cada um é como as três alturas diferentes apareceram da última vez.
 *
 * `text-[11px]` é o mesmo da barra inferior, não um número escolhido aqui: é o tamanho que o app
 * já usa para rótulo debaixo de ícone, e manter igual é o que faz a tela parecer do mesmo sistema.
 */
const COLUNA =
    "flex flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-center text-[11px] font-medium leading-tight outline-focus-ring transition focus-visible:outline-2";

export function RadarCard({
    cartao,
    variante = "deck",
    ativo = false,
    expandido = false,
    enviando = false,
    sucesso = null,
    onAbrirFoco,
    onMatch,
    onPular,
    onAdiar,
    onNaoSeAplica,
    onVerVeiculo,
    onAbrirOs,
    className,
}: RadarCardProps) {
    const deck = variante === "deck";
    const veiculo = cartao.veiculo;
    const cliente = cartao.cliente;
    const [imagemOk, setImagemOk] = useState<"carregando" | "ok" | "falhou">(veiculo?.imagemUrl ? "carregando" : "falhou");
    // Imagem quase quadrada é logo da marca, não foto do carro — ver o onLoad abaixo.
    const [quadrada, setQuadrada] = useState(false);

    const abrirFoco = onAbrirFoco ?? (() => {});

    /**
     * Clique no cartão abre o foco — MENOS em cima de botão, link ou qualquer coisa clicável.
     * Sem este `closest`, tocar em "Pular" abriria o foco junto, e tocar num chip de evidência
     * abriria a OS E o foco.
     *
     * O `<article>` continua sendo `<article>`, sem `role="button"`: ele tem botões dentro, e
     * elemento clicável dentro de elemento clicável é armadilha de leitor de tela. O clique no
     * cartão é conveniência de mouse/dedo; quem navega por teclado chega pelo "Ver mais", que é um
     * botão de verdade.
     */
    function cliqueNoCartao(e: ReactMouseEvent<HTMLElement>) {
        if (!onAbrirFoco || expandido) return;
        if ((e.target as HTMLElement).closest("button, a, input, select, textarea, [role='button']")) return;
        onAbrirFoco();
    }

    useEffect(() => {
        setImagemOk(veiculo?.imagemUrl ? "carregando" : "falhou");
        setQuadrada(false);
    }, [veiculo?.imagemUrl]);

    const km = kmTexto(cartao);
    const ultimaVisita = desde(cliente?.ultimaVisitaEm);
    const linhaDoVeiculo = [
        veiculo ? `${veiculo.familia}${veiculo.anoModelo ? ` ${veiculo.anoModelo}` : ""}` : null,
        veiculo?.placaFormatada || null,
        km,
        ultimaVisita ? `última visita ${ultimaVisita}` : null,
    ]
        .filter(Boolean)
        .join(" · ");

    const chips = cartao.sinais.slice(0, MAXIMO_DE_CHIPS);
    // O BOTÃO É SEMPRE O MATCH, com o aviso entre parênteses (pedido do dono, 13/12/2026).
    //
    // Antes ele trocava de nome E de cor ("Registrar contato", `bg-brand-solid`), o que fazia parecer
    // outra ação — e não é: o clique é o mesmo `onMatch`, abre a mesma OS em Contato, com o mesmo
    // rascunho de orçamento. A única diferença é que nenhuma mensagem é enfileirada, e isso é um
    // detalhe do envio, não uma segunda função.
    //
    // O que se perde: a cor deixa de avisar à distância que aquele cartão não fala com o cliente.
    // Quem avisa agora é o próprio rótulo e a tarja amarela do `SeloDeContato`, que diz QUAL dos três
    // motivos é — cadastro sem telefone, telefone que não é WhatsApp, ou recusa de verdade. A cor
    // nunca disse qual deles era.
    //
    // "(sem contato)" vale para os três: a OS abre sem que ninguém tenha falado com o cliente.
    const rotuloDoMatch = cartao.enviavel ? "Match" : "Match (sem contato)";

    return (
        <article
            data-sugestao={cartao.id}
            aria-label={cartao.headline}
            onClick={cliqueNoCartao}
            className={cx(
                "relative flex flex-col overflow-hidden bg-primary",
                expandido
                    ? // No foco quem manda na altura é o modal: o cartão ocupa o que recebeu.
                      "h-full max-h-[85dvh] rounded-2xl shadow-xl"
                    : deck
                      ? // Uma sugestão por tela, rolagem com encaixe (TELAS §5.1).
                        //
                        // `h-full` E NÃO `h-dvh`: a "tela" do deck é o espaço que sobra depois do
                        // cabeçalho e dos banners, não o viewport. Com `h-dvh` o cartão ficava mais
                        // alto que o próprio deck e empurrava o pai `overflow-hidden` a rolar — o
                        // cabeçalho saía de vista com o X de "Sair do Radar" junto. 12/12/2026.
                        "h-full w-full snap-start snap-always lg:h-auto lg:max-h-[85vh] lg:rounded-2xl lg:shadow-xl"
                      : "h-full rounded-2xl ring-1 ring-secondary ring-inset",
                deck && ativo && !expandido && "lg:ring-radar lg:glow-radar",
                onAbrirFoco && !expandido && "cursor-pointer",
                className,
            )}
        >
            {/* ── Metade superior: a foto do modelo ───────────────────────── */}
            {/* 40% DO CARTÃO, não 40% da tela. Com `42dvh` a foto era medida contra o viewport
                enquanto o cartão passava a medir o espaço do deck — proporções diferentes, e no
                celular a foto comia mais da metade do que sobrava para o texto.

                A porcentagem só resolve se o CARTÃO tiver altura definida, e isso depende de
                quem o embrulha: até 13/12/2026 a caixa do deck era `w-full` sem altura, o
                `h-full` do `<article>` caía em `auto` e esta linha caía junto — a foto passava a
                assumir a proporção do arquivo (medidos 193 a 382 px em 390 px de largura, um
                valor por carro). Ver o comentário em `pages/radar/index.tsx`. */}
            <div className={cx("relative shrink-0 overflow-hidden bg-secondary", deck ? "h-2/5 min-h-45 lg:h-64" : "h-36")}>
                {veiculo?.imagemUrl && imagemOk !== "falhou" && (
                    <img
                        src={veiculo.imagemUrl}
                        alt={`Foto de um ${veiculo.marca} ${veiculo.familia}`}
                        loading="eager"
                        decoding="async"
                        onLoad={(e) => {
                            // Nem toda "foto do modelo" é foto. A Wikipédia devolve, para alguns
                            // modelos, o LOGO da marca como imagem do artigo — e um logo recortado
                            // com `object-cover` numa faixa alta vira uma parede de marca que
                            // engole o cartão. Foto de carro é larga (perto de 4:3 ou mais); logo é
                            // quadrado. Abaixo de 1,2:1 o tratamento muda para caber inteiro, sobre
                            // o degradê discreto do Radar: continua informando a marca, sem fingir
                            // que é a foto do carro.
                            const img = e.currentTarget;
                            setQuadrada(img.naturalHeight > 0 && img.naturalWidth / img.naturalHeight < 1.2);
                            setImagemOk("ok");
                        }}
                        onError={() => setImagemOk("falhou")}
                        className={cx(
                            "size-full transition-opacity duration-300 motion-reduce:transition-none",
                            quadrada ? "bg-radar-soft object-contain p-6" : "object-cover",
                            imagemOk === "ok" ? "opacity-100" : "opacity-0",
                        )}
                    />
                )}

                {imagemOk !== "ok" && (
                    <div className="absolute inset-0 flex items-center justify-center">
                        <SilhuetaDoVeiculo category={veiculo?.categoria} className="h-1/2 w-full text-fg-quaternary" />
                    </div>
                )}

                {/* Degradê para o fundo: faz a foto "cair" no cartão em vez de terminar numa linha. */}
                <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-b from-transparent to-primary" aria-hidden="true" />

                <div className="absolute top-3 left-3">
                    <BrandLogo brand={veiculo?.marca} src={veiculo?.logoUrl} size={deck ? "md" : "sm"} onPhoto />
                </div>

                <div className="absolute top-3 right-3">
                    <PlateBadge plate={veiculo?.placa} format={veiculo?.formatoPlaca} size={deck ? "md" : "sm"} />
                </div>

                <span
                    className={cx(
                        "absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold shadow-xs",
                        RADAR_PRIORITY_CHIP[cartao.prioridade],
                    )}
                >
                    <Zap className="size-3" />
                    {cartao.prioridadeRotulo}
                </span>
            </div>

            {/* ── Corpo ──────────────────────────────────────────────────── */}
            {/* `min-h-0 flex-1 overflow-hidden`: quando o espaço aperta (celular curto, barra de
                endereço aberta), é o CORPO que cede. A foto tem piso (`min-h-45`) e o rodapé é
                `shrink-0` — sem o `min-h-0` o corpo se recusaria a encolher abaixo do conteúdo e
                empurraria o rodapé de ações para fora da tela, que é o defeito que isto evita. */}
            <div className={cx("flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden px-4", deck ? "pt-1 pb-2" : "py-3")}>
                {/* `text-radar` recorta o degradê no texto: é o único lugar do corpo com cor de marca. */}
                <h2 className={cx("text-radar font-semibold", deck ? "text-xl lg:text-2xl" : "text-md")}>{cartao.headline}</h2>

                <p className="text-sm text-tertiary">{linhaDoVeiculo}</p>

                {cliente && (
                    <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-secondary">
                        <span className="min-w-0 truncate font-medium text-primary">{cliente.nome}</span>
                        {/* Selo de nível, embutido no cartão (API §25; NIVEIS §1.5). É o lugar em que
                            o nível mais vale: o cartão É a decisão de ligar ou não para o cliente.
                            `sm` e `flex-wrap` para não empurrar a contagem de serviços em 390 px. */}
                        <SelosDoCliente selo={cliente.selo} nomeVip={cliente.selo?.vipNome} corVip={cliente.selo?.vipCor} size="sm" />
                        {cliente.totalOs > 0 && (
                            <span className="text-tertiary">
                                · {cliente.totalOs} {cliente.totalOs === 1 ? "serviço" : "serviços"} na oficina
                            </span>
                        )}
                    </p>
                )}

                {/* ── Descrição: UMA linha, e o resto no foco ──────────────
                    Antes eram 3 linhas com "ver mais" que expandia aqui dentro, e aí a descrição
                    disputava altura com os chips e as tarjas no mesmo cartão. Uma linha + "Ver mais"
                    devolve o espaço para o que identifica o veículo, e o texto inteiro ganha uma
                    tela só dele. */}
                {expandido ? (
                    <div className="min-h-0 flex-1 overflow-y-auto">
                        <p className="text-md whitespace-pre-line text-secondary">{cartao.body}</p>
                    </div>
                ) : (
                    <div className="flex items-baseline gap-1.5">
                        <p className="line-clamp-1 min-w-0 flex-1 text-md text-secondary">{cartao.body}</p>
                        {/* "Ver mais" só existe se houver foco para abrir: botão que não faz nada é
                            pior que texto cortado. Sem ele, a linha única continua valendo — o resto
                            da descrição aparece na ficha do veículo. */}
                        {onAbrirFoco && (
                            <button
                                type="button"
                                onClick={abrirFoco}
                                // ALVO DE 44 PX SEM GASTAR 44 PX DE CARTÃO (CONTEXTO §5.3).
                                //
                                // Medido em 390 px: este botão tinha 58×20, e 20 px é metade do
                                // mínimo que o projeto exige para dedo. Crescer a linha custaria
                                // 24 px de altura em cada um dos dez cartões, tirados da foto e
                                // da descrição — num celular de 640 px o cartão não tem esses
                                // 24 px para dar. `min-h-11` com `-my-3` resolve as duas coisas:
                                // a CAIXA do botão fica com 44 px (é ela que o dedo acerta e é
                                // ela que a régua mede), e a margem negativa devolve os 24 px ao
                                // fluxo, então a linha continua com 20 px de altura. Dá para
                                // fazer porque a coluna à direita desta linha está vazia: o
                                // trilho de chips abaixo termina muito antes desta borda.
                                className="-my-3 flex min-h-11 shrink-0 items-center px-1 text-sm font-medium text-brand-secondary outline-focus-ring focus-visible:outline-2"
                            >
                                Ver mais
                            </button>
                        )}
                    </div>
                )}

                {/* Chips de evidência e tarjas SAEM no modo foco: lá eles ficam nas laterais, para a
                    descrição ter a tela. Ver `radar-focus-modal.tsx`. */}
                {!expandido && chips.length > 0 && (
                    <div className="-mx-4 scrollbar-hide! flex gap-2 overflow-x-auto px-4 pb-1">
                        {chips.map((sinal) => (
                            <EvidenceChip key={`${sinal.code}-${sinal.sourceEntityId ?? ""}`} sinal={sinal} onAbrirOs={onAbrirOs} />
                        ))}
                    </div>
                )}

                {!expandido && (
                    <div className="flex flex-wrap items-center gap-2">
                        {cartao.iaFallback && <Selo icone={Clock} texto={RADAR_TEXTS.chipAutomatico} />}
                        <SeloDeContato cartao={cartao} />
                        {cartao.servicosSugeridos.length > 0 && (
                            <Selo
                                icone={Car01}
                                texto={`${cartao.servicosSugeridos.length} ${cartao.servicosSugeridos.length === 1 ? "serviço sugerido" : "serviços sugeridos"}`}
                            />
                        )}
                    </div>
                )}
            </div>

            {/* ── Rodapé de ações ────────────────────────────────────────── */}
            <footer
                data-testid="radar-acoes"
                className={cx(
                    "shrink-0 border-t border-secondary bg-primary px-4 pt-3",
                    deck ? "pb-[max(0.75rem,env(safe-area-inset-bottom))]" : "mt-auto pb-3",
                )}
            >
                {sucesso ? (
                    <p className="flex min-h-14 items-center justify-center gap-2 text-center text-md font-medium text-success-primary">
                        <Heart className="size-5 shrink-0" />
                        {sucesso}
                    </p>
                ) : (
                    // RODAPÉ EM COLUNAS, no idioma da barra inferior do app (13/12/2026): ícone em
                    // cima, rótulo pequeno embaixo, colunas de mesma largura. Antes eram botões com
                    // o texto ao lado do ícone e larguras diferentes (`flex-1` contra `flex-[1.4]`),
                    // mais um "⋮" estreito na ponta — três alturas e três formas na mesma linha, que
                    // é o que fazia a barra parecer desalinhada.
                    //
                    // A HIERARQUIA NÃO SE PERDEU, só mudou de veículo: o Match continua sendo o
                    // único preenchido, com o degradê do Radar e o brilho. Era largura; agora é cor.
                    // Isso importa porque é a ação que FALA COM O CLIENTE — e a coluna igual não a
                    // torna mais fácil de errar, já que ela abre a prévia em vez de enviar.
                    //
                    // `grid-cols-3` e não `flex`: coluna de grade tem largura igual por construção,
                    // então "Match (sem contato)" (19 caracteres) não empurra os vizinhos como
                    // empurrava antes. Ele quebra em duas linhas dentro da própria coluna.
                    // O RODAPÉ ESMAECE AO ROLAR (15/12/2026, a pedido do dono). A opacidade vem
                    // da variável que o `ReelsDeck` escreve conforme o cartão sai da tela — cheia
                    // enquanto ele está confortavelmente à vista, zero na metade. É função da
                    // POSIÇÃO: volta sozinha ao rolar de volta, sem estado nenhum aqui.
                    //
                    // E `pointer-events-none` quando o cartão não é o ativo, porque opacidade 0
                    // NÃO impede clique: no celular estes botões passam debaixo do polegar que
                    // acabou de empurrar o cartão, e o Match manda mensagem a um cliente de
                    // verdade. Sumir de vista sem sumir do toque seria o pior dos dois mundos.
                    <div
                        className={cx(
                            "grid grid-cols-3 items-stretch gap-1",
                            deck && "transition-opacity duration-150 motion-reduce:opacity-100!",
                            deck && !ativo && "pointer-events-none",
                        )}
                        style={deck ? { opacity: `var(${VAR_VISIVEL}, 1)` } : undefined}
                    >
                        <button
                            type="button"
                            onClick={onPular}
                            disabled={enviando}
                            className={cx(
                                COLUNA,
                                // `bg-secondary_hover` e não `bg-primary_hover`: o rodapé já está
                                // sobre a superfície primária, e o tom de hover dela é quase o
                                // mesmo fundo — o dono olhou e disse que "não tá tendo hover".
                                // Tinha; não dava para ver.
                                "text-secondary hover:bg-secondary_hover hover:text-primary disabled:cursor-not-allowed disabled:opacity-50",
                                deck ? "min-h-14" : "min-h-11",
                            )}
                        >
                            <SkipForward className="size-6 shrink-0" />
                            <span>Pular</span>
                        </button>

                        {/* O botão que fala com o cliente: degradê do Radar + brilho. */}
                        <button
                            type="button"
                            onClick={onMatch}
                            disabled={enviando}
                            className={cx(
                                COLUNA,
                                // O Match não tinha hover NENHUM: `bg-radar` é um `background-image`
                                // (degradê), e mudar cor de fundo não o afeta. `brightness` afeta.
                                "bg-radar text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70",
                                deck ? "min-h-14 glow-radar" : "min-h-11",
                            )}
                        >
                            <Heart className="size-6 shrink-0" />
                            <span className="text-balance">{rotuloDoMatch}</span>
                        </button>

                        {/* Adiar, Não se aplica e Ver veículo vivem aqui. São ações de MENOS
                            frequência que Pular e Match, e no deck elas eram a segunda linha do
                            rodapé — altura tirada da foto e da descrição, pelo que quase ninguém
                            toca. Agora é a terceira coluna, com rótulo: um "⋮" sem palavra não diz
                            que existem mais ações, e era o único alvo da linha sem nome. */}
                        <Dropdown.Root>
                            <AriaButton
                                aria-label="Mais ações desta sugestão"
                                className={cx(COLUNA, "text-secondary hover:bg-secondary_hover hover:text-primary", deck ? "min-h-14" : "min-h-11")}
                            >
                                <DotsHorizontal className="size-6 shrink-0" />
                                <span>Mais</span>
                            </AriaButton>
                            <Dropdown.Popover className="w-min">
                                <Dropdown.Menu
                                    onAction={(chave) => {
                                        if (chave === "adiar") onAdiar?.();
                                        else if (chave === "nao-se-aplica") onNaoSeAplica?.();
                                        else onVerVeiculo?.();
                                    }}
                                >
                                    <Dropdown.Item id="adiar" icon={Calendar} label="Adiar" />
                                    <Dropdown.Item id="nao-se-aplica" icon={XClose} label="Não se aplica" />
                                    <Dropdown.Item id="veiculo" icon={Car01} label="Ver veículo" />
                                </Dropdown.Menu>
                            </Dropdown.Popover>
                        </Dropdown.Root>
                    </div>
                )}
            </footer>
        </article>
    );
}

/**
 * A tarja de por que o Match não manda mensagem — e o TEXTO vem do servidor (`motivoNaoEnviavel`),
 * não de dedução aqui.
 *
 * Isto já esteve errado e de um jeito que ofende o cliente: a tela decidia por `temWhatsApp`, que
 * nasce `true` no cadastro, então quem não tinha telefone NENHUM aparecia como "Não quer mensagens".
 * A recepção ia procurar uma recusa que nunca houve. "Não quer mensagens" só sai quando o cliente
 * tem telefone, tem WhatsApp e ainda assim pediu para não receber — as outras duas são cadastro
 * para alguém completar.
 *
 * Exportado porque o modo foco mostra a mesma tarja na lateral.
 */
export function SeloDeContato({ cartao }: { cartao: CartaoDoRadar }) {
    if (cartao.enviavel || !cartao.motivoNaoEnviavel) return null;

    const texto =
        cartao.motivoNaoEnviavel === "sem_contato"
            ? RADAR_TEXTS.semContato
            : cartao.motivoNaoEnviavel === "sem_whatsapp"
              ? RADAR_TEXTS.semWhatsappNoCliente
              : RADAR_TEXTS.semAutorizacao;

    return <Selo icone={XClose} texto={texto} tom="aviso" />;
}

export function Selo({ icone: Icone, texto, tom = "neutro" }: { icone: FC<{ className?: string }>; texto: string; tom?: "neutro" | "aviso" }) {
    return (
        <span
            className={cx(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                tom === "aviso" ? "ring-warning_subtle bg-warning-primary text-warning-primary" : "bg-secondary text-tertiary ring-secondary",
            )}
        >
            <Icone className="size-3" />
            {texto}
        </span>
    );
}
