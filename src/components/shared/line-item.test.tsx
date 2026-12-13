// ALVO DE TOQUE das ações da linha do orçamento — inclusive a DESTRUTIVA.
//
// Medido em 390 px: "Remover item" saía com 28×28 px. `ButtonUtility size="xs"` é ícone `size-4`
// (16 px) com `p-1.5` (6+6) — 28 exatos, contra os 44 px mínimos do projeto
// (`docs/CONTEXTO.md:146`). No celular esta linha é a única forma de tirar um item do orçamento, e
// ela fica a 1 px (`gap-1`) do alvo de "Vincular foto", do mesmo tamanho: um toque errado apaga
// item que o cliente vai pagar.
//
// TESTE DE RENDER em Node, sem DOM (`renderToStaticMarkup`): a asserção RECORTA cada alvo pelo
// `aria-label` (que o `ButtonUtility` monta a partir do `tooltip`). Olhar o HTML inteiro não
// serviria — a linha tem `MoneyInput` e `QuantityStepper`, cheios de `min-h-11`.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ItemDoOrcamento } from "@/lib/api/orcamento";
import { LineItem } from "./line-item";

function item(sobrepor: Partial<ItemDoOrcamento> = {}): ItemDoOrcamento {
    return {
        id: "i-1",
        round: 1,
        tipo: "Part",
        tipoRotulo: "Peça",
        origem: "Manual",
        origemRotulo: "Manual",
        descricao: "Pastilha de freio dianteira",
        explicacao: null,
        quantidade: 2,
        precoUnitario: 120,
        desconto: 0,
        total: 240,
        minutos: null,
        urgencia: "Safety",
        urgenciaRotulo: "Segurança",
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
        pecaId: "p-1",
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

/** A tag do alvo com este `aria-label`, com as classes DELE. */
function classesDoAlvo(html: string, rotulo: string): string[] {
    const achado = [...html.matchAll(/<(?:button|a)\b[^>]*>/g)].map((m) => m[0]).find((tag) => tag.includes(`aria-label="${rotulo}"`));
    expect(achado, `nenhum alvo com aria-label="${rotulo}" no HTML`).toBeDefined();
    return (achado!.match(/class="([^"]*)"/)?.[1] ?? "").split(/\s+/).filter(Boolean);
}

const tem44 = (classes: string[]) => classes.includes("min-h-11") && classes.includes("min-w-11");

describe.each(["card", "row"] as const)("LineItem (%s) · remover e vincular foto têm 44 px", (variant) => {
    const html = () => renderToStaticMarkup(<LineItem item={item()} variant={variant} onRemove={() => {}} onPhotos={() => {}} />);

    it("a ação destrutiva é alcançável com o dedo", () => {
        expect(tem44(classesDoAlvo(html(), "Remover item"))).toBe(true);
    });

    it("e o vizinho tem o MESMO tamanho — alvos desiguais lado a lado ensinam a mira errada", () => {
        expect(tem44(classesDoAlvo(html(), "Vincular foto"))).toBe(true);
    });
});

// ALTURA DOS CONTROLES DO CARD (CONTEXTO §5.4, "uma altura só").
//
// Medido em 390 px na aba de orçamento: `QuantityStepper size="sm"` e `MoneyInput size="sm"` rendem
// 40 px, e a linha de urgência logo abaixo já era `min-h-11` — 40 e 44 empilhados no mesmo card,
// os dois primeiros abaixo do mínimo de 44 (`docs/CONTEXTO.md:146`).
//
// A asserção RECORTA a grade dos dois controles. `linha-de-filtros` no HTML inteiro não diria nada
// sobre QUAL linha a tem.
describe("LineItem (card) · a grade de quantidade e preço tem altura única", () => {
    it("a grade leva a regra da linha de filtros", () => {
        const html = renderToStaticMarkup(<LineItem item={item()} variant="card" onChange={() => {}} />);
        const grades = [...html.matchAll(/class="([^"]*)"/g)]
            .map((m) => m[1])
            .filter((c) => {
                const t = c.split(/\s+/);
                return t.includes("grid") && t.includes("grid-cols-2");
            });

        expect(grades).toHaveLength(1);
        expect(grades[0].split(/\s+/)).toContain("linha-de-filtros");
    });
});
