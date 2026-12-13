// GEOMETRIA da tabela de orçamento: o rolador horizontal tem de ser BLOCO CONTÊINER.
//
// TESTE DE RENDER em Node, sem DOM (`renderToStaticMarkup`): a asserção é sobre o HTML, e RECORTA o
// elemento em questão em vez de olhar a página inteira — `toContain("relative")` passaria com
// qualquer outro elemento relativo na árvore, que é como um `h-dvh` na raiz do Radar atravessou 945
// testes verdes.
//
// O defeito, medido na pilha Docker local em 1280×800 na aba de orçamento da OS: a página rolava
// 80 px de lado. A tabela é `min-w-[56rem]` (896 px) dentro de uma coluna de 596, logo rola dentro
// do `overflow-x-auto`. O `<th>` de ações carrega `<span class="sr-only">Ações</span>`, e `sr-only`
// é `position: absolute`. Nenhum ancestral até o `<html>` era posicionado, então o bloco contêiner
// do span era o `<html>`: ele ia para x = 1360 em coordenada de DOCUMENTO, fora do rolador, e
// esticava o documento. Esconder o span também devolveria 1280 px, e é a correção errada — a coluna
// de ações ficaria sem nome acessível. O certo é o rolador virar bloco contêiner.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ItemDoOrcamento } from "@/lib/api/orcamento";
import { QuoteTable } from "./quote-table";

function item(sobrepor: Partial<ItemDoOrcamento> = {}): ItemDoOrcamento {
    return {
        id: "i-1",
        round: 1,
        tipo: "Labor",
        tipoRotulo: "Mão de obra",
        origem: "Manual",
        origemRotulo: "Manual",
        descricao: "Troca de óleo e filtro",
        explicacao: null,
        quantidade: 1,
        precoUnitario: 180,
        desconto: 0,
        total: 180,
        minutos: 60,
        urgencia: "Recommended",
        urgenciaRotulo: "Recomendado",
        aprovacao: "Pending",
        aprovacaoRotulo: "Aguardando",
        aprovadoEm: null,
        segurancaConfirmada: false,
        execucao: "NotStarted",
        execucaoRotulo: "Não iniciado",
        motivoBloqueio: null,
        motivoBloqueioRotulo: null,
        motivoNaoExecutado: null,
        concluidoEm: null,
        origemPeca: null,
        origemPecaRotulo: null,
        servicoId: null,
        pecaId: null,
        kitId: null,
        fornecedorId: null,
        fornecedorNome: null,
        custo: null,
        previsaoRetorno: null,
        executorId: null,
        garantiaDias: null,
        garantiaKm: null,
        cobertoPorGarantia: false,
        fotos: 0,
        rowVersion: 1,
        ...sobrepor,
    };
}

/** Os valores de `class=` de cada elemento que rola de lado. */
function roladores(html: string): string[] {
    return [...html.matchAll(/class="([^"]*)"/g)]
        .map((m) => m[1])
        .filter((classes) => classes.split(/\s+/).includes("overflow-x-auto"));
}

const ehBlocoConteiner = (classes: string) => {
    const tokens = classes.split(/\s+/);
    return tokens.includes("relative") || tokens.includes("absolute") || tokens.includes("fixed") || tokens.includes("sticky");
};

describe("QuoteTable · o rolador horizontal não pode deixar absoluto escapar", () => {
    it("todo `overflow-x-auto` da tabela é bloco contêiner", () => {
        const html = renderToStaticMarkup(<QuoteTable itens={[item()]} readOnly />);
        const encontrados = roladores(html);

        expect(encontrados.length).toBeGreaterThan(0);
        expect(encontrados.filter((c) => !ehBlocoConteiner(c))).toEqual([]);
    });

    it("e o nome acessível da coluna de ações continua lá — não é o span que se esconde", () => {
        const html = renderToStaticMarkup(<QuoteTable itens={[item()]} onRemove={() => {}} />);

        expect(html).toMatch(/<span class="sr-only">Ações<\/span>/);
    });
});
