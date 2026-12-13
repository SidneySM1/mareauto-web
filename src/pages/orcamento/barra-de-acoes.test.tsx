// A BARRA DE AÇÕES DO ORÇAMENTO EM 390 px: quebra, e quebrar sem folga é o defeito.
//
// Medido na pilha Docker local: "Serviço de terceiro" saía com 36 px de altura e "Sugerir itens"
// com 40 (ele é `size="md"`, os vizinhos `size="sm"` — o padrão §5.4 de alturas divergentes), e o
// alvo vizinho mais próximo ficava a 35,9 e 39 px de centro a centro. Quatro botões não cabem numa
// linha de 358 px: a barra virou três linhas e, com `gap-2` (8 px), as linhas ficaram ENCOSTADAS.
// Não era só tamanho — era folga.
//
// TESTE DE RENDER em Node, sem DOM (`renderToStaticMarkup`): a asserção RECORTA a `<div>` da barra e
// olha as classes DELA. Olhar o HTML inteiro não serviria: `linha-de-filtros` e `gap-y-3` aparecem
// em outras telas e em outros blocos desta mesma.
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { OrcamentoResposta, TotaisDoOrcamento } from "@/lib/api/orcamento";
import { orcamentoKeys } from "@/lib/api/orcamento";

vi.mock("@/lib/auth", () => ({
    useAuth: () => ({
        tenant: { id: "tenant-1", nome: "Maré Auto", timezone: "America/Sao_Paulo", logoUrl: null, telefone: null },
        user: { id: "u-1", nome: "Sidney Mota", papel: "Owner", avatarUrl: null, cor: null },
        role: "Owner",
        can: () => true,
        canAny: () => true,
        hasRole: () => true,
        settings: { modulos: { estoque: true, financeiro: true, comissao: false, pesquisa: true, radar: true, filiais: false } },
    }),
}));

const { EditorDeOrcamento, DescontoDoOrcamento } = await import("./orcamento");

const totais: TotaisDoOrcamento = {
    maoDeObra: 0,
    pecas: 0,
    taxas: 0,
    terceiros: 0,
    descontos: 0,
    total: 0,
    aprovado: 0,
    bruto: 0,
    percentualDesconto: 0,
    limiteDescontoPercent: 10,
    descontoAcimaDoLimite: false,
    limiteDescontoDaOficina: 10,
    limiteDescontoDoNivel: null,
    limiteDescontoFonte: "oficina",
};

const resposta: OrcamentoResposta = {
    orcamento: null,
    versoesOrcamento: [],
    itens: [],
    totais,
    statusOs: "Diagnosing",
    statusOsRotulo: "Em diagnóstico",
    podeEditar: true,
    podeEnviar: true,
    temRoundPendente: false,
    validadePadraoDias: 7,
    validadesSugeridas: [3, 7, 15],
    sinalPercentual: 0,
    osRowVersion: 1,
    descontoDoNivel: null,
};

function render(): string {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity } } });
    queryClient.setQueryData(orcamentoKeys.daOs("tenant-1", "os-1"), resposta);

    return renderToStaticMarkup(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={["/os/os-1?aba=orcamento"]}>
                <EditorDeOrcamento osId="os-1" />
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

/** As classes das `<div>` que embrulham botões em linha que quebra. */
function barras(html: string): string[] {
    return [...html.matchAll(/class="([^"]*)"/g)]
        .map((m) => m[1])
        .filter((c) => {
            const t = c.split(/\s+/);
            return t.includes("flex") && t.includes("flex-wrap") && t.some((x) => x.startsWith("gap"));
        });
}

describe("orçamento · a barra de inserir itens em 390 px", () => {
    it("a tela monta e a barra existe", () => {
        const html = render();

        expect(html).toContain("Item avulso");
        expect(html).toContain("Serviço de terceiro");
        expect(html).toContain("Sugerir itens");
        expect(barras(html).length).toBeGreaterThan(0);
    });

    it("toda barra de ações que quebra impõe altura única e folga entre as linhas", () => {
        const encontradas = barras(render());

        // `linha-de-filtros` é a regra do projeto para "uma altura só": 2,75rem em todo controle da
        // linha (`globals.css:332`), que é também o alvo mínimo de toque.
        expect(encontradas.filter((c) => !c.split(/\s+/).includes("linha-de-filtros"))).toEqual([]);
        // Folga VERTICAL: sem ela as linhas quebradas ficam a 8 px uma da outra.
        expect(encontradas.filter((c) => !c.split(/\s+/).some((t) => /^gap-y-([3-9]|\d\d)$/.test(t)))).toEqual([]);
    });
});

// ALTURA DOS CONTROLES DO CARTÃO DE DESCONTO (CONTEXTO §5.4, "uma altura só").
//
// Medido em 390 px: `PercentInput`/`MoneyInput` em `size="sm"` e os botões "Aplicar" e "Remover
// desconto" em `size="md"` dão 40 px os quatro — abaixo do mínimo de 44 (`docs/CONTEXTO.md:146`).
// É o caso exato que a classe `linha-de-filtros` existe para resolver.
describe("orçamento · o cartão de desconto", () => {
    it("a linha dos quatro controles tem altura única", () => {
        const html = renderToStaticMarkup(<DescontoDoOrcamento erro={null} onAplicar={() => {}} doNivel={null} limite={totais} />);

        // Recorta a linha dos controles: a única que vira `sm:flex-row` com `sm:items-end`.
        const linhas = [...html.matchAll(/class="([^"]*)"/g)]
            .map((m) => m[1])
            .filter((c) => c.split(/\s+/).includes("sm:items-end"));

        expect(linhas).toHaveLength(1);
        expect(linhas[0].split(/\s+/)).toContain("linha-de-filtros");
    });
});
