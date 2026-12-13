// AS ASSERÇÕES da suíte de responsividade. As sete regras de `docs/PLANO` §"O que conta como
// defeito" vivem aqui, e SÓ aqui.
//
// NÃO IMPORTA PLAYWRIGHT, e isso é a decisão central deste arquivo: toda função recebe dados já
// colhidos do DOM (retângulos, estilos computados, classes) e devolve a lista de defeitos. Com
// isso as regras rodam no Vitest que já existe, em Node, sem navegador — a trava passa a ter
// trava. O projeto já pagou por regra de layout sem teste: os 886 testes passavam com a tela do
// Radar sem saída, porque todos olhavam CONTEÚDO e nenhum olhava geometria.
//
// Quem colhe os dados é `coleta.ts` (roda dentro do navegador). Quem orquestra é `responsivo.spec.ts`.

// ── Limiares ────────────────────────────────────────────────────────────────
// Todos num lugar só porque o Agente 2 vai recalibrá-los, e recalibrar significa mexer AQUI,
// não caçar número solto espalhado pelas regras.

/** Folga de arredondamento. `getBoundingClientRect` devolve fração; 0,5 px não é defeito. */
export const FOLGA = 1;

/** Alvo mínimo de toque, em px. `docs/CONTEXTO.md:146` e `.linha-de-filtros` = `2.75rem`. */
export const ALVO_MINIMO = 44;

/**
 * Abaixo disto o dedo ERRA, e aí impede usar. Entre isto e `ALVO_MINIMO` o alvo está fora do
 * padrão do projeto mas é acertável, e aí é "fica feio".
 *
 * CALIBRAÇÃO DO AGENTE 2, com a medida que a motivou. Na 1ª rodada a regra devolveu 87 dos 96
 * defeitos, TODOS com o mesmo selo "IMPEDE USAR" — e com isso um `<input>` de busca de 358×40 px
 * (4 px abaixo do padrão, dedo acerta de olhos fechados) ficou no mesmo balde que o botão "Mais
 * ações" de 20×20 px da lista de OS. Um selo que vale para 87 de 96 não ordena nada, e o
 * inventário por gravidade era impossível de escrever.
 *
 * 32 px e não 24: 24×24 é o piso ABSOLUTO da WCAG 2.2 SC 2.5.8 (nível AA) e só vale COM a
 * exceção de espaçamento; sem folga garantida em volta, 32 px é onde as medidas desta base
 * separam o que some do dedo (20×20 "Mais ações", 20 px de altura do "Ver mais", 24 px dos
 * campos de quantidade do orçamento) do que só está fora do padrão (36, 40, 32 px de altura).
 * `ALVO_MINIMO` continua 44 e continua sendo cobrado: nada deixa de ser relatado.
 */
export const ALVO_CRITICO = 32;

/**
 * Piso para poder ganhar a exceção de espaçamento (WCAG 2.2 SC 2.5.8). Abaixo disto, folga
 * nenhuma salva: não há onde pousar o dedo.
 */
export const ALVO_COM_FOLGA = 24;

/**
 * Distância de CENTRO A CENTRO até o alvo interativo mais próximo que isenta um alvo pequeno.
 *
 * É a exceção de espaçamento da WCAG 2.2 SC 2.5.8 ("Target Size (Minimum)"), apertada: a norma
 * pede que um círculo de 24 px centrado no alvo não cruze o círculo do vizinho; aqui o círculo
 * é de `ALVO_MINIMO` px, o número do próprio projeto. Um botão de 40×40 px sozinho num canto é
 * acertável; o MESMO botão encostado em outros dois não é, e é essa diferença — não o tamanho da
 * caixa — que decide se a pessoa consegue tocar o que queria.
 */
export const FOLGA_ENTRE_ALVOS = 44;

/**
 * Menos elementos que isto numa rota não é "tela enxuta", é medição que não aconteceu.
 *
 * MEDIDO: na 2ª rodada a sessão morreu no meio (o refresh token do backend ROTACIONA — cada
 * contexto que sobe consome o do `estado-da-sessao.json` e revoga o anterior), e sete rotas em
 * 1280 px foram puladas como "tela vazia" enquanto três — `/inicio`, `/agenda`, `/os/nova` —
 * mediram **24 elementos** e passaram VERDES. Eram a tela de login. A menor rota de verdade
 * mediu 66 elementos (`/agenda` em 390 px); a maior, 519. Uma suíte que fica verde porque
 * perdeu a sessão é pior que nenhuma suíte.
 */
export const MINIMO_DE_ELEMENTOS_PLAUSIVEL = 40;

/** Acima desta largura de viewport não se mede alvo de toque: é mouse, não dedo. */
export const LARGURA_MAXIMA_DE_CELULAR = 430;

/** Área mínima de interseção para acusar sobreposição, em px². */
export const AREA_MINIMA_DE_SOBREPOSICAO = 4;

/**
 * Folga por eixo na sobreposição, em px.
 *
 * NÃO ESTÁ NO PLANO e é uma correção deliberada dele: irmãos adjacentes encostam, e com
 * subpixel a interseção vira uma lasca de 0,6 px de largura por 300 px de altura — 180 px² de
 * área, que passaria o limiar de 4 px² e acusaria sobreposição em TODA borda compartilhada do
 * sistema. Exigir que a interseção tenha mais de 2 px nos DOIS eixos é o que separa lasca de
 * arredondamento de sobreposição de verdade.
 */
export const FOLGA_DE_SOBREPOSICAO = 2;

// ── Dados de entrada ────────────────────────────────────────────────────────

export interface Retangulo {
    esquerda: number;
    topo: number;
    direita: number;
    base: number;
    largura: number;
    altura: number;
}

/**
 * Um elemento já medido no DOM. Cada campo existe para matar uma classe de falso positivo —
 * nenhum é decorativo, e o comentário diz qual.
 */
export interface ElementoMedido {
    id: number;
    /** Id do ancestral mais próximo que também foi colhido; `null` na raiz. */
    paiId: number | null;
    /** Seletor CSS para achar o elemento de novo (relatório e print recortado). */
    seletor: string;
    /** Tag + trecho de texto, para o relatório ser legível por humano. */
    etiqueta: string;
    tag: string;
    classes: string[];
    retangulo: Retangulo;

    /**
     * `overflow-x` do PRIMEIRO ancestral (exclusive) cujo valor não é `visible`, subindo até a
     * raiz; `null` quando não existe nenhum.
     *
     * É a chave de todas as isenções, e substitui a lista de exceções por arquivo que o plano
     * sugeria: `auto`/`scroll` significa que o conteúdo é ALCANÇÁVEL (a faixa de KPIs, a carga de
     * mecânicos e a tabela de orçamento rolam de propósito), `hidden`/`clip` significa
     * INALCANÇÁVEL — e aí é defeito. Resolve os 31 `overflow-x-auto` do projeto sem citar nenhum
     * pelo nome, e o próprio ancestral rolável continua sendo medido como elemento, que é como se
     * pega "a faixa de chips é que estourou a tela".
     */
    overflowDoAncestralX: string | null;
    /** `overflow-x` computado do próprio elemento. */
    overflowX: string;

    /** `position` computado. `absolute`/`fixed` saem do fluxo: transbordar o pai é o trabalho deles. */
    posicao: string;
    /** `z-index` diferente de `auto`: declarou que sobrepõe. */
    zIndexExplicito: boolean;
    /** `transform` diferente de `none`: o retângulo não diz onde o elemento "deveria" estar. */
    temTransformacao: boolean;
    /**
     * Algum ANCESTRAL tem `transform` diferente de `none`.
     *
     * É o que separa "botão perdido fora da tela" de "painel guardado fora da tela": uma gaveta
     * fechada com `-translate-x-full` leva os botões dela para x negativo, e esses botões não
     * têm transformação própria — só o pai tem. Sem este campo, todo painel guardado do sistema
     * viraria uma dúzia de defeitos.
     */
    transformacaoEmAncestral: boolean;
    /** Margem negativa em algum lado: sangria de borda a borda intencional (`-mx-4`). */
    margemNegativa: boolean;
    /** `relative`/`sticky` com `top`/`left`/`right`/`bottom` definido: foi deslocado de propósito. */
    deslocado: boolean;

    /** Casa com os seletores interativos (botão, link, campo, aba…). */
    interativo: boolean;
    /**
     * Retângulo do ancestral clicável que AMPLIA o alvo (o `<label>` em volta do checkbox, por
     * exemplo). Sem isto, todo checkbox de 16 px do sistema viraria defeito, mesmo com 44 px de
     * rótulo clicável em volta.
     */
    alvoDeToqueEfetivo: Retangulo | null;
    /**
     * `<a>` com `display: inline` — link no meio de uma frase. A altura dele é a da linha de
     * texto, e exigir 44 px aí seria exigir parágrafo com entrelinha de 44 px.
     */
    linkEmLinhaDeTexto: boolean;
    /**
     * `sr-only`: existe só para o leitor de tela (1×1 px, `overflow: hidden`,
     * `clip: rect(0,0,0,0)`). É COLHIDO — não descartado — e isentado nas duas regras que ele
     * enganava: texto cortado (o corte é a intenção) e alvo de toque (dedo nenhum o acerta,
     * nem precisa). Nas outras regras ele continua valendo, porque um `sr-only` mal posicionado
     * estica o documento igual a qualquer outro elemento — e foi o que aconteceu.
     */
    ehSrOnly: boolean;
    /**
     * Subindo até o primeiro ancestral que rola ou corta no eixo X, passou-se por algum
     * ancestral POSICIONADO (`position` ≠ `static`)?
     *
     * Em CSS um `position: absolute` se prende ao ancestral posicionado mais próximo. Se não
     * houver nenhum antes do rolador, o rolador NÃO o contém: não o corta, não o rola junto, e
     * o elemento pode esticar o documento inteiro. `false` aqui, com `overflowDoAncestralX`
     * preenchido, é a assinatura exata desse escape.
     */
    temAncestralPosicionadoAntesDoRolador: boolean;

    /** `scrollWidth` e `clientWidth`, para texto cortado. */
    larguraDeRolagem: number;
    larguraVisivel: number;
    /** Tem nó de texto direto não vazio: é o elemento que de fato desenha a letra. */
    ehTextoFolha: boolean;
    /** `text-overflow: ellipsis` ou `-webkit-line-clamp`: o corte é a intenção DECLARADA. */
    corteDeTextoDeclarado: boolean;

    ehImagem: boolean;
    /** `naturalWidth` da imagem já carregada; `null` quando não carregou. */
    larguraNatural: number | null;
    /** `max-width` computado. `none` numa imagem grande é o defeito clássico. */
    maxLarguraComputada: string;
}

export interface MedidaDaPagina {
    /** `window.innerWidth`. */
    largura: number;
    /** `window.innerHeight`. */
    altura: number;
    /** `document.documentElement.scrollWidth`. */
    larguraDeRolagem: number;
    /** `document.documentElement.clientWidth`. */
    larguraVisivel: number;
}

export interface Coleta {
    pagina: MedidaDaPagina;
    elementos: ElementoMedido[];
    /** Quantos elementos a varredura deixou de fora por bater no teto (vira aviso no relatório). */
    elementosIgnoradosPorTeto: number;
}

// ── Saída ───────────────────────────────────────────────────────────────────

export type NomeDeRegra =
    | "rolagem-da-pagina"
    | "transborda-o-pai"
    | "alvo-de-toque-pequeno"
    | "conteudo-fora-da-tela"
    | "texto-cortado"
    | "sobreposicao"
    | "imagem-sem-limite"
    | "escapa-do-rolador";

/**
 * `impede` = a pessoa não consegue fazer o que veio fazer (não alcança, não acerta com o dedo,
 * um elemento tapa o outro). `feio` = dá para usar, está errado. O Agente 2 ordena o inventário
 * por isto: o que impede usar vem antes do que fica feio.
 */
export type Gravidade = "impede" | "feio";

export interface Defeito {
    regra: NomeDeRegra;
    gravidade: Gravidade;
    seletor: string;
    etiqueta: string;
    /** A medida, em texto, com os números que provam o defeito. */
    medida: string;
    /**
     * Chave curta do QUE deu errado, sem o que varia de ocorrência para ocorrência.
     *
     * Serve só para agrupar. O deck do Radar tem dez cartões iguais, e cada um traz os mesmos
     * três botões baixos — mas com rótulo diferente, e o rótulo entra no seletor e na medida.
     * Agrupar por `medida` deixava trinta linhas no relatório para três defeitos. Agrupar por
     * "altura-36" junta as vinte ocorrências do mesmo botão numa linha com a contagem.
     */
    assinatura: string;
    /** Retângulo para recortar o print. `null` só na regra da página inteira. */
    retangulo: Retangulo | null;
}

const GRAVIDADE: Record<NomeDeRegra, Gravidade> = {
    "rolagem-da-pagina": "impede",
    "conteudo-fora-da-tela": "impede",
    "alvo-de-toque-pequeno": "impede",
    sobreposicao: "impede",
    "transborda-o-pai": "feio",
    "texto-cortado": "feio",
    "imagem-sem-limite": "feio",
    "escapa-do-rolador": "impede",
};

function defeito(
    regra: NomeDeRegra,
    elemento: Pick<ElementoMedido, "seletor" | "etiqueta" | "retangulo">,
    medida: string,
    assinatura: string,
    /** Gravidade só desta ocorrência. Usada pelo alvo de toque, onde 20×20 px e 40×40 px não são a mesma coisa. */
    gravidade?: Gravidade,
): Defeito {
    return {
        regra,
        gravidade: gravidade ?? GRAVIDADE[regra],
        seletor: elemento.seletor,
        etiqueta: elemento.etiqueta,
        medida,
        assinatura,
        retangulo: elemento.retangulo,
    };
}

const arredondar = (n: number) => Math.round(n * 10) / 10;

// ── Isenções compartilhadas ─────────────────────────────────────────────────

/**
 * O conteúdo que passa da borda é alcançável? Responde subindo até o primeiro ancestral que
 * corta no eixo X: `auto`/`scroll` = rola, a pessoa alcança; `hidden`/`clip` = sumiu de vez;
 * nenhum = nada corta, então ou rola a página ou ficou fora da tela (e aí há regra própria).
 */
export function conteudoAlcancavel(elemento: Pick<ElementoMedido, "overflowDoAncestralX">): boolean {
    const overflow = elemento.overflowDoAncestralX;
    return overflow === "auto" || overflow === "scroll";
}

/**
 * O elemento é absoluto e ESCAPOU do rolador que parece contê-lo?
 *
 * Quando isso acontece, a isenção de "conteúdo alcançável" vira mentira: o `overflow-x: auto`
 * logo acima não corta nem rola este elemento, porque ele não está preso a ele. É por isso que
 * um `<span class="sr-only">Ações</span>` dentro de uma tabela rolável conseguiu esticar a
 * página inteira em 80 px sem que nenhuma regra soubesse apontar o culpado.
 */
export function escapouDoRolador(
    elemento: Pick<ElementoMedido, "posicao" | "overflowDoAncestralX" | "temAncestralPosicionadoAntesDoRolador">,
): boolean {
    if (elemento.posicao !== "absolute") return false;
    if (elemento.overflowDoAncestralX === null) return false;
    return !elemento.temAncestralPosicionadoAntesDoRolador;
}

/** Está, ainda que em parte, dentro da tela? Gaveta fechada (`-translate-x-full`) fica toda fora. */
export function parcialmenteVisivel(retangulo: Retangulo, largura: number): boolean {
    return retangulo.direita > 0 && retangulo.esquerda < largura && retangulo.altura > 0 && retangulo.largura > 0;
}

/** Está no fluxo normal? `absolute`/`fixed` saem do fluxo; `relative` deslocado também não conta. */
export function estaNoFluxo(elemento: Pick<ElementoMedido, "posicao" | "deslocado" | "temTransformacao">): boolean {
    if (elemento.posicao === "absolute" || elemento.posicao === "fixed" || elemento.posicao === "sticky") return false;
    return !elemento.deslocado && !elemento.temTransformacao;
}

/**
 * Mantém só o defeito MAIS EXTERNO de uma cascata.
 *
 * Um bloco 31 px mais largo que o pai arrasta consigo cada descendente, e todos transbordam pelo
 * mesmo tanto. Na primeira execução isto saiu como 17 defeitos no `/inicio` que eram UM: a
 * `<section>` larga e os dezesseis filhos que herdaram a largura dela. O relatório precisa
 * apontar a causa, não a consequência — senão o Agente 2 gasta o dia conferindo cópias.
 *
 * O filho volta a ser relatado quando transborda MAIS que o ancestral já relatado (acima da
 * folga): aí é defeito próprio, somado ao de cima, e não herança.
 */
function apenasOsMaisExternos(
    candidatos: { elemento: ElementoMedido; excesso: number; defeito: Defeito }[],
    elementos: ElementoMedido[],
): Defeito[] {
    const porId = new Map(elementos.map((e) => [e.id, e]));
    const relatados = new Map<number, number>();
    const defeitos: Defeito[] = [];

    // Em ordem de documento, o ancestral sempre é avaliado antes do descendente.
    for (const candidato of candidatos) {
        let herdado = false;
        for (let pai = candidato.elemento.paiId; pai !== null && pai !== undefined; pai = porId.get(pai)?.paiId ?? null) {
            const excessoDoAncestral = relatados.get(pai);
            if (excessoDoAncestral !== undefined && candidato.excesso - excessoDoAncestral <= FOLGA) {
                herdado = true;
                break;
            }
        }
        if (herdado) continue;
        relatados.set(candidato.elemento.id, candidato.excesso);
        defeitos.push(candidato.defeito);
    }
    return defeitos;
}

function interseccao(a: Retangulo, b: Retangulo) {
    const largura = Math.min(a.direita, b.direita) - Math.max(a.esquerda, b.esquerda);
    const altura = Math.min(a.base, b.base) - Math.max(a.topo, b.topo);
    return { largura, altura, area: largura > 0 && altura > 0 ? largura * altura : 0 };
}

// ── Regra 1 · a página rola de lado ─────────────────────────────────────────

/**
 * Nunca é deliberado: `docs/CONTEXTO.md` manda só tabela e diagrama rolarem, e em contêiner
 * próprio. Página que rola de lado em 390 px é defeito, sem exceção.
 */
export function rolagemDaPagina(pagina: MedidaDaPagina): Defeito[] {
    const excesso = pagina.larguraDeRolagem - pagina.larguraVisivel;
    if (excesso <= FOLGA) return [];
    return [
        {
            regra: "rolagem-da-pagina",
            gravidade: GRAVIDADE["rolagem-da-pagina"],
            seletor: "html",
            etiqueta: "a página inteira",
            medida: `rola ${arredondar(excesso)} px de lado (conteúdo ${arredondar(pagina.larguraDeRolagem)} px numa tela de ${arredondar(pagina.larguraVisivel)} px)`,
            assinatura: `rolagem-${Math.round(excesso)}`,
            retangulo: null,
        },
    ];
}

// ── Regra 2 · elemento transborda o pai ─────────────────────────────────────

export function transbordaOPai(elementos: ElementoMedido[]): Defeito[] {
    const porId = new Map(elementos.map((e) => [e.id, e]));
    const candidatos: { elemento: ElementoMedido; excesso: number; defeito: Defeito }[] = [];

    for (const elemento of elementos) {
        if (elemento.paiId === null) continue;
        const pai = porId.get(elemento.paiId);
        if (!pai) continue;

        // Fora do fluxo, sangria intencional ou alcançável por rolagem: não é este defeito.
        if (elemento.posicao === "absolute" || elemento.posicao === "fixed") continue;
        if (elemento.margemNegativa || elemento.temTransformacao) continue;
        if (conteudoAlcancavel(elemento)) continue;
        if (elemento.retangulo.largura <= 0 || elemento.retangulo.altura <= 0) continue;

        const peloEsquerdo = pai.retangulo.esquerda - elemento.retangulo.esquerda;
        const peloDireito = elemento.retangulo.direita - pai.retangulo.direita;
        const excesso = Math.max(peloEsquerdo, peloDireito);
        if (excesso <= FOLGA) continue;

        const lado = peloDireito >= peloEsquerdo ? "à direita" : "à esquerda";
        candidatos.push({
            elemento,
            excesso,
            defeito: defeito(
                "transborda-o-pai",
                elemento,
                `passa ${arredondar(excesso)} px ${lado} do pai (${arredondar(elemento.retangulo.largura)} px dentro de ${arredondar(pai.retangulo.largura)} px) e o excesso não rola${elemento.overflowDoAncestralX ? ` — cortado por um ancestral com overflow-x: ${elemento.overflowDoAncestralX}` : ""}`,
                `excesso-${Math.round(excesso)}`,
            ),
        });
    }
    return apenasOsMaisExternos(candidatos, elementos);
}

// ── Regra 3 · alvo de toque pequeno ─────────────────────────────────────────

/**
 * Só vale no celular: no PC o alvo é o ponteiro do mouse, que acerta 20 px sem reclamar.
 *
 * O QUE SE MEDE, decidido pelo Agente 2 e escrito aqui porque a pergunta volta: a ÁREA EFETIVA
 * DE TOQUE, não a caixa do elemento. `docs/CONTEXTO.md:146` diz "alvos de toque ≥ 44px" na mesma
 * linha de "nada depende de hover" — o assunto da frase é o dedo, não a caixa CSS. Três
 * consequências, cada uma medida nesta base antes de virar regra:
 *
 *  1. ANCESTRAL CLICÁVEL CONTA (já contava, em `alvoDeToqueEfetivo`): um checkbox de 16 px dentro
 *     de um `<label>` de 48 px é um alvo de 48 px, porque é o `<label>` que recebe o toque.
 *  2. PADDING DE ANCESTRAL NÃO-CLICÁVEL NÃO CONTA, e isso não é limitação: tocar o padding de uma
 *     `<div>` inerte não faz nada. Espaço vazio em volta não é alvo — é folga, e entra na regra
 *     pela exceção de espaçamento abaixo, não pelo tamanho.
 *  3. PSEUDO-ELEMENTO QUE AMPLIA O ALVO não é visto pela colheita, e ficou MEDIDO que nesta base
 *     isso não produz um único falso positivo: as 17 ocorrências de `before:`/`after:absolute` do
 *     projeto usam `inset-0`, `inset-px` ou `inset-1` — todas para DENTRO, borda decorativa. Não
 *     existe um `-inset-*` em `src/**`. Se algum dia existir, a colheita passa a precisar do
 *     retângulo do pseudo-elemento; hoje, não.
 *
 * O limiar continua 44 px. O que mudou é que a gravidade deixou de ser a mesma para todos.
 */
export function alvoDeToquePequeno(elementos: ElementoMedido[], pagina: MedidaDaPagina): Defeito[] {
    if (pagina.largura > LARGURA_MAXIMA_DE_CELULAR) return [];
    const defeitos: Defeito[] = [];

    // Os alvos vizinhos, para a exceção de espaçamento. Mesmo filtro dos candidatos.
    const alvosVisiveis = elementos
        .filter((e) => e.interativo && !e.linkEmLinhaDeTexto && !e.ehSrOnly)
        .map((e) => ({ id: e.id, alvo: e.alvoDeToqueEfetivo ?? e.retangulo }))
        .filter((e) => parcialmenteVisivel(e.alvo, pagina.largura));

    for (const elemento of elementos) {
        if (!elemento.interativo) continue;
        if (elemento.linkEmLinhaDeTexto) continue;
        // `sr-only` não é alvo de dedo: o leitor de tela o alcança pelo foco, e exigir 44 px
        // dele seria exigir que um rótulo invisível ocupasse espaço na tela.
        if (elemento.ehSrOnly) continue;
        // O que vale é a área que o dedo acerta, que pode ser o rótulo em volta.
        const alvo = elemento.alvoDeToqueEfetivo ?? elemento.retangulo;
        if (!parcialmenteVisivel(alvo, pagina.largura)) continue;

        const menor = Math.min(alvo.largura, alvo.altura);
        if (menor >= ALVO_MINIMO - 0.5) continue;

        const folga = folgaAteOVizinho(elemento.id, alvo, alvosVisiveis);
        const temFolga = menor >= ALVO_COM_FOLGA - 0.5 && folga >= FOLGA_ENTRE_ALVOS;
        const gravidade: Gravidade = menor < ALVO_CRITICO - 0.5 || !temFolga ? "impede" : "feio";

        const eixo = alvo.altura < alvo.largura ? "altura" : "largura";
        const porQue = temFolga
            ? Number.isFinite(folga)
                ? ` — acertável: o alvo vizinho mais próximo está a ${arredondar(folga)} px de centro a centro`
                : " — acertável: não há outro alvo de toque na tela para errar"
            : folga < FOLGA_ENTRE_ALVOS
              ? ` — e aglomerado: o vizinho está a ${arredondar(folga)} px de centro a centro, menos que os ${FOLGA_ENTRE_ALVOS} px que dariam a isenção de espaçamento`
              : ` — abaixo de ${ALVO_CRITICO} px nenhuma folga salva`;

        defeitos.push(
            defeito(
                "alvo-de-toque-pequeno",
                elemento,
                `${eixo} de ${arredondar(menor)} px, mínimo ${ALVO_MINIMO} px (alvo ${arredondar(alvo.largura)}×${arredondar(alvo.altura)} px)${porQue}`,
                `${eixo}-${Math.round(menor)}-${gravidade}`,
                gravidade,
            ),
        );
    }
    return defeitos;
}

/**
 * Distância de centro a centro até o alvo interativo mais próximo. `Infinity` quando é o único.
 *
 * Alvo que CONTÉM o outro (ou está contido nele) não conta como vizinho: é o mesmo controle visto
 * duas vezes (o `<input>` dentro do `<label>`), e não há como errar o toque entre os dois.
 */
function folgaAteOVizinho(id: number, alvo: Retangulo, vizinhos: { id: number; alvo: Retangulo }[]): number {
    const cx = (r: Retangulo) => r.esquerda + r.largura / 2;
    const cy = (r: Retangulo) => r.topo + r.altura / 2;
    const contem = (a: Retangulo, b: Retangulo) => a.esquerda <= b.esquerda && a.topo <= b.topo && a.direita >= b.direita && a.base >= b.base;

    let menor = Infinity;
    for (const vizinho of vizinhos) {
        if (vizinho.id === id) continue;
        if (contem(alvo, vizinho.alvo) || contem(vizinho.alvo, alvo)) continue;
        const dx = cx(alvo) - cx(vizinho.alvo);
        const dy = cy(alvo) - cy(vizinho.alvo);
        const distancia = Math.sqrt(dx * dx + dy * dy);
        if (distancia < menor) menor = distancia;
    }
    return menor;
}

// ── Regra 4 · conteúdo fora da tela ─────────────────────────────────────────

/**
 * Elemento que começa antes de 0 ou termina depois da largura da tela. Aqui `fixed` e `absolute`
 * NÃO são isentos: o defeito que originou esta suíte foi exatamente um botão de sair posicionado
 * em x = −86.
 *
 * O caso difícil é o que está TODO fora da tela, porque ali moram duas coisas opostas: a gaveta
 * guardada (certa) e o botão perdido (errada). O que as separa é a TRANSFORMAÇÃO — painel que se
 * esconde usa `translate`, e quem é levado por ele tem a transformação no ancestral. Elemento
 * interativo que foi para fora da tela SEM transformação nenhuma no caminho não se esconde: ele
 * se perdeu. Esse é acusado; o resto, não.
 */
export function conteudoForaDaTela(elementos: ElementoMedido[], pagina: MedidaDaPagina): Defeito[] {
    const candidatos: { elemento: ElementoMedido; excesso: number; defeito: Defeito }[] = [];

    for (const elemento of elementos) {
        const rect = elemento.retangulo;
        // Quem escapou do rolador tem regra própria, que sabe NOMEAR a causa. Sem este desvio o
        // mesmo elemento sairia duas vezes no relatório, com dois nomes para um defeito só.
        if (escapouDoRolador(elemento)) continue;
        if (conteudoAlcancavel(elemento)) continue;
        if (rect.largura <= 0 || rect.altura <= 0) continue;

        const aparece = parcialmenteVisivel(rect, pagina.largura);
        const perdidoDeVez = !aparece && elemento.interativo && !elemento.temTransformacao && !elemento.transformacaoEmAncestral;
        if (!aparece && !perdidoDeVez) continue;

        const peloEsquerdo = -rect.esquerda;
        const peloDireito = rect.direita - pagina.largura;
        const excesso = Math.max(peloEsquerdo, peloDireito);
        if (excesso <= FOLGA) continue;

        const lado = peloDireito >= peloEsquerdo ? "depois da borda direita" : "antes da borda esquerda";
        const prefixo = perdidoDeVez ? "INTEIRAMENTE fora da tela, sem transformação que explique: " : "";
        candidatos.push({
            elemento,
            excesso,
            defeito: defeito(
                "conteudo-fora-da-tela",
                elemento,
                `${prefixo}${arredondar(excesso)} px ${lado} da tela de ${arredondar(pagina.largura)} px (x de ${arredondar(rect.esquerda)} a ${arredondar(rect.direita)})`,
                `excesso-${Math.round(excesso)}`,
            ),
        });
    }
    return apenasOsMaisExternos(candidatos, elementos);
}

// ── Regra 5 · texto cortado ─────────────────────────────────────────────────

/**
 * O corte SILENCIOSO: `overflow-hidden` sem `truncate` nem `line-clamp`. Com reticências ou
 * clamp o corte é a intenção declarada e fica legível que há mais texto; sem nada, a palavra
 * simplesmente termina no meio e ninguém percebe. Se o próprio elemento rola, também não é
 * defeito — a pessoa alcança.
 */
export function textoCortado(elementos: ElementoMedido[]): Defeito[] {
    const defeitos: Defeito[] = [];

    for (const elemento of elementos) {
        if (!elemento.ehTextoFolha) continue;
        // `sr-only` é texto cortado POR DEFINIÇÃO: 1×1 px com `overflow: hidden`, para o leitor
        // de tela ler e o olho não ver. Era a origem de dez falsos positivos ("Ações",
        // "Mecânico", "Origem", "Buscar no catálogo").
        if (elemento.ehSrOnly) continue;
        if (elemento.corteDeTextoDeclarado) continue;
        if (elemento.overflowX !== "hidden" && elemento.overflowX !== "clip") continue;

        const excesso = elemento.larguraDeRolagem - elemento.larguraVisivel;
        if (excesso <= FOLGA) continue;

        defeitos.push(
            defeito(
                "texto-cortado",
                elemento,
                `${arredondar(excesso)} px de texto cortados sem reticências (precisa de ${elemento.larguraDeRolagem} px, tem ${elemento.larguraVisivel} px, overflow-x: ${elemento.overflowX})`,
                `corte-${Math.round(excesso)}`,
            ),
        );
    }
    return defeitos;
}

// ── Regra 6 · sobreposição ──────────────────────────────────────────────────

/**
 * Irmãos no fluxo que se cruzam. Isentos: tudo fora do fluxo, `z-index` explícito, margem
 * negativa e transformação — sobrepor é o trabalho declarado desses (pilha de avatares, selo no
 * canto do cartão, menu flutuante). Sobra o acidente: dois blocos que deveriam estar um sob o
 * outro e se montaram.
 */
export function sobreposicao(elementos: ElementoMedido[]): Defeito[] {
    const irmaos = new Map<number, ElementoMedido[]>();
    for (const elemento of elementos) {
        if (elemento.paiId === null) continue;
        if (!estaNoFluxo(elemento) || elemento.zIndexExplicito || elemento.margemNegativa) continue;
        if (elemento.retangulo.largura <= 0 || elemento.retangulo.altura <= 0) continue;
        const grupo = irmaos.get(elemento.paiId);
        if (grupo) grupo.push(elemento);
        else irmaos.set(elemento.paiId, [elemento]);
    }

    const defeitos: Defeito[] = [];
    for (const grupo of irmaos.values()) {
        for (let i = 0; i < grupo.length; i++) {
            for (let j = i + 1; j < grupo.length; j++) {
                const a = grupo[i];
                const b = grupo[j];
                const cruzamento = interseccao(a.retangulo, b.retangulo);
                if (cruzamento.largura <= FOLGA_DE_SOBREPOSICAO || cruzamento.altura <= FOLGA_DE_SOBREPOSICAO) continue;
                if (cruzamento.area <= AREA_MINIMA_DE_SOBREPOSICAO) continue;

                defeitos.push(
                    defeito(
                        "sobreposicao",
                        a,
                        `cruza ${arredondar(cruzamento.largura)}×${arredondar(cruzamento.altura)} px com o irmão \`${b.seletor}\` (${b.etiqueta})`,
                        `cruzamento-${Math.round(cruzamento.largura)}x${Math.round(cruzamento.altura)}`,
                    ),
                );
            }
        }
    }
    return [...defeitos, ...sobreposicaoPorTransbordo(elementos)];
}

/**
 * A sobreposição que a regra dos IRMÃOS não pega — e que é a única forma dela que esta base
 * realmente produz.
 *
 * MEDIDO, com caso de defeito conhecido injetado na régua: irmãos no fluxo praticamente não
 * conseguem se sobrepor sem uma das coisas que a regra isenta (`absolute`, `z-index`, margem
 * negativa, transformação). A sonda confirmou: colisão de célula de grade, a regra acusa; margem
 * negativa, não acusa (certo); **linha que estoura o pai e cai sobre a COLUNA VIZINHA, a regra
 * não acusa** — e é exatamente a forma que o `/os/{id}?aba=orcamento` em 1280 px tem, com a linha
 * de ações do `TotalsBar` saindo 141,6 px do cartão e passando por cima da coluna da direita.
 * Regra que não pega o único defeito real da sua categoria é decoração.
 *
 * Então: para cada elemento que transborda o pai, procura quem ele cobre que NÃO é parente dele.
 * O conjunto que transborda é minúsculo (5 em 96 defeitos na 1ª rodada), e por isso o custo do
 * par a par é irrelevante.
 */
function sobreposicaoPorTransbordo(elementos: ElementoMedido[]): Defeito[] {
    const porId = new Map(elementos.map((e) => [e.id, e]));
    const ancestrais = (e: ElementoMedido) => {
        const ids = new Set<number>();
        for (let pai = e.paiId; pai !== null && pai !== undefined; pai = porId.get(pai)?.paiId ?? null) ids.add(pai);
        return ids;
    };

    const invasores = elementos.filter((e) => {
        if (e.paiId === null) return false;
        const pai = porId.get(e.paiId);
        if (!pai) return false;
        if (!estaNoFluxo(e) || e.margemNegativa) return false;
        // QUALQUER ancestral que não seja `overflow: visible` já recorta o excesso — `auto`/`scroll`
        // porque o excesso vira rolagem, `hidden`/`clip` porque ele simplesmente não é pintado. Em
        // nenhum dos dois o elemento chega a cobrir o vizinho, e sem esta linha a regra inventa
        // sobreposição: foi MEDIDO no `/agenda` em 1280 px, onde o selo "Confirmado" sai 47,8 px do
        // próprio bloco mas é cortado pelo `<button>` do cartão, que tem `overflow-hidden` — ali o
        // defeito é o corte (regra `transborda-o-pai`), não cobrir o dia seguinte.
        if (e.overflowDoAncestralX !== null) return false;
        if (e.retangulo.largura <= 0 || e.retangulo.altura <= 0) return false;
        return e.retangulo.direita - pai.retangulo.direita > FOLGA || pai.retangulo.esquerda - e.retangulo.esquerda > FOLGA;
    });

    const defeitos: Defeito[] = [];
    for (const invasor of invasores) {
        const pai = porId.get(invasor.paiId!)!;
        const deCima = ancestrais(invasor);
        // SÓ O EXCESSO, não o elemento inteiro. A linha de ações do orçamento mora numa barra
        // `sticky`, e barra fixa passar por cima do conteúdo que rola é o trabalho dela — medir o
        // retângulo todo acusaria isso. O defeito é a parte que SAIU do cartão, e é ela que cobre
        // a coluna da direita.
        const excesso: Retangulo = {
            esquerda: Math.max(invasor.retangulo.esquerda, pai.retangulo.direita),
            direita: invasor.retangulo.direita,
            topo: invasor.retangulo.topo,
            base: invasor.retangulo.base,
            largura: 0,
            altura: invasor.retangulo.altura,
        };
        excesso.largura = excesso.direita - excesso.esquerda;
        if (excesso.largura <= FOLGA) {
            // Transbordou pela esquerda: o excesso é do outro lado.
            excesso.esquerda = invasor.retangulo.esquerda;
            excesso.direita = Math.min(invasor.retangulo.direita, pai.retangulo.esquerda);
            excesso.largura = excesso.direita - excesso.esquerda;
        }
        if (excesso.largura <= FOLGA) continue;

        let pior: { alvo: ElementoMedido; cruzamento: ReturnType<typeof interseccao> } | null = null;

        for (const alvo of elementos) {
            if (alvo.id === invasor.id || deCima.has(alvo.id)) continue;
            if (ancestrais(alvo).has(invasor.id)) continue; // descendente: estar dentro é o normal
            if (!estaNoFluxo(alvo) || alvo.zIndexExplicito) continue;
            // Quem está dentro de um contêiner que corta não tem retângulo PINTADO confiável: a
            // tabela do orçamento mede 1084 px dentro de um rolador de 596, e dizer que a linha de
            // ações "cobre a tabela" apontaria para pixels que ninguém desenhou.
            if (alvo.overflowDoAncestralX !== null) continue;
            if (alvo.retangulo.largura <= 0 || alvo.retangulo.altura <= 0) continue;

            const cruzamento = interseccao(excesso, alvo.retangulo);
            if (cruzamento.largura <= FOLGA_DE_SOBREPOSICAO || cruzamento.altura <= FOLGA_DE_SOBREPOSICAO) continue;
            if (cruzamento.area <= AREA_MINIMA_DE_SOBREPOSICAO) continue;
            if (!pior || cruzamento.area > pior.cruzamento.area) pior = { alvo, cruzamento };
        }

        // Só o PIOR par por invasor: uma linha que estoura cobre a coluna vizinha e cada
        // descendente dela, e o relatório não ganha nada em listar os dezesseis.
        if (pior) {
            defeitos.push(
                defeito(
                    "sobreposicao",
                    invasor,
                    `saiu ${arredondar(excesso.largura)} px do pai e esse excesso cobre ${arredondar(pior.cruzamento.largura)}×${arredondar(pior.cruzamento.altura)} px de \`${pior.alvo.seletor}\` (${pior.alvo.etiqueta}), que NÃO é irmão dele`,
                    `transbordo-sobre-${Math.round(pior.cruzamento.largura)}x${Math.round(pior.cruzamento.altura)}`,
                ),
            );
        }
    }
    return defeitos;
}

// ── Regra 7 · imagem sem limite ─────────────────────────────────────────────

/**
 * Duas formas do mesmo defeito: a imagem JÁ está mais larga que o pai, ou ainda não está mas
 * vai ficar — `max-width: none` com arquivo maior que o contêiner é uma bomba armada, basta a
 * imagem definitiva ser maior que a de teste.
 */
export function imagemSemLimite(elementos: ElementoMedido[]): Defeito[] {
    const porId = new Map(elementos.map((e) => [e.id, e]));
    const defeitos: Defeito[] = [];

    for (const elemento of elementos) {
        if (!elemento.ehImagem) continue;
        if (elemento.paiId === null) continue;
        const pai = porId.get(elemento.paiId);
        if (!pai || pai.retangulo.largura <= 0) continue;
        if (conteudoAlcancavel(elemento)) continue;

        const excesso = elemento.retangulo.largura - pai.retangulo.largura;
        if (excesso > FOLGA) {
            defeitos.push(
                defeito(
                    "imagem-sem-limite",
                    elemento,
                    `imagem com ${arredondar(elemento.retangulo.largura)} px num contêiner de ${arredondar(pai.retangulo.largura)} px (${arredondar(excesso)} px para fora)`,
                    `imagem-excesso-${Math.round(excesso)}`,
                ),
            );
            continue;
        }

        if (elemento.maxLarguraComputada === "none" && elemento.larguraNatural !== null && elemento.larguraNatural - pai.retangulo.largura > FOLGA) {
            defeitos.push(
                defeito(
                    "imagem-sem-limite",
                    elemento,
                    `sem max-width e com arquivo de ${elemento.larguraNatural} px num contêiner de ${arredondar(pai.retangulo.largura)} px — transborda assim que a largura deixar de ser imposta`,
                    "imagem-sem-max-width",
                ),
            );
        }
    }
    return defeitos;
}

// ── As sete juntas ──────────────────────────────────────────────────────────

// ── Regra 8 · absoluto que escapa do rolador ──────────────────────────

/**
 * O elemento absoluto que NÃO está preso ao rolador acima dele e termina fora da tela.
 *
 * Esta regra não estava no plano, e entrou porque a medição pediu: o `/os/{id}?aba=orcamento`
 * rolava 80 px de lado em 1280 px e nenhuma das sete regras sabia dizer por quê. A causa era um
 * `<span class="sr-only">Ações</span>` absoluto, sem ancestral posicionado até o `<html>`:
 * dentro do `overflow-x-auto` da tabela aos olhos de quem lê o JSX, fora dele aos olhos do
 * navegador. A tabela rola; ele não rola com ela — estica o documento.
 *
 * É um padrão, não um acidente: todo `absolute` dentro de um rolador precisa de um `relative`
 * no caminho. Por isso vira regra, e não conserto pontual.
 */
export function escapaDoRolador(elementos: ElementoMedido[], pagina: MedidaDaPagina): Defeito[] {
    const defeitos: Defeito[] = [];

    for (const elemento of elementos) {
        if (!escapouDoRolador(elemento)) continue;

        const rect = elemento.retangulo;
        const peloDireito = rect.direita - pagina.larguraVisivel;
        const peloEsquerdo = -rect.esquerda;
        const excesso = Math.max(peloDireito, peloEsquerdo);
        // Só incomoda quando de fato sai da tela. Absoluto escapado que fica dentro da área
        // visível não estica documento nenhum, e acusá-lo seria caçar padrão em vez de defeito.
        if (excesso <= FOLGA) continue;

        const lado = peloDireito >= peloEsquerdo ? "direita" : "esquerda";

        // A página está mesmo esticada, ou alguém acima corta o estrago?
        //
        // Com rolagem, este elemento É a causa de um sintoma que a pessoa sente, e a regra
        // existe justamente para NOMEÁ-LO — antes dela, a suite media os 80 px de rolagem do
        // orçamento e não sabia dizer quem os causava. Sem rolagem, o escape é real mas está
        // contido por acidente feliz: continua sendo dívida (basta alguém tirar o `overflow` de
        // cima para a página esticar), só que ninguém sente hoje. Chamar os dois de "impede
        // usar" gastaria a credibilidade da regra no caso que não incomoda.
        const paginaEsticada = pagina.larguraDeRolagem - pagina.larguraVisivel > FOLGA;
        const gravidade: Gravidade = paginaEsticada ? "impede" : "feio";
        const consequencia = paginaEsticada
            ? "é isto que estica o documento"
            : "hoje o estrago está contido por um `overflow` mais acima, mas basta ele sair para a página esticar";

        defeitos.push(
            defeito(
                "escapa-do-rolador",
                elemento,
                `absoluto SEM ancestral posicionado até o rolador (overflow-x: ${elemento.overflowDoAncestralX}): escapa dele e vai ${arredondar(excesso)} px além da borda ${lado} da tela de ${arredondar(pagina.larguraVisivel)} px (x de ${arredondar(rect.esquerda)} a ${arredondar(rect.direita)}). Falta um \`relative\` no caminho — ${consequencia}${elemento.ehSrOnly ? ". Ele é um `sr-only`, invisível para quem olha a tela" : ""}.`,
                `escape-${Math.round(excesso)}-${gravidade}`,
                gravidade,
            ),
        );
    }
    return defeitos;
}

/** Roda as sete regras na coleta e devolve todos os defeitos, na ordem das regras. */
export function avaliar(coleta: Coleta): Defeito[] {
    return [
        ...rolagemDaPagina(coleta.pagina),
        ...conteudoForaDaTela(coleta.elementos, coleta.pagina),
        ...alvoDeToquePequeno(coleta.elementos, coleta.pagina),
        ...sobreposicao(coleta.elementos),
        ...transbordaOPai(coleta.elementos),
        ...textoCortado(coleta.elementos),
        ...imagemSemLimite(coleta.elementos),
        ...escapaDoRolador(coleta.elementos, coleta.pagina),
    ];
}

/**
 * Tira do seletor o que varia de ocorrência para ocorrência: o índice `:nth-of-type(n)`, que
 * distingue linha de linha numa tabela, e o VALOR do `aria-label`, que distingue cartão de
 * cartão — "Ver de onde veio: correia dentada" e "…: fluido de freio" são o MESMO botão em
 * dois cartões do Radar, e o relatório não ganha nada em listá-los duas vezes.
 */
export function normalizarSeletor(seletor: string): string {
    return seletor.replace(/:nth-of-type\(\d+\)/g, ":nth-of-type(n)").replace(/\[aria-label="[^"]*"\]/g, "[aria-label]");
}

/**
 * Junta defeitos repetidos. Uma tabela de vinte linhas com o mesmo botão pequeno em cada uma dá
 * vinte defeitos idênticos; o relatório precisa de UM, com a contagem.
 *
 * A chave é regra + seletor normalizado + ASSINATURA (ver o campo em `Defeito`), e não a medida
 * inteira: a medida traz a largura exata de cada botão, que difere por alguns pixels entre
 * ocorrências do mesmo defeito e por isso nunca agrupava.
 */
export function agrupar(defeitos: Defeito[]): { defeito: Defeito; repeticoes: number }[] {
    const grupos = new Map<string, { defeito: Defeito; repeticoes: number }>();
    for (const d of defeitos) {
        const chave = `${d.regra}|${normalizarSeletor(d.seletor)}|${d.assinatura}`;
        const grupo = grupos.get(chave);
        if (grupo) grupo.repeticoes++;
        else grupos.set(chave, { defeito: d, repeticoes: 1 });
    }
    const ordem: Record<Gravidade, number> = { impede: 0, feio: 1 };
    return [...grupos.values()].sort((a, b) => ordem[a.defeito.gravidade] - ordem[b.defeito.gravidade] || b.repeticoes - a.repeticoes);
}

/** A chave de agrupamento, exposta porque o relatório precisa agrupar ENTRE rotas também. */
export function chaveDeAgrupamento(defeito: Defeito): string {
    return `${defeito.regra}|${normalizarSeletor(defeito.seletor)}|${defeito.assinatura}`;
}

/**
 * Agrupa o MESMO defeito aparecendo em rotas diferentes.
 *
 * MEDIDO: o `<a aria-label="Início">` do cabeçalho (182×32 px) apareceu em 8 das 10 rotas, o
 * campo de busca de 40 px de altura em 3, e os botões de paginação de 36 px em 2 — 13 das 57
 * linhas de alvo de toque fora do Radar eram TRÊS componentes do chrome do app. O inventário por
 * rota multiplica o trabalho de quem conserta: ele vai editar um arquivo, não oito.
 */
export function agruparEntreRotas(entradas: { rota: string; defeito: Defeito }[]): { defeito: Defeito; rotas: string[]; repeticoes: number }[] {
    const grupos = new Map<string, { defeito: Defeito; rotas: Set<string>; repeticoes: number }>();
    for (const { rota, defeito: d } of entradas) {
        const chave = chaveDeAgrupamento(d);
        const grupo = grupos.get(chave);
        if (grupo) {
            grupo.repeticoes++;
            grupo.rotas.add(rota);
        } else {
            grupos.set(chave, { defeito: d, rotas: new Set([rota]), repeticoes: 1 });
        }
    }
    const ordem: Record<Gravidade, number> = { impede: 0, feio: 1 };
    return [...grupos.values()]
        .map((g) => ({ defeito: g.defeito, rotas: [...g.rotas].sort(), repeticoes: g.repeticoes }))
        .sort((a, b) => ordem[a.defeito.gravidade] - ordem[b.defeito.gravidade] || b.rotas.length - a.rotas.length || b.repeticoes - a.repeticoes);
}

/**
 * A medição aconteceu mesmo?
 *
 * Não é regra de layout: é a trava da trava. `null` quando a coleta é plausível, e o motivo em
 * português quando não é. O `responsivo.spec.ts` deve FALHAR com esse motivo em vez de gravar
 * "0 defeitos" — porque "0 defeitos" numa tela de login é a pior saída possível da suíte.
 *
 * O diagnóstico de verdade (conferir que a URL não é `/login` e que a sessão vale) mora no spec,
 * que tem a página na mão; isto aqui é a rede de segurança que funciona mesmo quando ninguém
 * lembrou de conferir.
 */
export function coletaPlausivel(coleta: Coleta): string | null {
    if (coleta.elementos.length < MINIMO_DE_ELEMENTOS_PLAUSIVEL) {
        return `só ${coleta.elementos.length} elementos medidos (mínimo plausível: ${MINIMO_DE_ELEMENTOS_PLAUSIVEL}). A tela de login mede 24; a rota mais enxuta deste sistema mede 66. Isto não é uma tela do app — confira se a sessão caiu.`;
    }
    if (coleta.pagina.larguraVisivel <= 0) return "a página reportou largura visível 0 — o navegador não terminou de montar.";
    return null;
}
