// A COLHEITA: o que roda dentro do navegador para medir a árvore.
//
// `coletarDoDom` é passada para `page.evaluate()`, que serializa a FUNÇÃO e a executa na página.
// Por isso ela não pode referenciar nada de fora dela mesma — nem import, nem constante do
// módulo, nem função auxiliar vizinha. Tudo vive aninhado dentro, e é por isso que o arquivo
// parece grande para o que faz. Os únicos imports são de TIPO, que o transpilador apaga.
//
// A divisão de trabalho é deliberada: AQUI só se colhe (números e strings do DOM), em
// `medidas.ts` só se julga. Julgar não toca no navegador, então o Vitest testa as regras.
import type { Coleta } from "./medidas";

/** Teto de elementos por página. Protege contra uma tabela enorme travar o `evaluate`. */
export const TETO_DE_ELEMENTOS = 4000;

export function coletarDoDom(teto: number): Coleta {
    // ── Seletores e listas, declarados dentro porque a função é serializada ──
    const SELETOR_INTERATIVO =
        'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitem"], [role="option"], [role="link"], [role="combobox"]';
    const SELETOR_DE_ALVO_AMPLIADO = 'label, button, a[href], [role="button"], [role="menuitem"], [role="option"]';
    const IGNORADAS = new Set(["SCRIPT", "STYLE", "LINK", "META", "TITLE", "HEAD", "NOSCRIPT", "TEMPLATE", "BR", "DEFS", "PATH", "G", "CIRCLE", "RECT", "LINE", "POLYGON", "POLYLINE", "ELLIPSE", "USE", "CLIPPATH", "MASK", "STOP", "LINEARGRADIENT"]);

    const paraRetangulo = (r: DOMRect) => ({
        esquerda: r.left,
        topo: r.top,
        direita: r.right,
        base: r.bottom,
        largura: r.width,
        altura: r.height,
    });

    /**
     * Seletor CSS que acha o elemento de novo. Prefere âncora estável (`data-testid`, `id`,
     * `aria-label`) e só desce para `nth-of-type` quando não há nada melhor — é o que o
     * agrupamento do relatório usa para saber que vinte linhas de tabela são o mesmo defeito.
     */
    const seletorDe = (elemento: Element): string => {
        const partes: string[] = [];
        let atual: Element | null = elemento;
        let profundidade = 0;

        while (atual && atual !== document.documentElement && profundidade < 8) {
            const testid = atual.getAttribute("data-testid");
            if (testid) {
                partes.unshift(`[data-testid="${testid}"]`);
                break;
            }
            if (atual.id && !/^[0-9]/.test(atual.id) && !/:/.test(atual.id)) {
                partes.unshift(`#${atual.id}`);
                break;
            }

            const tag = atual.tagName.toLowerCase();
            const rotulo = atual.getAttribute("aria-label");
            if (rotulo && rotulo.length < 60) {
                partes.unshift(`${tag}[aria-label="${rotulo.replace(/"/g, '\\"')}"]`);
            } else {
                const pai: Element | null = atual.parentElement;
                if (!pai) {
                    partes.unshift(tag);
                } else {
                    const mesmaTag = [...pai.children].filter((c) => c.tagName === atual!.tagName);
                    partes.unshift(mesmaTag.length > 1 ? `${tag}:nth-of-type(${mesmaTag.indexOf(atual) + 1})` : tag);
                }
            }
            atual = atual.parentElement;
            profundidade++;
        }
        return partes.join(" > ") || elemento.tagName.toLowerCase();
    };

    /** Tag + um trecho do texto, para o relatório dizer QUAL botão e não só "um button". */
    const etiquetaDe = (elemento: Element): string => {
        const tag = elemento.tagName.toLowerCase();
        const rotulo = elemento.getAttribute("aria-label") ?? (elemento.textContent ?? "").replace(/\s+/g, " ").trim();
        const curto = rotulo.length > 50 ? `${rotulo.slice(0, 50)}…` : rotulo;
        return curto ? `<${tag}> "${curto}"` : `<${tag}>`;
    };

    /**
     * Sobe até o PRIMEIRO ancestral cujo overflow no eixo não é `visible`, e devolve esse valor.
     * É a isenção central da suíte (ver `medidas.ts`): `auto`/`scroll` = alcançável,
     * `hidden`/`clip` = sumiu. `null` = nada corta até a raiz.
     */
    const overflowDoAncestral = (elemento: Element, eixo: "overflowX" | "overflowY"): string | null => {
        let pai = elemento.parentElement;
        while (pai) {
            const valor = getComputedStyle(pai)[eixo];
            if (valor && valor !== "visible") return valor;
            pai = pai.parentElement;
        }
        return null;
    };

    /** O retângulo que o dedo realmente acerta: o rótulo/botão em volta, se houver e se for maior. */
    const alvoAmpliado = (elemento: Element, proprio: DOMRect): DOMRect | null => {
        let pai = elemento.parentElement;
        let niveis = 0;
        let melhor: DOMRect | null = null;
        while (pai && niveis < 3) {
            if (pai.matches(SELETOR_DE_ALVO_AMPLIADO)) {
                const r = pai.getBoundingClientRect();
                // Só vale se CONTÉM o elemento: um pai maior ao lado não é alvo do mesmo toque.
                const contem = r.left <= proprio.left + 1 && r.right >= proprio.right - 1 && r.top <= proprio.top + 1 && r.bottom >= proprio.bottom - 1;
                if (contem && (!melhor || r.width * r.height > melhor.width * melhor.height)) melhor = r;
            }
            pai = pai.parentElement;
            niveis++;
        }
        return melhor;
    };

    /** Algum ancestral tem `transform`? Separa painel guardado de elemento perdido fora da tela. */
    const transformadoAcima = (elemento: Element): boolean => {
        let pai = elemento.parentElement;
        while (pai) {
            if (getComputedStyle(pai).transform !== "none") return true;
            pai = pai.parentElement;
        }
        return false;
    };

    /**
     * Subindo do elemento, encontra-se um ancestral POSICIONADO antes de encontrar o primeiro
     * ancestral que rola ou corta no eixo X?
     *
     * É a pergunta que decide se um `position: absolute` está mesmo DENTRO do rolador que
     * parece contê-lo. Em CSS, um absoluto é posicionado em relação ao ancestral posicionado
     * mais próximo; se não houver nenhum até acima do rolador, o rolador não o contém, não o
     * corta e não o leva junto — ele se prende a algo mais acima e pode esticar o documento
     * inteiro. Visualmente nada denuncia: a tabela parece ter o conteúdo sob controle.
     *
     * `false` aqui + `overflowDoAncestralX` preenchido = o elemento ESCAPOU do rolador.
     */
    const posicionadoAntesDoRolador = (elemento: Element): boolean => {
        let pai = elemento.parentElement;
        while (pai) {
            const estiloDoPai = getComputedStyle(pai);
            // POSIÇÃO ANTES DE OVERFLOW, e a ordem é o conserto de um falso positivo medido.
            //
            // O mesmo elemento costuma ser as duas coisas: o conserto canônico deste defeito é
            // pôr `relative` NO PRÓPRIO rolador (`<div className="relative … overflow-x-auto">`).
            // Testando `overflow` primeiro, esse elemento era lido como "rolador sem ninguém
            // posicionado antes" e a suíte continuava acusando escape depois de consertado —
            // dizendo ao Agente 4 que o conserto dele não funcionou. Funcionou.
            //
            // Em CSS quem manda é a posição: o bloco contêiner de um absoluto é o ancestral
            // posicionado mais próximo. Se ele TAMBÉM rola, o absoluto está preso e rola junto.
            if (estiloDoPai.position !== "static") return true;
            // Só então: o rolador/cortador veio primeiro, sem ninguém posicionado no caminho.
            if (estiloDoPai.overflowX !== "visible") return false;
            pai = pai.parentElement;
        }
        return false;
    };

    /** Tem nó de texto direto não vazio: é o elemento que de fato desenha a letra. */
    const temTextoProprio = (elemento: Element): boolean => {
        for (const no of elemento.childNodes) {
            if (no.nodeType === 3 && (no.textContent ?? "").trim().length > 0) return true;
        }
        return false;
    };

    const numero = (valor: string): number => {
        const n = Number.parseFloat(valor);
        return Number.isFinite(n) ? n : 0;
    };

    // ── A varredura ──────────────────────────────────────────────────────────
    const elementos: Coleta["elementos"] = [];
    const idPorElemento = new Map<Element, number>();
    let ignoradosPorTeto = 0;

    const candidatos = document.querySelectorAll<HTMLElement>("body *");

    for (const elemento of candidatos) {
        if (IGNORADAS.has(elemento.tagName.toUpperCase())) continue;
        // Dentro de SVG não há layout para medir: o pai (<svg>) é o elemento que ocupa espaço.
        if (elemento.closest("svg") && elemento.tagName.toUpperCase() !== "SVG") continue;
        // Escondido de todo mundo (gaveta guardada, aba inativa): não está na tela de ninguém.
        if (elemento.closest('[aria-hidden="true"], [hidden], [inert]')) continue;

        const estilo = getComputedStyle(elemento);
        if (estilo.display === "none" || estilo.visibility === "hidden") continue;

        // `sr-only`: existe só para o leitor de tela (1×1 px, `overflow: hidden`,
        // `clip: rect(0,0,0,0)`). Ele é MARCADO aqui e isentado nas duas regras que ele
        // enganava — texto cortado e alvo de toque.
        //
        // Antes era DESCARTADO na colheita, e isso cegou a régua: o `<span class="sr-only">
        // Ações</span>` da tabela de orçamento é `position: absolute` sem nenhum ancestral
        // posicionado até o `<html>`, então escapa do `overflow-x-auto` da tabela e estica o
        // documento até x = 1360 numa tela de 1280. A suíte via a página rolar 80 px e não
        // conseguia dizer QUEM causou, porque o culpado tinha sido jogado fora antes de medir.
        // Descartar na colheita é decidir, sem regra e sem teste, que um elemento não importa.
        const ehSrOnly = (estilo.clip !== "auto" && estilo.clip !== "") || estilo.clipPath.startsWith("inset(50%");

        if (elementos.length >= teto) {
            ignoradosPorTeto++;
            continue;
        }

        const rect = elemento.getBoundingClientRect();

        // Pai colhido mais próximo: a árvore de medição é mais rasa que a do DOM, porque muita
        // coisa é pulada acima. Comparar com o pai REAL do DOM daria "transborda o pai" falso.
        let paiId: number | null = null;
        for (let pai = elemento.parentElement; pai; pai = pai.parentElement) {
            const id = idPorElemento.get(pai);
            if (id !== undefined) {
                paiId = id;
                break;
            }
        }

        const id = elementos.length;
        idPorElemento.set(elemento, id);

        const imagem = elemento instanceof HTMLImageElement ? elemento : null;
        const margemNegativa =
            numero(estilo.marginLeft) < 0 || numero(estilo.marginRight) < 0 || numero(estilo.marginTop) < 0 || numero(estilo.marginBottom) < 0;
        const deslocado =
            (estilo.position === "relative" || estilo.position === "sticky") &&
            [estilo.top, estilo.left, estilo.right, estilo.bottom].some((v) => v !== "auto" && numero(v) !== 0);

        elementos.push({
            id,
            paiId,
            seletor: seletorDe(elemento),
            etiqueta: etiquetaDe(elemento),
            tag: elemento.tagName.toLowerCase(),
            classes: elemento.className && typeof elemento.className === "string" ? elemento.className.split(/\s+/).filter(Boolean) : [],
            retangulo: paraRetangulo(rect),
            overflowDoAncestralX: overflowDoAncestral(elemento, "overflowX"),
            overflowX: estilo.overflowX,
            posicao: estilo.position,
            zIndexExplicito: estilo.zIndex !== "auto" && estilo.zIndex !== "",
            temTransformacao: estilo.transform !== "none",
            transformacaoEmAncestral: transformadoAcima(elemento),
            margemNegativa,
            deslocado,
            interativo: elemento.matches(SELETOR_INTERATIVO),
            alvoDeToqueEfetivo: (() => {
                const ampliado = alvoAmpliado(elemento, rect);
                return ampliado ? paraRetangulo(ampliado) : null;
            })(),
            linkEmLinhaDeTexto: elemento.tagName === "A" && estilo.display === "inline",
            ehSrOnly,
            temAncestralPosicionadoAntesDoRolador: posicionadoAntesDoRolador(elemento),
            larguraDeRolagem: elemento.scrollWidth,
            larguraVisivel: elemento.clientWidth,
            ehTextoFolha: temTextoProprio(elemento),
            corteDeTextoDeclarado: estilo.textOverflow === "ellipsis" || (estilo.webkitLineClamp !== "none" && estilo.webkitLineClamp !== ""),
            ehImagem: imagem !== null,
            larguraNatural: imagem && imagem.naturalWidth > 0 ? imagem.naturalWidth : null,
            maxLarguraComputada: estilo.maxWidth,
        });
    }

    return {
        pagina: {
            largura: window.innerWidth,
            altura: window.innerHeight,
            larguraDeRolagem: document.documentElement.scrollWidth,
            larguraVisivel: document.documentElement.clientWidth,
        },
        elementos,
        elementosIgnoradosPorTeto: ignoradosPorTeto,
    };
}
