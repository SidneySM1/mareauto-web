// Os testes DAS REGRAS. Rodam no Vitest que já existe, em Node, sem navegador — e é por isso
// que `medidas.ts` não importa Playwright.
//
// Sem este arquivo a suíte de responsividade seria uma trava sem trava: ninguém saberia se a
// regra deixou de pegar o defeito ou se o defeito foi consertado. Os dois casos que o pedido
// nomeia estão aqui — "um retângulo que transborda é detectado" e "o mesmo retângulo dentro de
// um ancestral com `overflow-x: auto` NÃO é" — e mais um par por regra, cobrindo a isenção que
// cada uma precisa ter para não ser desligada na primeira semana.
import { describe, expect, it } from "vitest";
import { conferirQueNaoCaiuNoLogin } from "./rotas";
import {
    agrupar,
    agruparEntreRotas,
    alvoDeToquePequeno,
    avaliar,
    chaveDeAgrupamento,
    type Coleta,
    coletaPlausivel,
    conteudoForaDaTela,
    type ElementoMedido,
    escapaDoRolador,
    escapouDoRolador,
    imagemSemLimite,
    type MedidaDaPagina,
    MINIMO_DE_ELEMENTOS_PLAUSIVEL,
    type Retangulo,
    rolagemDaPagina,
    sobreposicao,
    textoCortado,
    transbordaOPai,
} from "./medidas";

// ── Construtores de teste ───────────────────────────────────────────────────

function rect(esquerda: number, topo: number, largura: number, altura: number): Retangulo {
    return { esquerda, topo, largura, altura, direita: esquerda + largura, base: topo + altura };
}

/** Elemento com os campos todos no estado "nada de especial"; o teste sobrescreve o que importa. */
function elemento(parcial: Partial<ElementoMedido> & { id: number }): ElementoMedido {
    return {
        paiId: null,
        seletor: `div:nth-of-type(${parcial.id})`,
        etiqueta: "<div>",
        tag: "div",
        classes: [],
        retangulo: rect(0, 0, 100, 50),
        overflowDoAncestralX: null,
        overflowX: "visible",
        posicao: "static",
        zIndexExplicito: false,
        temTransformacao: false,
        transformacaoEmAncestral: false,
        margemNegativa: false,
        deslocado: false,
        interativo: false,
        alvoDeToqueEfetivo: null,
        linkEmLinhaDeTexto: false,
        ehSrOnly: false,
        temAncestralPosicionadoAntesDoRolador: true,
        larguraDeRolagem: 100,
        larguraVisivel: 100,
        ehTextoFolha: false,
        corteDeTextoDeclarado: false,
        ehImagem: false,
        larguraNatural: null,
        maxLarguraComputada: "none",
        ...parcial,
    };
}

const CELULAR: MedidaDaPagina = { largura: 390, altura: 844, larguraDeRolagem: 390, larguraVisivel: 390 };
const PC: MedidaDaPagina = { largura: 1280, altura: 800, larguraDeRolagem: 1280, larguraVisivel: 1280 };

// ── Regra 1 · a página rola de lado ─────────────────────────────────────────

describe("rolagemDaPagina", () => {
    it("acusa quando o conteúdo é mais largo que a tela", () => {
        const defeitos = rolagemDaPagina({ ...CELULAR, larguraDeRolagem: 405 });
        expect(defeitos).toHaveLength(1);
        expect(defeitos[0].regra).toBe("rolagem-da-pagina");
        expect(defeitos[0].gravidade).toBe("impede");
        expect(defeitos[0].medida).toContain("15 px");
    });

    it("não acusa diferença de 1 px, que é arredondamento de subpixel", () => {
        expect(rolagemDaPagina({ ...CELULAR, larguraDeRolagem: 391 })).toHaveLength(0);
    });

    it("não acusa página do tamanho da tela", () => {
        expect(rolagemDaPagina(CELULAR)).toHaveLength(0);
    });
});

// ── Regra 2 · elemento transborda o pai ─────────────────────────────────────

describe("transbordaOPai", () => {
    const pai = elemento({ id: 0, retangulo: rect(0, 0, 358, 200) });

    it("DETECTA um retângulo que transborda o pai", () => {
        const filho = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 674, 100), seletor: "div > span" });
        const defeitos = transbordaOPai([pai, filho]);
        expect(defeitos).toHaveLength(1);
        expect(defeitos[0].regra).toBe("transborda-o-pai");
        expect(defeitos[0].medida).toContain("316 px à direita");
    });

    it("NÃO acusa o MESMO retângulo quando há ancestral com overflow-x: auto", () => {
        // O caso que decide se a suíte sobrevive: a faixa de KPIs, a carga de mecânicos e a
        // tabela de orçamento rolam DE PROPÓSITO. Conteúdo alcançável não é defeito.
        const filho = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 674, 100), overflowDoAncestralX: "auto" });
        expect(transbordaOPai([pai, filho])).toHaveLength(0);
    });

    it("também não acusa com ancestral overflow-x: scroll", () => {
        const filho = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 674, 100), overflowDoAncestralX: "scroll" });
        expect(transbordaOPai([pai, filho])).toHaveLength(0);
    });

    it("ACUSA quando o ancestral corta com overflow-x: hidden — ali o conteúdo some de vez", () => {
        const filho = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 674, 100), overflowDoAncestralX: "hidden" });
        const defeitos = transbordaOPai([pai, filho]);
        expect(defeitos).toHaveLength(1);
        expect(defeitos[0].medida).toContain("overflow-x: hidden");
    });

    it("isenta margem negativa, que é sangria de borda a borda intencional (`-mx-4`)", () => {
        const filho = elemento({ id: 1, paiId: 0, retangulo: rect(-16, 0, 390, 100), margemNegativa: true });
        expect(transbordaOPai([pai, filho])).toHaveLength(0);
    });

    it("isenta `position: absolute`, que sai do fluxo por definição", () => {
        const filho = elemento({ id: 1, paiId: 0, retangulo: rect(350, -8, 24, 24), posicao: "absolute" });
        expect(transbordaOPai([pai, filho])).toHaveLength(0);
    });

    it("acusa transbordo pela esquerda e diz o lado", () => {
        const filho = elemento({ id: 1, paiId: 0, retangulo: rect(-40, 0, 100, 50) });
        expect(transbordaOPai([pai, filho])[0].medida).toContain("à esquerda");
    });

    it("relata só o MAIS EXTERNO de uma cascata: o filho que herdou a largura do pai não é outro defeito", () => {
        // Foi o caso medido no `/inicio`: uma `<section>` 31 px mais larga que o pai arrastou
        // dezesseis descendentes, e a primeira execução relatou 17 defeitos que eram UM.
        const secao = elemento({ id: 1, paiId: 0, retangulo: rect(16, 0, 389, 284), seletor: "main > section" });
        const cabecalho = elemento({ id: 2, paiId: 1, retangulo: rect(16, 0, 389, 49), seletor: "main > section > header" });
        const lista = elemento({ id: 3, paiId: 2, retangulo: rect(16, 49, 389, 235), seletor: "main > section > header > ul" });

        const defeitos = transbordaOPai([pai, secao, cabecalho, lista]);
        expect(defeitos).toHaveLength(1);
        expect(defeitos[0].seletor).toBe("main > section");
    });

    it("mas o filho VOLTA a ser relatado quando transborda bem mais que o ancestral", () => {
        const secao = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 380, 200), seletor: "main > section" });
        const filho = elemento({ id: 2, paiId: 1, retangulo: rect(0, 0, 900, 100), seletor: "main > section > div" });

        const defeitos = transbordaOPai([pai, secao, filho]);
        expect(defeitos).toHaveLength(2);
        expect(defeitos.map((d) => d.seletor)).toEqual(["main > section", "main > section > div"]);
    });

    it("não acusa elemento sem área (lista fechada, item colapsado)", () => {
        const filho = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 674, 0) });
        expect(transbordaOPai([pai, filho])).toHaveLength(0);
    });
});

// ── Regra 3 · alvo de toque pequeno ─────────────────────────────────────────

describe("alvoDeToquePequeno", () => {
    it("acusa botão de 36 px de altura em 390 px", () => {
        const botao = elemento({ id: 0, tag: "button", etiqueta: "<button> \"Filtrar\"", interativo: true, retangulo: rect(10, 10, 80, 36) });
        const defeitos = alvoDeToquePequeno([botao], CELULAR);
        expect(defeitos).toHaveLength(1);
        expect(defeitos[0].medida).toContain("altura de 36 px");
    });

    // ── Calibração do Agente 2: a gravidade deixou de ser a mesma para todos ────
    //
    // Antes, 87 dos 96 defeitos da 1ª rodada saíam com o selo "IMPEDE USAR", e com isso o campo
    // de busca de 358×40 px ficava ao lado do botão de 20×20 px. Estes testes travam a diferença.

    it("36 px SOZINHO é `feio`: fora do padrão de 44 px, mas o dedo acerta", () => {
        const botao = elemento({ id: 0, interativo: true, retangulo: rect(10, 10, 80, 36) });
        const defeitos = alvoDeToquePequeno([botao], CELULAR);
        expect(defeitos[0].gravidade).toBe("feio");
        expect(defeitos[0].medida).toContain("acertável: não há outro alvo de toque na tela para errar");
    });

    // Empilhados, não lado a lado, e a diferença é o ponto da regra: dois botões de 80×36
    // ENCOSTADOS na horizontal têm 84 px entre os centros — o dedo não erra de um para o outro.
    // Os MESMOS dois um sobre o outro têm 36 px, e aí erra. O risco está no eixo CURTO.
    it("o MESMO botão de 36 px AGLOMERADO é `impede`: o vizinho está a menos de 44 px do centro", () => {
        const a = elemento({ id: 0, interativo: true, retangulo: rect(10, 10, 80, 36), seletor: "div > button:nth-of-type(1)" });
        const b = elemento({ id: 1, interativo: true, retangulo: rect(10, 46, 80, 36), seletor: "div > button:nth-of-type(2)" });
        const defeitos = alvoDeToquePequeno([a, b], CELULAR);
        expect(defeitos).toHaveLength(2);
        expect(defeitos.map((d) => d.gravidade)).toEqual(["impede", "impede"]);
        expect(defeitos[0].medida).toContain("aglomerado");
    });

    it("abaixo de 32 px é `impede` mesmo sozinho no meio da tela — o 20×20 do \"Mais ações\"", () => {
        const botao = elemento({ id: 0, interativo: true, retangulo: rect(180, 400, 20, 20) });
        const defeitos = alvoDeToquePequeno([botao], CELULAR);
        expect(defeitos[0].gravidade).toBe("impede");
        expect(defeitos[0].medida).toContain("abaixo de 32 px nenhuma folga salva");
    });

    it("os 24 px dos campos de quantidade do orçamento não ganham isenção: são o piso, não acima dele", () => {
        const campo = elemento({ id: 0, tag: "input", interativo: true, retangulo: rect(100, 300, 56, 24) });
        expect(alvoDeToquePequeno([campo], CELULAR)[0].gravidade).toBe("impede");
    });

    it("o campo de busca de 358×40 px é `feio`, não `impede`: ocupa a linha inteira e não tem vizinho", () => {
        const busca = elemento({ id: 0, tag: "input", interativo: true, retangulo: rect(16, 120, 358, 40) });
        expect(alvoDeToquePequeno([busca], CELULAR)[0].gravidade).toBe("feio");
    });

    it("o rótulo em volta não conta como vizinho de si mesmo: alvo que contém o outro é o mesmo controle", () => {
        const caixa = elemento({ id: 0, tag: "input", interativo: true, retangulo: rect(12, 14, 16, 16), alvoDeToqueEfetivo: rect(0, 0, 200, 36) });
        const dentro = elemento({ id: 1, tag: "button", interativo: true, retangulo: rect(20, 20, 40, 36) });
        const defeitos = alvoDeToquePequeno([caixa, dentro], CELULAR);
        // O `<label>` de 200×36 CONTÉM o botão de 40×36, então não são vizinhos um do outro:
        // ambos saem como `feio`, não como aglomerado.
        expect(defeitos.map((d) => d.gravidade)).toEqual(["feio", "feio"]);
    });

    it("a assinatura separa gravidades: o mesmo 36 px aglomerado e sozinho são dois defeitos no relatório", () => {
        const sozinho = alvoDeToquePequeno([elemento({ id: 0, interativo: true, retangulo: rect(0, 0, 80, 36), seletor: "div > button" })], CELULAR);
        const juntos = alvoDeToquePequeno(
            [
                elemento({ id: 0, interativo: true, retangulo: rect(0, 300, 80, 36), seletor: "div > button" }),
                elemento({ id: 1, interativo: true, retangulo: rect(0, 336, 80, 36), seletor: "div > button" }),
            ],
            CELULAR,
        );
        expect(agrupar([...sozinho, ...juntos])).toHaveLength(2);
    });

    it("aceita exatamente 44 px — é o mínimo da `linha-de-filtros`, não um a mais", () => {
        const botao = elemento({ id: 0, interativo: true, retangulo: rect(10, 10, 44, 44) });
        expect(alvoDeToquePequeno([botao], CELULAR)).toHaveLength(0);
    });

    it("NÃO mede nada em 1280 px: no PC o alvo é o ponteiro do mouse", () => {
        const botao = elemento({ id: 0, interativo: true, retangulo: rect(10, 10, 80, 28) });
        expect(alvoDeToquePequeno([botao], PC)).toHaveLength(0);
    });

    it("usa o rótulo em volta quando ele amplia o alvo (checkbox de 16 px dentro de `<label>` de 44)", () => {
        const caixa = elemento({ id: 0, tag: "input", interativo: true, retangulo: rect(12, 14, 16, 16), alvoDeToqueEfetivo: rect(0, 0, 200, 44) });
        expect(alvoDeToquePequeno([caixa], CELULAR)).toHaveLength(0);
    });

    it("isenta link no meio de uma frase: a altura dele é a da linha de texto", () => {
        const link = elemento({ id: 0, tag: "a", interativo: true, linkEmLinhaDeTexto: true, retangulo: rect(10, 10, 60, 20) });
        expect(alvoDeToquePequeno([link], CELULAR)).toHaveLength(0);
    });

    it("isenta o que está todo fora da tela (gaveta guardada)", () => {
        const botao = elemento({ id: 0, interativo: true, retangulo: rect(-300, 10, 40, 40) });
        expect(alvoDeToquePequeno([botao], CELULAR)).toHaveLength(0);
    });

    it("não mede elemento não interativo, mesmo pequeno", () => {
        const selo = elemento({ id: 0, retangulo: rect(10, 10, 20, 20) });
        expect(alvoDeToquePequeno([selo], CELULAR)).toHaveLength(0);
    });

    it("acusa pela largura quando é ela a dimensão curta", () => {
        const botao = elemento({ id: 0, interativo: true, retangulo: rect(10, 10, 30, 48) });
        expect(alvoDeToquePequeno([botao], CELULAR)[0].medida).toContain("largura de 30 px");
    });
});

// ── Regra 4 · conteúdo fora da tela ─────────────────────────────────────────

describe("conteudoForaDaTela", () => {
    it("acusa o botão que foi parar em x = −86 (o defeito que originou a suíte)", () => {
        const botao = elemento({ id: 0, interativo: true, posicao: "absolute", retangulo: rect(-86, 20, 44, 44) });
        const defeitos = conteudoForaDaTela([botao], CELULAR);
        expect(defeitos).toHaveLength(1);
        expect(defeitos[0].medida).toContain("86 px antes da borda esquerda");
    });

    it("acusa quem passa da borda direita", () => {
        const faixa = elemento({ id: 0, retangulo: rect(16, 0, 500, 60) });
        expect(conteudoForaDaTela([faixa], CELULAR)[0].medida).toContain("126 px depois da borda direita");
    });

    it("NÃO acusa carrossel deliberado: o conteúdo rola e a pessoa alcança", () => {
        const cartao = elemento({ id: 0, retangulo: rect(200, 0, 300, 120), overflowDoAncestralX: "auto" });
        expect(conteudoForaDaTela([cartao], CELULAR)).toHaveLength(0);
    });

    it("isenta painel INTEIRO fora da tela quando ele se esconde por transformação", () => {
        const gaveta = elemento({ id: 0, retangulo: rect(-390, 0, 390, 844), temTransformacao: true });
        expect(conteudoForaDaTela([gaveta], CELULAR)).toHaveLength(0);
    });

    it("isenta os BOTÕES dentro da gaveta guardada: a transformação está no ancestral", () => {
        const botaoDaGaveta = elemento({ id: 0, interativo: true, retangulo: rect(-350, 40, 44, 44), transformacaoEmAncestral: true });
        expect(conteudoForaDaTela([botaoDaGaveta], CELULAR)).toHaveLength(0);
    });

    it("isenta caixa não interativa fora da tela: sem nada para tocar, não há o que alcançar", () => {
        const caixa = elemento({ id: 0, retangulo: rect(-390, 0, 390, 844) });
        expect(conteudoForaDaTela([caixa], CELULAR)).toHaveLength(0);
    });

    it("relata só o mais externo também fora da tela: 17 descendentes de uma seção larga são um defeito", () => {
        const raiz = elemento({ id: 0, retangulo: rect(0, 0, 390, 2000) });
        const secao = elemento({ id: 1, paiId: 0, retangulo: rect(16, 950, 389, 284), seletor: "main > section" });
        const filhos = Array.from({ length: 16 }, (_, i) =>
            elemento({ id: 2 + i, paiId: 1, retangulo: rect(16, 999 + i, 389, 59), seletor: `main > section > *:nth-of-type(${i + 1})` }),
        );
        const defeitos = conteudoForaDaTela([raiz, secao, ...filhos], CELULAR);
        expect(defeitos).toHaveLength(1);
        expect(defeitos[0].seletor).toBe("main > section");
    });

    it("não isenta `fixed`: rodapé fixo que sai da tela é defeito, não decisão de layout", () => {
        const rodape = elemento({ id: 0, posicao: "fixed", retangulo: rect(100, 780, 400, 64) });
        expect(conteudoForaDaTela([rodape], CELULAR)).toHaveLength(1);
    });
});

// ── Regra 5 · texto cortado ─────────────────────────────────────────────────

describe("textoCortado", () => {
    it("acusa corte SILENCIOSO: `overflow-hidden` sem reticências", () => {
        const texto = elemento({
            id: 0,
            ehTextoFolha: true,
            overflowX: "hidden",
            larguraDeRolagem: 240,
            larguraVisivel: 180,
            etiqueta: '<p> "Mercedes-Benz Sprinter 2018"',
        });
        const defeitos = textoCortado([texto]);
        expect(defeitos).toHaveLength(1);
        expect(defeitos[0].medida).toContain("60 px de texto cortados sem reticências");
    });

    it("isenta `truncate`: o corte com reticências é a intenção DECLARADA", () => {
        const texto = elemento({ id: 0, ehTextoFolha: true, overflowX: "hidden", corteDeTextoDeclarado: true, larguraDeRolagem: 240, larguraVisivel: 180 });
        expect(textoCortado([texto])).toHaveLength(0);
    });

    it("isenta quem rola: `overflow-x: auto` deixa a pessoa alcançar o resto", () => {
        const texto = elemento({ id: 0, ehTextoFolha: true, overflowX: "auto", larguraDeRolagem: 240, larguraVisivel: 180 });
        expect(textoCortado([texto])).toHaveLength(0);
    });

    it("não acusa contêiner sem texto próprio: quem desenha a letra é o filho", () => {
        const caixa = elemento({ id: 0, ehTextoFolha: false, overflowX: "hidden", larguraDeRolagem: 240, larguraVisivel: 180 });
        expect(textoCortado([caixa])).toHaveLength(0);
    });
});

// ── Regra 6 · sobreposição ──────────────────────────────────────────────────

describe("sobreposicao", () => {
    const pai = elemento({ id: 0, retangulo: rect(0, 0, 390, 400) });

    it("acusa dois irmãos no fluxo que se montam", () => {
        const a = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 200, 100) });
        const b = elemento({ id: 2, paiId: 0, retangulo: rect(0, 60, 200, 100), seletor: "div > b", etiqueta: "<b>" });
        const defeitos = sobreposicao([pai, a, b]);
        expect(defeitos).toHaveLength(1);
        expect(defeitos[0].medida).toContain("200×40 px");
    });

    it("NÃO acusa irmãos que só encostam — a lasca de subpixel não é sobreposição", () => {
        // 0,6 px × 300 px daria 180 px² e passaria o limiar de área do plano. É por isso que a
        // regra exige mais de 2 px nos DOIS eixos.
        const a = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 300, 100) });
        const b = elemento({ id: 2, paiId: 0, retangulo: rect(0, 99.4, 300, 100) });
        expect(sobreposicao([pai, a, b])).toHaveLength(0);
    });

    it("isenta `z-index` explícito: sobrepor é o trabalho declarado dele", () => {
        const a = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 200, 100) });
        const b = elemento({ id: 2, paiId: 0, retangulo: rect(0, 60, 200, 100), zIndexExplicito: true });
        expect(sobreposicao([pai, a, b])).toHaveLength(0);
    });

    it("isenta pilha de avatares, que se sobrepõe por margem negativa", () => {
        const a = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 32, 32) });
        const b = elemento({ id: 2, paiId: 0, retangulo: rect(24, 0, 32, 32), margemNegativa: true });
        expect(sobreposicao([pai, a, b])).toHaveLength(0);
    });

    it("isenta `absolute` e `sticky`, que não estão no fluxo", () => {
        const a = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 200, 100), posicao: "sticky" });
        const b = elemento({ id: 2, paiId: 0, retangulo: rect(0, 60, 200, 100), posicao: "absolute" });
        expect(sobreposicao([pai, a, b])).toHaveLength(0);
    });

    it("não compara elementos de pais diferentes: não são irmãos", () => {
        const a = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 200, 100) });
        const b = elemento({ id: 2, paiId: 9, retangulo: rect(0, 60, 200, 100) });
        expect(sobreposicao([pai, a, b])).toHaveLength(0);
    });

    // ── Calibração do Agente 2: a sobreposição que a regra dos IRMÃOS não pega ──
    //
    // A sonda (defeito conhecido injetado na régua de verdade, a sonda ficou em `.responsivo/sonda.mjs`, fora do versionamento) mostrou
    // que a regra acusa colisão de célula de grade e NÃO acusa a linha que estoura o pai e cai
    // sobre a coluna vizinha — que é a única forma de sobreposição que esta base produz de fato,
    // medida no `/os/{id}?aba=orcamento` em 1280 px.

    it("ACUSA a linha que saiu do pai e caiu sobre a coluna vizinha, que não é irmã dela", () => {
        const raiz = elemento({ id: 0, retangulo: rect(0, 0, 400, 100) });
        const colunaEsquerda = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 200, 100) });
        const colunaDireita = elemento({ id: 2, paiId: 0, retangulo: rect(200, 0, 200, 100), etiqueta: "<div> \"coluna vizinha\"" });
        // A linha de ações: 380 px dentro de uma coluna de 200 px, sem nada que corte.
        const linha = elemento({ id: 3, paiId: 1, retangulo: rect(0, 20, 380, 40), etiqueta: "<div> \"três botões\"" });

        const defeitos = sobreposicao([raiz, colunaEsquerda, colunaDireita, linha]);
        expect(defeitos).toHaveLength(1);
        expect(defeitos[0].regra).toBe("sobreposicao");
        expect(defeitos[0].medida).toContain("do pai e esse excesso cobre");
        expect(defeitos[0].medida).toContain("coluna vizinha");
    });

    it("não acusa o DESCENDENTE do invasor: estar dentro de quem estourou é o normal", () => {
        const raiz = elemento({ id: 0, retangulo: rect(0, 0, 400, 100) });
        const coluna = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 200, 100) });
        const linha = elemento({ id: 2, paiId: 1, retangulo: rect(0, 20, 380, 40) });
        const botao = elemento({ id: 3, paiId: 2, retangulo: rect(240, 20, 120, 40) });
        expect(sobreposicao([raiz, coluna, linha, botao])).toHaveLength(0);
    });

    it("não acusa transbordo que ROLA: dentro de `overflow-x: auto` a pessoa alcança e nada é coberto", () => {
        const raiz = elemento({ id: 0, retangulo: rect(0, 0, 400, 100) });
        const coluna = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 200, 100) });
        const vizinha = elemento({ id: 2, paiId: 0, retangulo: rect(200, 0, 200, 100) });
        const tabela = elemento({ id: 3, paiId: 1, retangulo: rect(0, 20, 380, 40), overflowDoAncestralX: "auto" });
        expect(sobreposicao([raiz, coluna, vizinha, tabela])).toHaveLength(0);
    });

    it("não acusa transbordo CORTADO por `overflow-hidden`: o excesso não é pintado, então não cobre nada", () => {
        // Medido no `/agenda` em 1280 px: o selo "Confirmado" sai 47,8 px do bloco dele e é
        // cortado pelo `<button>` do cartão. Sem esta isenção a régua inventava que ele cobre o
        // dia seguinte — e inventar defeito é tão ruim quanto deixar passar.
        const raiz = elemento({ id: 0, retangulo: rect(0, 0, 400, 100) });
        const coluna = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 200, 100) });
        const vizinha = elemento({ id: 2, paiId: 0, retangulo: rect(200, 0, 200, 100), etiqueta: "<div> \"dia seguinte\"" });
        const selo = elemento({ id: 3, paiId: 1, retangulo: rect(100, 20, 280, 22), overflowDoAncestralX: "hidden" });
        expect(sobreposicao([raiz, coluna, vizinha, selo])).toHaveLength(0);
    });

    it("relata UM par por invasor, o pior: a coluna coberta e os dezesseis filhos dela são um defeito", () => {
        const raiz = elemento({ id: 0, retangulo: rect(0, 0, 400, 100) });
        const coluna = elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 200, 100) });
        const vizinha = elemento({ id: 2, paiId: 0, retangulo: rect(200, 0, 200, 100) });
        const filhos = [3, 4, 5, 6].map((id) => elemento({ id, paiId: 2, retangulo: rect(200, (id - 3) * 25, 200, 25) }));
        const linha = elemento({ id: 9, paiId: 1, retangulo: rect(0, 0, 380, 100) });
        expect(sobreposicao([raiz, coluna, vizinha, ...filhos, linha])).toHaveLength(1);
    });
});

// ── A trava da trava · a medição aconteceu? ─────────────────────────────────

describe("coletaPlausivel", () => {
    const pagina: MedidaDaPagina = { ...PC };
    const coletaCom = (quantos: number): Coleta => ({
        pagina,
        elementos: Array.from({ length: quantos }, (_, i) => elemento({ id: i })),
        elementosIgnoradosPorTeto: 0,
    });

    it("aceita uma rota de verdade: a mais enxuta deste sistema mediu 66 elementos", () => {
        expect(coletaPlausivel(coletaCom(66))).toBeNull();
    });

    it("RECUSA a tela de login, que mede 24 elementos e passaria verde", () => {
        const motivo = coletaPlausivel(coletaCom(24));
        expect(motivo).toContain("24 elementos medidos");
        expect(motivo).toContain("sessão caiu");
    });

    it("o limiar é o próprio `MINIMO_DE_ELEMENTOS_PLAUSIVEL`, não um número solto", () => {
        expect(coletaPlausivel(coletaCom(MINIMO_DE_ELEMENTOS_PLAUSIVEL))).toBeNull();
        expect(coletaPlausivel(coletaCom(MINIMO_DE_ELEMENTOS_PLAUSIVEL - 1))).not.toBeNull();
    });

    it("recusa página com largura visível 0: o navegador não terminou de montar", () => {
        expect(coletaPlausivel({ ...coletaCom(100), pagina: { ...pagina, larguraVisivel: 0 } })).toContain("não terminou de montar");
    });
});

// ── Regra 7 · imagem sem limite ─────────────────────────────────────────────

describe("imagemSemLimite", () => {
    const pai = elemento({ id: 0, retangulo: rect(0, 0, 200, 200) });

    it("acusa imagem desenhada mais larga que o contêiner", () => {
        const img = elemento({ id: 1, paiId: 0, ehImagem: true, retangulo: rect(0, 0, 320, 200), larguraNatural: 320 });
        const defeitos = imagemSemLimite([pai, img]);
        expect(defeitos).toHaveLength(1);
        expect(defeitos[0].medida).toContain("120 px para fora");
    });

    it("acusa a bomba armada: `max-width: none` com arquivo maior que o contêiner", () => {
        const img = elemento({ id: 1, paiId: 0, ehImagem: true, retangulo: rect(0, 0, 200, 120), larguraNatural: 1200, maxLarguraComputada: "none" });
        expect(imagemSemLimite([pai, img])[0].medida).toContain("sem max-width");
    });

    it("não acusa imagem com `max-width: 100%`, mesmo com arquivo enorme", () => {
        const img = elemento({ id: 1, paiId: 0, ehImagem: true, retangulo: rect(0, 0, 200, 120), larguraNatural: 1200, maxLarguraComputada: "100%" });
        expect(imagemSemLimite([pai, img])).toHaveLength(0);
    });

    it("não acusa imagem dentro de rolagem deliberada", () => {
        const img = elemento({ id: 1, paiId: 0, ehImagem: true, retangulo: rect(0, 0, 320, 200), larguraNatural: 320, overflowDoAncestralX: "auto" });
        expect(imagemSemLimite([pai, img])).toHaveLength(0);
    });
});

// ── As sete juntas, e o agrupamento ─────────────────────────────────────────

describe("avaliar", () => {
    it("junta as sete regras e põe o que IMPEDE usar antes do que fica feio", () => {
        const coleta: Coleta = {
            pagina: { ...CELULAR, larguraDeRolagem: 420 },
            elementos: [
                elemento({ id: 0, retangulo: rect(0, 0, 358, 300) }),
                elemento({ id: 1, paiId: 0, retangulo: rect(0, 0, 500, 60) }),
                elemento({ id: 2, paiId: 0, interativo: true, retangulo: rect(0, 100, 40, 30) }),
            ],
            elementosIgnoradosPorTeto: 0,
        };
        const defeitos = avaliar(coleta);
        const regras = defeitos.map((d) => d.regra);
        expect(regras).toContain("rolagem-da-pagina");
        expect(regras).toContain("conteudo-fora-da-tela");
        expect(regras).toContain("alvo-de-toque-pequeno");
        expect(regras).toContain("transborda-o-pai");

        const agrupados = agrupar(defeitos);
        expect(agrupados[0].defeito.gravidade).toBe("impede");
        expect(agrupados.at(-1)!.defeito.gravidade).toBe("feio");
    });

    it("tela sem defeito nenhum devolve lista vazia", () => {
        const coleta: Coleta = {
            pagina: CELULAR,
            elementos: [
                elemento({ id: 0, retangulo: rect(0, 0, 390, 300) }),
                elemento({ id: 1, paiId: 0, retangulo: rect(16, 0, 358, 60) }),
                elemento({ id: 2, paiId: 0, interativo: true, retangulo: rect(16, 80, 120, 44) }),
            ],
            elementosIgnoradosPorTeto: 0,
        };
        expect(avaliar(coleta)).toHaveLength(0);
    });
});

describe("agrupar", () => {
    it("junta vinte linhas de tabela com o mesmo botão pequeno num defeito com a contagem", () => {
        const defeitos = Array.from({ length: 20 }, (_, i) =>
            alvoDeToquePequeno(
                [elemento({ id: i, interativo: true, retangulo: rect(10, i * 48, 36, 36), seletor: `tbody > tr:nth-of-type(${i + 1}) > td > button` })],
                CELULAR,
            ),
        ).flat();

        const agrupados = agrupar(defeitos);
        expect(agrupados).toHaveLength(1);
        expect(agrupados[0].repeticoes).toBe(20);
        expect(agrupados[0].defeito.seletor).toContain("nth-of-type(1)");
    });

    it("junta o MESMO botão em dez cartões do Radar, mesmo com aria-label diferente em cada um", () => {
        // Medido no `/radar` em 390 px: dez cartões, três botões baixos em cada. O rótulo entra
        // no seletor ("Ver de onde veio: correia dentada", "…: fluido de freio"), e a largura
        // muda com ele — então sem normalizar saíam trinta linhas para três defeitos.
        const motivos = ["correia dentada", "fluido de freio", "óleo há 1 ano", "pastilhas de freio", "alinhamento vencido"];
        const defeitos = motivos.flatMap((motivo, i) =>
            alvoDeToquePequeno(
                [
                    elemento({
                        id: i,
                        interativo: true,
                        retangulo: rect(16, 500 + i * 700, 190 + i * 9, 36),
                        seletor: `article:nth-of-type(${i + 1}) > footer > button[aria-label="Ver de onde veio: ${motivo}"]`,
                    }),
                ],
                CELULAR,
            ),
        );

        const agrupados = agrupar(defeitos);
        expect(agrupados).toHaveLength(1);
        expect(agrupados[0].repeticoes).toBe(5);
        // A assinatura carrega a gravidade desde a calibração do Agente 2 (cada cartão foi medido
        // sozinho nesta montagem, então o botão não tem vizinho e sai como `feio`).
        expect(agrupados[0].defeito.assinatura).toBe("altura-36-feio");
    });

    it("não junta alturas diferentes: 20 px e 36 px são dois defeitos", () => {
        const baixo = alvoDeToquePequeno([elemento({ id: 0, interativo: true, retangulo: rect(0, 0, 58, 20), seletor: "article > button" })], CELULAR);
        const medio = alvoDeToquePequeno([elemento({ id: 1, interativo: true, retangulo: rect(0, 0, 58, 36), seletor: "article > button" })], CELULAR);
        expect(agrupar([...baixo, ...medio])).toHaveLength(2);
    });

    it("mantém separados defeitos de seletores de verdade diferentes", () => {
        const a = alvoDeToquePequeno([elemento({ id: 0, interativo: true, retangulo: rect(0, 0, 36, 36), seletor: "header > button" })], CELULAR);
        const b = alvoDeToquePequeno([elemento({ id: 1, interativo: true, retangulo: rect(0, 0, 36, 36), seletor: "footer > button" })], CELULAR);
        expect(agrupar([...a, ...b])).toHaveLength(2);
    });
});

// ── Calibração do Agente 2 · o mesmo defeito em oito rotas é UM defeito ─────

describe("agruparEntreRotas", () => {
    /** O `<a aria-label="Início">` do cabeçalho, 182×32 px, igual em toda rota. */
    const inicioDoCabecalho = (rota: string) => ({
        rota,
        defeito: alvoDeToquePequeno(
            [
                elemento({
                    id: 0,
                    tag: "a",
                    interativo: true,
                    retangulo: rect(16, 12, 182, 32),
                    seletor: '#root > div:nth-of-type(6) > div > header > a[aria-label="Início"]',
                    etiqueta: '<a> "Início"',
                }),
            ],
            CELULAR,
        )[0],
    });

    it("junta o cabeçalho das oito rotas num defeito e diz em quais ele aparece", () => {
        const rotas = ["agenda", "clientes", "inicio", "os-detalhe", "os-lista", "os-orcamento", "patio", "veiculos"];
        const grupos = agruparEntreRotas(rotas.map(inicioDoCabecalho));
        expect(grupos).toHaveLength(1);
        expect(grupos[0].rotas).toHaveLength(8);
        expect(grupos[0].repeticoes).toBe(8);
        expect(grupos[0].rotas).toContain("patio");
    });

    it("não junta defeitos de componentes diferentes que por acaso medem o mesmo", () => {
        const busca = {
            rota: "clientes",
            defeito: alvoDeToquePequeno([elemento({ id: 0, tag: "input", interativo: true, retangulo: rect(16, 100, 358, 40), seletor: "main > div > input" })], CELULAR)[0],
        };
        expect(agruparEntreRotas([inicioDoCabecalho("clientes"), busca])).toHaveLength(2);
    });

    it("põe o que IMPEDE usar antes do que fica feio, e o que aparece em mais rotas antes", () => {
        const bloqueia = {
            rota: "os-lista",
            defeito: alvoDeToquePequeno([elemento({ id: 0, interativo: true, retangulo: rect(300, 400, 20, 20), seletor: "td > button" })], CELULAR)[0],
        };
        const grupos = agruparEntreRotas([inicioDoCabecalho("agenda"), inicioDoCabecalho("patio"), bloqueia]);
        expect(grupos[0].defeito.gravidade).toBe("impede");
        expect(grupos[1].rotas).toHaveLength(2);
    });

    it("a chave de agrupamento é a mesma que `agrupar` usa — uma definição, dois usos", () => {
        const [defeito] = alvoDeToquePequeno([elemento({ id: 0, interativo: true, retangulo: rect(0, 0, 40, 40), seletor: "div > button:nth-of-type(3)" })], CELULAR);
        // 40×40 sozinho: 4 px abaixo do padrão do projeto, sem vizinho que atrapalhe → `feio`.
        expect(chaveDeAgrupamento(defeito)).toBe("alvo-de-toque-pequeno|div > button:nth-of-type(n)|largura-40-feio");
    });
});

// ── Regra 8 · absoluto que escapa do rolador ──────────────────────────

describe("escapaDoRolador", () => {
    const PC_LARGO: MedidaDaPagina = { largura: 1280, altura: 800, larguraDeRolagem: 1360, larguraVisivel: 1280 };

    it("nomeia a causa dos 80 px de rolagem do orçamento: um `sr-only` absoluto sem `relative` no caminho", () => {
        // Medido no `/os/{id}?aba=orcamento` em 1280 px. O <span class="sr-only">Ações</span> da
        // tabela é absoluto e não tem ancestral posicionado até o <html>: o `overflow-x-auto` da
        // tabela parece contê-lo e não contém. Ele vai a x = 1360 e estica o documento.
        const vilao = elemento({
            id: 0,
            posicao: "absolute",
            ehSrOnly: true,
            overflowDoAncestralX: "auto",
            temAncestralPosicionadoAntesDoRolador: false,
            retangulo: rect(1359, 695, 1, 1),
            etiqueta: '<span> "Ações"',
            seletor: "table > thead > tr > th:nth-of-type(7) > span",
        });

        const defeitos = escapaDoRolador([vilao], PC_LARGO);
        expect(defeitos).toHaveLength(1);
        expect(defeitos[0].gravidade).toBe("impede");
        expect(defeitos[0].medida).toContain("Falta um `relative` no caminho");
        expect(defeitos[0].medida).toContain("sr-only");
    });

    it("com a página JÁ contida, o escape é dívida e não urgência: `feio`, não `impede`", () => {
        // Depois que o Agente 4 pôs `relative` no rolador, a página parou de esticar. Um escape
        // que não estica nada hoje continua sendo risco, mas não é "impede usar" — chamar os
        // dois de urgente gasta a credibilidade da régua no caso que ninguém sente.
        const PC_CONTIDO = { largura: 1280, altura: 800, larguraDeRolagem: 1280, larguraVisivel: 1280 };
        const latente = elemento({
            id: 0,
            posicao: "absolute",
            overflowDoAncestralX: "hidden",
            temAncestralPosicionadoAntesDoRolador: false,
            retangulo: rect(1359, 0, 1, 1),
        });
        const defeitos = escapaDoRolador([latente], PC_CONTIDO);
        expect(defeitos).toHaveLength(1);
        expect(defeitos[0].gravidade).toBe("feio");
        expect(defeitos[0].medida).toContain("basta ele sair para a página esticar");
    });

    it("NÃO acusa absoluto que TEM ancestral posicionado antes do rolador — esse rola junto", () => {
        const comportado = elemento({
            id: 0,
            posicao: "absolute",
            overflowDoAncestralX: "auto",
            temAncestralPosicionadoAntesDoRolador: true,
            retangulo: rect(1359, 695, 1, 1),
        });
        expect(escapaDoRolador([comportado], PC_LARGO)).toHaveLength(0);
    });

    it("não acusa absoluto escapado que fica DENTRO da tela: escapar só incomoda quando sai", () => {
        const dentro = elemento({
            id: 0,
            posicao: "absolute",
            overflowDoAncestralX: "auto",
            temAncestralPosicionadoAntesDoRolador: false,
            retangulo: rect(100, 200, 40, 20),
        });
        expect(escapaDoRolador([dentro], PC_LARGO)).toHaveLength(0);
    });

    it("não acusa elemento no fluxo: a regra é sobre `position: absolute`", () => {
        const noFluxo = elemento({ id: 0, overflowDoAncestralX: "auto", temAncestralPosicionadoAntesDoRolador: false, retangulo: rect(1359, 0, 1, 1) });
        expect(escapaDoRolador([noFluxo], PC_LARGO)).toHaveLength(0);
    });

    it("não acusa quando não há rolador nenhum acima: não há de que escapar", () => {
        const semRolador = elemento({ id: 0, posicao: "absolute", overflowDoAncestralX: null, temAncestralPosicionadoAntesDoRolador: false, retangulo: rect(1359, 0, 1, 1) });
        expect(escapouDoRolador(semRolador)).toBe(false);
        expect(escapaDoRolador([semRolador], PC_LARGO)).toHaveLength(0);
    });

    it("`conteudoForaDaTela` passa a bola em vez de relatar o mesmo elemento com outro nome", () => {
        const vilao = elemento({
            id: 0,
            posicao: "absolute",
            overflowDoAncestralX: "auto",
            temAncestralPosicionadoAntesDoRolador: false,
            retangulo: rect(1359, 695, 1, 1),
        });
        expect(conteudoForaDaTela([vilao], PC_LARGO)).toHaveLength(0);
        expect(escapaDoRolador([vilao], PC_LARGO)).toHaveLength(1);
    });
});

// ── `sr-only`: colhido, e isento só onde deve ────────────────────────

describe("sr-only", () => {
    it("não conta como texto cortado: 1×1 px com overflow hidden é o que ele É", () => {
        const rotulo = elemento({ id: 0, ehSrOnly: true, ehTextoFolha: true, overflowX: "hidden", larguraDeRolagem: 145, larguraVisivel: 1 });
        expect(textoCortado([rotulo])).toHaveLength(0);
    });

    it("não conta como alvo de toque pequeno: dedo nenhum precisa acertá-lo", () => {
        const campo = elemento({ id: 0, ehSrOnly: true, interativo: true, retangulo: rect(0, 0, 1, 1) });
        expect(alvoDeToquePequeno([campo], CELULAR)).toHaveLength(0);
    });

    it("MAS continua valendo nas outras regras: um `sr-only` mal posto estica o documento igual", () => {
        const vilao = elemento({
            id: 0,
            ehSrOnly: true,
            posicao: "absolute",
            overflowDoAncestralX: "auto",
            temAncestralPosicionadoAntesDoRolador: false,
            retangulo: rect(1359, 0, 1, 1),
        });
        expect(escapaDoRolador([vilao], { largura: 1280, altura: 800, larguraDeRolagem: 1360, larguraVisivel: 1280 })).toHaveLength(1);
    });
});

// ── As guardas contra o verde falso ────────────────────────────────

describe("coletaPlausivel", () => {
    const coletaCom = (quantos: number): Coleta => ({
        pagina: CELULAR,
        elementos: Array.from({ length: quantos }, (_, i) => elemento({ id: i })),
        elementosIgnoradosPorTeto: 0,
    });

    it("reprova a tela de login, que mede 24 elementos", () => {
        const motivo = coletaPlausivel(coletaCom(24));
        expect(motivo).not.toBeNull();
        expect(motivo).toContain("confira se a sessão caiu");
    });

    it("aprova uma tela de verdade do app", () => {
        expect(coletaPlausivel(coletaCom(156))).toBeNull();
    });

    it("reprova página com largura visível 0: o navegador não terminou de montar", () => {
        const coleta: Coleta = { ...coletaCom(200), pagina: { ...CELULAR, larguraVisivel: 0 } };
        expect(coletaPlausivel(coleta)).not.toBeNull();
    });
});

describe("conferirQueNaoCaiuNoLogin", () => {
    it("aprova quando o navegador parou onde se pediu", () => {
        expect(conferirQueNaoCaiuNoLogin("http://mareauto.localhost/agenda", "/agenda")).toBeNull();
    });

    it("aprova ignorando a query: `?aba=orcamento` continua sendo a mesma tela", () => {
        expect(conferirQueNaoCaiuNoLogin("http://mareauto.localhost/os/abc?aba=orcamento", "/os/abc?aba=orcamento")).toBeNull();
    });

    it("REPROVA o desvio para /login e explica a rotação do refresh token", () => {
        const motivo = conferirQueNaoCaiuNoLogin("http://mareauto.localhost/login", "/inicio");
        expect(motivo).not.toBeNull();
        expect(motivo).toContain("a sessão caiu");
        expect(motivo).toContain("um worker só");
    });

    it("reprova /sem-acesso dizendo que é permissão, não responsividade", () => {
        const motivo = conferirQueNaoCaiuNoLogin("http://mareauto.localhost/sem-acesso", "/financeiro");
        expect(motivo).toContain("permissão");
    });

    it("reprova qualquer outro desvio", () => {
        expect(conferirQueNaoCaiuNoLogin("http://mareauto.localhost/os", "/patio")).toContain("Medir outra tela");
    });
});
