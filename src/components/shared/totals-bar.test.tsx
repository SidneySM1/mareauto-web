// GEOMETRIA da barra de totais: a linha de ações TEM de poder quebrar.
//
// TESTE DE RENDER em Node, sem DOM (`renderToStaticMarkup`); a asserção é sobre o HTML e RECORTA o
// elemento — `toContain("flex-wrap")` passaria com a `dl` de detalhes, que já tinha
// `lg:flex-wrap`, e deixaria a linha de ações exatamente como estava.
//
// O defeito, medido na pilha Docker local em 1280×800 na aba de orçamento da OS: a linha de ações
// saía 141,6 px FORA do pai e cobria 121,6×44 px do `<aside>` "Últimos acontecimentos". A
// `TotalsBar` não ocupa a tela — no desktop ela vive na coluna de 596 px da OS —, e as três ações
// do balcão são `size="lg"` com `whitespace-nowrap`: min-content de 761,6 px numa linha sem
// `flex-wrap`.
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button } from "@/components/base/buttons/button";
import { TotalsBar, type TotalsBarTotals } from "./totals-bar";

const totais: TotalsBarTotals = {
    maoDeObra: 480,
    pecas: 320,
    taxas: 0,
    terceiros: 0,
    descontos: 0,
    total: 800,
};

/** As três ações reais do balcão — as que foram medidas em 761,6 px de min-content. */
const acoesDoBalcao: ReactNode = (
    <>
        <Button size="lg" color="secondary">
            Pedir autorização
        </Button>
        <Button size="lg" color="secondary">
            Aprovar no balcão
        </Button>
        <Button size="lg">Enviar para aprovação</Button>
    </>
);

/** Recorta a `<div>` que embrulha as ações: a última do HTML com `justify-end`. */
function classeDasAcoes(html: string): string {
    const achados = [...html.matchAll(/class="([^"]*)"/g)]
        .map((m) => m[1])
        .filter((c) => c.split(/\s+/).some((t) => t.endsWith("justify-end")));

    expect(achados).toHaveLength(1);
    return achados[0];
}

/** Recorta a linha de total + ações: a que alinha os dois lados com `justify-between`. */
function classeDaLinha(html: string): string {
    const achados = [...html.matchAll(/class="([^"]*)"/g)]
        .map((m) => m[1])
        .filter((c) => c.split(/\s+/).some((t) => t.endsWith("justify-between") && t.startsWith("lg:")));

    expect(achados).toHaveLength(1);
    return achados[0];
}

describe("TotalsBar · a linha de ações quebra em vez de transbordar a coluna de 596 px", () => {
    it("o grupo de ações declara quebra e pode encolher", () => {
        const classes = classeDasAcoes(renderToStaticMarkup(<TotalsBar totals={totais} actions={acoesDoBalcao} />)).split(/\s+/);

        expect(classes).toContain("sm:flex-wrap");
        // Item de flex tem `min-width: auto`; sem `min-w-0` o grupo continuaria empurrando o pai.
        expect(classes).toContain("min-w-0");
    });

    it("a linha que junta total e ações também quebra no desktop", () => {
        const classes = classeDaLinha(renderToStaticMarkup(<TotalsBar totals={totais} actions={acoesDoBalcao} />)).split(/\s+/);

        expect(classes).toContain("lg:flex-wrap");
    });

    it("sem ações nenhuma, nada do grupo é renderizado", () => {
        const html = renderToStaticMarkup(<TotalsBar totals={totais} />);

        expect(html).not.toMatch(/justify-end/);
    });
});

// "Nenhum item no orçamento ainda." embaixo de uma lista CHEIA de itens.
//
// Essas linhas são a DECOMPOSIÇÃO (mão de obra, peças, taxas, terceiros, descontos) e somem quando
// valem zero. A página pública do cliente (`/p/os/:token/orcamento`) manda todas zeradas e só o
// total — porque o que importa ali é o que ele selecionou —, então a frase de vazio aparecia ao
// lado de "Total R$ 469,00", com os três itens listados logo acima. Visto em 15/12/2026, na tela
// de quem ia aprovar.
describe("TotalsBar · o vazio só é vazio quando não há nada mesmo", () => {
    /** Exatamente o que a página pública passa: decomposição zerada, total do que foi marcado. */
    const comoNaPaginaPublica: TotalsBarTotals = {
        maoDeObra: 0,
        pecas: 0,
        taxas: 0,
        terceiros: 0,
        descontos: 0,
        total: 469,
    };

    it("com total, não diz que não há item", () => {
        const html = renderToStaticMarkup(<TotalsBar totals={comoNaPaginaPublica} />);

        expect(html).not.toContain("Nenhum item no orçamento ainda.");
    });

    it("sem total nenhum, continua dizendo — aí é verdade", () => {
        const html = renderToStaticMarkup(<TotalsBar totals={{ ...comoNaPaginaPublica, total: 0 }} />);

        expect(html).toContain("Nenhum item no orçamento ainda.");
    });

    it("com decomposição, a frase nunca aparece", () => {
        const html = renderToStaticMarkup(<TotalsBar totals={totais} />);

        expect(html).not.toContain("Nenhum item no orçamento ainda.");
    });
});
