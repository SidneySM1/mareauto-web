// O DECK: um cartão por tela, rolagem com encaixe (TELAS §5.1 e §5.3).
//
// É a parte mais "aplicativo" do sistema, e também a mais fácil de errar. O que este componente
// resolve, e por que cada coisa está aqui:
//
// · `snap-y snap-mandatory` + `h-full` por cartão = um por tela, no gesto que todo mundo já conhece.
//   `h-full` E NÃO `h-dvh`: o deck não ocupa o viewport, ocupa o que sobra depois do cabeçalho e
//   dos banners — este comentário dizia "h-dvh por cartão" sobre código que usa `h-full` desde
//   12/12/2026, e foi corrigido em 13/12 junto com `docs/CONTEXTO.md` §5.3.
//   `overscroll-contain` evita que o deck arraste a página atrás dele.
// · SEM SWIPE HORIZONTAL (TELAS §5.3). Deslizar para o lado mandaria mensagem a um cliente por
//   engano, com a mão suja de graxa. Pular é explícito, num botão.
// · ROLAR NÃO PULA: só registra exibição, em lote. Um POST por cartão rolado gastaria o 4G do
//   mecânico sem precisar.
// · `prefers-reduced-motion`: o encaixe sai e aparecem botões Anterior/Próximo. Quem enjoa com
//   movimento não deveria ter de escolher entre usar o Radar e passar mal.
// · PRÉ-CARREGA as 3 imagens seguintes (`<link rel="preload">`): no 4G do pátio a foto é o que
//   demora, e ela é metade do cartão.
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import type { CartaoDoRadar } from "@/lib/api/radar";

export interface ReelsDeckProps {
    cartoes: CartaoDoRadar[];
    /** Índice do cartão em foco (controlado pela página, que também ouve o teclado). */
    ativo: number;
    onAtivoChange: (indice: number) => void;
    /** Chamado quando um cartão aparece pela primeira vez (a página junta e manda em lote). */
    onExibido?: (id: string) => void;
    /** Rodapé do deck quando a fila acaba (botões de gerar mais / ver as que pulei). */
    rodape?: ReactNode;
    children: (cartao: CartaoDoRadar, indice: number) => ReactNode;
}

/** Quantas imagens à frente são pré-carregadas (TELAS §5.3). */
export const IMAGENS_PRE_CARREGADAS = 3;

/** A variável CSS que carrega o quanto do cartão está à vista (1 = inteiro, 0 = saiu). */
export const VAR_VISIVEL = "--radar-visivel";

/**
 * Quanto o rodapé de ações aparece, dado QUANTO do cartão está na tela.
 *
 * <b>Por que existe:</b> no celular o rodapé (Pular · Match · Mais) fica colado na base do cartão,
 * e durante a rolagem ele passa bem debaixo do polegar — que é exatamente onde o dedo está, porque
 * foi ele quem empurrou. Match manda mensagem para um cliente de verdade; errar ali é caro.
 *
 * A curva é deliberada: o rodapé fica CHEIO enquanto o cartão está confortavelmente na tela
 * (acima de 85%) e some por completo na metade. Não é linear porque linear deixaria o botão em
 * 70% de opacidade — visível, clicável e já fora de lugar, o pior dos dois mundos. Assim ele
 * responde ao gesto desde o começo e vira "não dá para tocar" bem antes de confundir.
 *
 * Volta sozinho ao rolar de volta: é uma função da posição, não um estado com memória.
 */
export function opacidadeDoRodape(visivel: number): number {
    if (!Number.isFinite(visivel)) return 1;
    const limpo = Math.min(Math.max(visivel, 0), 1);
    if (limpo >= 0.85) return 1;
    if (limpo <= 0.5) return 0;
    return (limpo - 0.5) / 0.35;
}

/** `prefers-reduced-motion` como hook: inicia em `false` e lê no efeito (seguro fora do navegador). */
export function usePrefersReducedMotion() {
    const [reduzir, setReduzir] = useState(false);

    useEffect(() => {
        if (typeof window === "undefined" || !window.matchMedia) return;
        const query = window.matchMedia("(prefers-reduced-motion: reduce)");
        setReduzir(query.matches);
        const ouvir = (e: MediaQueryListEvent) => setReduzir(e.matches);
        query.addEventListener("change", ouvir);
        return () => query.removeEventListener("change", ouvir);
    }, []);

    return reduzir;
}

export function ReelsDeck({ cartoes, ativo, onAtivoChange, onExibido, rodape, children }: ReelsDeckProps) {
    const container = useRef<HTMLDivElement>(null);
    const reduzirMovimento = usePrefersReducedMotion();
    const jaExibidos = useRef(new Set<string>());

    // Quem decide o cartão ativo é o SCROLL, não o clique: o observador avisa qual está na tela, e a
    // página usa isso para o painel lateral e para os atalhos de teclado.
    useEffect(() => {
        const raiz = container.current;
        if (!raiz || typeof IntersectionObserver === "undefined") return;

        const observador = new IntersectionObserver(
            (entradas) => {
                for (const entrada of entradas) {
                    if (!entrada.isIntersecting || entrada.intersectionRatio < 0.6) continue;

                    const indice = Number((entrada.target as HTMLElement).dataset.indice);
                    if (Number.isNaN(indice)) continue;

                    onAtivoChange(indice);

                    const id = (entrada.target as HTMLElement).dataset.sugestaoId;
                    if (id && !jaExibidos.current.has(id)) {
                        jaExibidos.current.add(id);
                        onExibido?.(id);
                    }
                }
            },
            { root: raiz, threshold: [0.6] },
        );

        for (const filho of Array.from(raiz.querySelectorAll<HTMLElement>("[data-indice]"))) observador.observe(filho);
        return () => observador.disconnect();
    }, [cartoes, onAtivoChange, onExibido]);

    // O ESMAECER DO RODAPÉ. Um segundo observador, com degraus finos, escreve a opacidade numa
    // VARIÁVEL CSS do próprio elemento — sem `setState`, porque isto dispara dezenas de vezes por
    // gesto e um re-render por degrau derrubaria o encaixe no celular do pátio.
    //
    // Fora com `prefers-reduced-motion`: ali não há encaixe nem cartão passando pelo polegar, e
    // quem pediu menos movimento não deve ganhar um elemento que pisca.
    useEffect(() => {
        const raiz = container.current;
        if (!raiz || reduzirMovimento || typeof IntersectionObserver === "undefined") return;

        const degraus = Array.from({ length: 21 }, (_, i) => i / 20);
        const observador = new IntersectionObserver(
            (entradas) => {
                for (const entrada of entradas) {
                    const alvo = entrada.target as HTMLElement;
                    alvo.style.setProperty(VAR_VISIVEL, String(opacidadeDoRodape(entrada.intersectionRatio)));
                }
            },
            { root: raiz, threshold: degraus },
        );

        for (const filho of Array.from(raiz.querySelectorAll<HTMLElement>("[data-indice]"))) observador.observe(filho);
        return () => observador.disconnect();
    }, [cartoes, reduzirMovimento]);

    // Mudança de índice vinda do TECLADO (↑/↓, J/K) rola o deck até o cartão.
    const irPara = useCallback(
        (indice: number) => {
            const raiz = container.current;
            if (!raiz) return;
            const alvo = raiz.querySelector<HTMLElement>(`[data-indice="${indice}"]`);
            alvo?.scrollIntoView({ behavior: reduzirMovimento ? "auto" : "smooth", block: "start" });
        },
        [reduzirMovimento],
    );

    useEffect(() => {
        irPara(ativo);
        // Só quando o índice muda por fora (teclado/avanço após Match); o scroll do dedo não entra aqui.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ativo]);

    const paraPreCarregar = useMemo(
        () =>
            cartoes
                .slice(ativo + 1, ativo + 1 + IMAGENS_PRE_CARREGADAS)
                .map((c) => c.veiculo?.imagemUrl)
                .filter((url): url is string => !!url),
        [cartoes, ativo],
    );

    return (
        <>
            {/* Pré-carga das próximas fotos: fora da árvore visível, sem custo de layout. */}
            {paraPreCarregar.map((url) => (
                <link key={url} rel="preload" as="image" href={url} />
            ))}

            <div
                ref={container}
                data-testid="radar-deck"
                // `h-full` E NÃO `h-dvh`. O deck não ocupa a tela: ocupa o que sobra DEPOIS do
                // cabeçalho e dos banners, que são irmãos dele na mesma coluna. Com `h-dvh` ele
                // ficava exatamente a altura deles mais alto que o próprio espaço — medido em
                // 12/12/2026: espaço 580 px, deck 674 px, transbordo 94 px.
                //
                // O estrago não era o deck: era o PAI, que é `overflow-hidden`. `overflow:hidden`
                // não impede rolagem por programa, e o navegador rola esse contêiner sozinho ao
                // trazer para a vista o cartão que recebeu foco. Ele rolava os mesmos 94 px, e
                // junto iam embora o cabeçalho inteiro — com o X de "Sair do Radar" parando em
                // −86 px — e o topo do painel lateral, onde ficam as abas do veículo. Sem barra
                // de rolagem à vista e sem erro: a tela simplesmente não tinha mais saída.
                className={
                    reduzirMovimento
                        ? "h-full overflow-y-auto overscroll-contain"
                        : "h-full snap-y snap-mandatory overflow-y-scroll overscroll-contain scrollbar-hide!"
                }
            >
                {cartoes.map((cartao, indice) => (
                    <div
                        key={cartao.id}
                        data-indice={indice}
                        data-sugestao-id={cartao.id}
                        // Cada item é UMA tela do deck: `h-full` faz o encaixe parar no lugar
                        // certo. Com movimento reduzido o item cresce (os botões Anterior/Próxima
                        // entram abaixo do cartão), então ali é piso, não altura fixa.
                        className={reduzirMovimento ? "min-h-full" : "h-full snap-start snap-always"}
                    >
                        {children(cartao, indice)}

                        {/* Com movimento reduzido o encaixe sai; estes botões são a navegação. */}
                        {reduzirMovimento && (
                            <div className="flex items-center justify-between gap-3 px-4 pb-6">
                                <Button
                                    color="secondary"
                                    size="lg"
                                    className="min-h-11 flex-1"
                                    iconLeading={ChevronUp}
                                    isDisabled={indice === 0}
                                    onClick={() => onAtivoChange(Math.max(indice - 1, 0))}
                                >
                                    Anterior
                                </Button>
                                <Button
                                    color="secondary"
                                    size="lg"
                                    className="min-h-11 flex-1"
                                    iconTrailing={ChevronDown}
                                    isDisabled={indice >= cartoes.length - 1}
                                    onClick={() => onAtivoChange(Math.min(indice + 1, cartoes.length - 1))}
                                >
                                    Próxima
                                </Button>
                            </div>
                        )}
                    </div>
                ))}

                {rodape && <div className="flex min-h-full snap-start items-center justify-center p-6">{rodape}</div>}
            </div>
        </>
    );
}
