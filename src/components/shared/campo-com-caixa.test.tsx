// ALVO DE TOQUE dos campos de caixa com ALTURA FIXA.
//
// Seis componentes do projeto montam o campo na mão: uma caixa com `items-center` e um `<input>`
// solto dentro. A caixa visível tem 40 ou 44 px, mas o `<input>` mede 24 — a altura da linha de
// texto. Os ~8 px de cima e de baixo eram ÁREA MORTA: medido em 390 px e conferido com toque,
// clicar 3 px dentro da borda da caixa não dava foco ao campo em 7 de 7 tentativas. Não era régua
// errada: o alvo nunca foi ampliado.
//
// O conserto é fazer o campo ocupar a caixa: `h-full` onde a caixa declara altura (`h-10`/`h-11`) e
// `self-stretch` no `QuantityStepper`, cuja altura vem dos filhos.
//
// TESTE DE RENDER em Node, sem DOM (`renderToStaticMarkup`): a asserção RECORTA o `<input>` do HTML.
// `toContain("h-full")` no HTML inteiro passaria com qualquer div de card da tela.
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { ListaShell } from "@/components/features/catalogo/lista-shell";
import { SynonymsInput } from "@/components/features/catalogo/synonyms-input";
import { MoneyInput } from "./money-input";
import { PercentInput } from "./percent-input";
import { QuantityStepper } from "./quantity-stepper";

// `CatalogSearch` lê o tenant da sessão para montar a chave da consulta; o provider real faria uma
// chamada num efeito que o `renderToStaticMarkup` não executa.
vi.mock("@/lib/auth", () => ({
    useAuth: () => ({ tenant: { id: "tenant-1", nome: "Maré Auto" }, user: null, role: "Owner", can: () => true, canAny: () => true }),
}));

const { CatalogSearch } = await import("./catalog-search");

/** As classes do primeiro `<input>` de texto do HTML — o elemento medido, não a página. */
function classesDoCampo(html: string): string[] {
    const achado = [...html.matchAll(/<input[^>]*>/g)].map((m) => m[0]).find((tag) => !/type="(file|checkbox|radio|hidden)"/.test(tag));
    expect(achado, `nenhum <input> no HTML: ${html}`).toBeDefined();
    const classe = achado!.match(/class="([^"]*)"/);
    expect(classe, `o <input> saiu sem class: ${achado}`).not.toBeNull();
    return classe![1].split(/\s+/);
}

function comQuery(node: React.ReactNode) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return renderToStaticMarkup(<QueryClientProvider client={queryClient}>{node}</QueryClientProvider>);
}

const casos: Array<[string, () => string]> = [
    ["MoneyInput md (caixa de 44 px)", () => renderToStaticMarkup(<MoneyInput label="Preço" value={180} onChange={() => {}} />)],
    ["MoneyInput sm (caixa de 40 px)", () => renderToStaticMarkup(<MoneyInput label="Preço" value={180} onChange={() => {}} size="sm" />)],
    ["PercentInput", () => renderToStaticMarkup(<PercentInput label="Desconto" value={10} onChange={() => {}} />)],
    ["CatalogSearch", () => comQuery(<CatalogSearch onPick={() => {}} />)],
    ["SynonymsInput", () => renderToStaticMarkup(<SynonymsInput value={[]} onChange={() => {}} />)],
    ["QuantityStepper md (caixa de 44 px)", () => renderToStaticMarkup(<QuantityStepper value={2} onChange={() => {}} aria-label="Quantidade" />)],
    ["QuantityStepper sm (caixa de 40 px)", () => renderToStaticMarkup(<QuantityStepper value={2} onChange={() => {}} size="sm" aria-label="Quantidade" />)],
    [
        "ListaShell (busca do catálogo)",
        () =>
            renderToStaticMarkup(
                <ListaShell
                    buscaLabel="Buscar serviço"
                    buscaPlaceholder="Nome ou código"
                    busca=""
                    onBusca={() => {}}
                    isLoading={false}
                    isError={false}
                    onTentarDeNovo={() => {}}
                    vazio={false}
                    vazioTitulo="Nada aqui"
                    vazioDescricao="Cadastre o primeiro"
                    semResultado={false}
                    onLimparFiltros={() => {}}
                    page={1}
                    totalPaginas={1}
                    onPage={() => {}}
                >
                    <p>lista</p>
                </ListaShell>,
            ),
    ],
];

// `h-full` quando a caixa tem altura DECLARADA (`h-10`/`h-11`); `self-stretch` quando a altura da
// caixa vem dos filhos (o `QuantityStepper`, cujo `w-max items-center` não declara altura — ali
// `h-full` cairia em `auto`). As duas resolvem a mesma coisa: o campo ocupa a caixa inteira.
const ocupaACaixa = (classes: string[]) => classes.includes("h-full") || classes.includes("self-stretch");

describe("campos de caixa fixa · o `<input>` ocupa a caixa inteira", () => {
    it.each(casos)("%s", (_nome, render) => {
        expect(ocupaACaixa(classesDoCampo(render()))).toBe(true);
    });
});

// Os BOTÕES do stepper, medidos à parte do campo.
//
// Medido em 390 px na aba de orçamento, depois de a altura já estar resolvida pelo
// `linha-de-filtros` da linha: "Diminuir" e "Aumentar" ficaram 40×44 px. `size="sm"` é `size-10`, e
// a classe da linha impõe `min-height` a `button`, não `min-width`. O mínimo de largura fecha isso
// sem mexer no `sm`.
describe("QuantityStepper · os botões de mais e menos têm 44 px de largura", () => {
    it.each(["sm", "md"] as const)('size="%s"', (size) => {
        const html = renderToStaticMarkup(<QuantityStepper value={2} onChange={() => {}} size={size} aria-label="Quantidade" />);
        const botoes = [...html.matchAll(/<button[^>]*>/g)].map((m) => (m[0].match(/class="([^"]*)"/)?.[1] ?? "").split(/\s+/));

        expect(botoes).toHaveLength(2);
        expect(botoes.filter((c) => !c.includes("min-w-11"))).toEqual([]);
    });
});
