// O CHROME DO APP EM 390 px: três alvos que nascem abaixo de 44 px.
//
// Medido na pilha Docker local, em 390×844:
//   · o link da marca no header do celular: 182×32 px — a altura do SVG, não a do header (`h-14`);
//   · os botões da paginação: 52×36 px (`Button size="sm"` só com ícone, porque o rótulo
//     "Anterior"/"Próxima" é `max-md:hidden`);
//   · os campos de busca do slot do `FilterBar`: 358×40 px (`Input size="md"` é `py-2` + 24 px de
//     linha de texto).
// O mínimo do projeto é 44 px (`docs/CONTEXTO.md:146`).
//
// TESTE DE RENDER em Node, sem DOM (`renderToStaticMarkup`): cada asserção RECORTA o elemento (pelo
// `aria-label`, ou varrendo todos os `<button>`/`<a>` do bloco). Olhar o HTML inteiro não serviria:
// o header tem três `size-11` e o `FilterBar` tem chips com `min-h-11` — qualquer `toContain`
// passaria com o alvo quebrado do lado.
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { PaginationCardAdvanced, PaginationCardDefault } from "@/components/application/pagination/pagination";
import { FilterBar } from "@/components/shared/filter-bar";
import { Input } from "@/components/base/input/input";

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

const { MobileHeader } = await import("@/components/features/navigation/mobile-header");

/** Toda tag clicável do HTML, com as classes DELA. */
function alvos(html: string): Array<{ tag: string; classes: string[] }> {
    return [...html.matchAll(/<(button|a)\b[^>]*>/g)].map((m) => ({
        tag: m[0],
        classes: (m[0].match(/class="([^"]*)"/)?.[1] ?? "").split(/\s+/).filter(Boolean),
    }));
}

/** 44 px vindo de altura própria, de mínimo, ou de ocupar a altura (definida) do pai. */
const tem44 = (classes: string[]) =>
    classes.some((c) => /^min-h-(11|1[2-9]|[2-9]\d)$/.test(c) || /^h-(1[1-9]|[2-9]\d)$/.test(c) || /^size-(1[1-9]|[2-9]\d)$/.test(c) || c === "h-full");

function comQuery(node: React.ReactNode) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return renderToStaticMarkup(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter>{node}</MemoryRouter>
        </QueryClientProvider>,
    );
}

describe("header do celular · o link da marca estica na altura do header", () => {
    it("todo alvo da barra tem 44 px, inclusive o da marca", () => {
        const html = comQuery(<MobileHeader onOpenMenu={() => {}} onOpenSearch={() => {}} canCreate />);
        const encontrados = alvos(html);

        // Menu, marca, sino, busca e "+": nenhum pode ficar abaixo do mínimo.
        expect(encontrados.length).toBeGreaterThanOrEqual(4);
        expect(encontrados.filter((a) => !tem44(a.classes)).map((a) => a.tag)).toEqual([]);
    });
});

describe("paginação · os botões em 390 px", () => {
    /** Os NÚMEROS de página são `md:flex`: não existem em 390 px e estão fora da régua. */
    const numeroDePagina = (a: { classes: string[] }) => a.classes.includes("size-9");

    it.each([
        ["PaginationCardDefault", <PaginationCardDefault key="d" page={2} total={9} onPageChange={() => {}} />],
        ["PaginationCardAdvanced", <PaginationCardAdvanced key="a" page={2} total={9} onPageChange={() => {}} />],
    ])("%s", (_nome, node) => {
        const encontrados = alvos(renderToStaticMarkup(node)).filter((a) => !numeroDePagina(a));

        expect(encontrados.length).toBeGreaterThan(0);
        expect(encontrados.filter((a) => !tem44(a.classes)).map((a) => a.tag)).toEqual([]);
    });
});

describe("FilterBar · o slot de controles também vale 44 px, não só os chips", () => {
    it("o slot leva a regra da linha de filtros", () => {
        const html = renderToStaticMarkup(
            <FilterBar aria-label="Filtrar clientes" options={[{ id: "todos", label: "Todos" }]} value="todos" onChange={() => {}}>
                <Input aria-label="Buscar cliente" size="md" placeholder="Nome, telefone" value="" onChange={() => {}} className="w-full sm:w-80" />
            </FilterBar>,
        );

        // Recorta a div que embrulha o slot: a única com `flex-wrap` nesta árvore.
        const slot = [...html.matchAll(/class="([^"]*)"/g)].map((m) => m[1]).filter((c) => c.split(/\s+/).includes("flex-wrap"));

        expect(slot).toHaveLength(1);
        expect(slot[0].split(/\s+/)).toContain("linha-de-filtros");
    });
});
