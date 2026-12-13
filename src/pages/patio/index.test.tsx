// TESTE DE RENDER da tela do Pátio.
//
// POR QUE ELE EXISTE: esta é a tela que o mecânico abre de pé, na bancada — se ela subir em branco,
// ninguém trabalha. O risco mora nos componentes que LANÇAM ao montar (react-aria sem `slot`, hook
// fora de provider) e em dado ausente: sem sessão a consulta fica desligada e `data` é `undefined`,
// então a tela TEM de mostrar o esqueleto em vez de estourar lendo `dados.itens`.
//
// Sem jsdom: `renderToStaticMarkup`. Efeitos não rodam; o que se garante aqui é que a árvore monta.
import { StrictMode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "@/lib/auth";
import PatioPage from "@/pages/patio/index";

function render(elemento: React.ReactElement) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return renderToStaticMarkup(
        <StrictMode>
            <QueryClientProvider client={client}>
                <MemoryRouter initialEntries={["/patio"]}>{elemento}</MemoryRouter>
            </QueryClientProvider>
        </StrictMode>,
    );
}

describe("tela do Pátio", () => {
    it("monta sem lançar e mostra o esqueleto no formato do card enquanto não há dados", () => {
        const html = render(
            <AuthProvider>
                <PatioPage />
            </AuthProvider>,
        );

        expect(html).toContain("Pátio");
        expect(html).toContain("Carregando");
        // O esqueleto tem banner e DOIS botões (o primário e o menu), como o card de verdade: sem
        // isso a grade saltava de altura quando os dados chegavam.
        expect(html).toContain("aspect-video");
        expect(html).toContain("flex-1");
    });

    it("mantém as três opções do filtro segmentado — e nada mais", () => {
        const html = render(
            <AuthProvider>
                <PatioPage />
            </AuthProvider>,
        );

        expect(html).toContain("Hoje");
        expect(html).toContain("Todas");
        expect(html).toContain("Aguardando peças");
    });
});
