// TESTE DE RENDER da vitrine pública `/port/:id`.
//
// POR QUE ELE EXISTE: esta é a única página do sistema que uma pessoa DE FORA abre, pelo link que o
// dono mandou no WhatsApp. Se ela subir em branco, ninguém do time descobre — o cliente só não
// responde. Um teste de render é o que denuncia componente que lança ao montar antes de o link ser
// enviado para alguém.
//
// Como se renderiza sem jsdom: `renderToStaticMarkup` do `react-dom/server` (o mesmo padrão de
// `pages/radar/index.test.tsx`). Não há navegador aqui, então os efeitos não rodam — o que este
// arquivo garante é que a ÁRVORE MONTA e que o conteúdo que importa aparece no HTML.
//
// A resposta da API é SEMEADA no cache do QueryClient (`setQueryData`), que é o que deixa o
// `useQuery` responder na primeira passada: sem isso o render pararia no esqueleto e não testaria
// nada da vitrine.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import type { PortfolioPublico } from "@/lib/api/portfolio";
import { portfolioKeys } from "@/lib/api/portfolio";
import PortfolioPublicoPage, { mensagemDeWhatsApp, tituloDaAba } from "@/pages/public/portfolio";

const SLUG = "mare-auto-centro";

const COMPLETO: PortfolioPublico = {
    oficina: "Maré Auto Centro",
    filial: "Unidade Icaraí",
    logoUrl: "/brand/logo.svg",
    capaUrl: "https://exemplo.test/capa.jpg",
    headline: "Revisão honesta, com peça de nota e garantia por escrito",
    sobre: "Somos uma oficina de bairro desde 2009.\nAtendemos carro de passeio e utilitário leve.",
    destaques: ["Peças com nota", "Garantia de 90 dias", "Orçamento antes de mexer"],
    horarios: "Seg a Sex 8h–18h\nSáb 8h–12h",
    telefone: "5521999887766",
    whatsapp: "5521999887766",
    endereco: { linha: "Rua das Marés, 120", cidade: "Niterói", estado: "RJ", cep: "24020-000" },
    mostraPrecos: true,
    categorias: [
        {
            nome: "Manutenção preventiva",
            servicos: [
                {
                    id: "s-1",
                    nome: "Troca de óleo e filtro",
                    descricao: "Óleo sintético 5W30 e filtro original.",
                    preco: 320,
                    tempoMinutos: 45,
                    garantiaDias: 90,
                    garantiaKm: 10000,
                },
                {
                    id: "s-2",
                    // O caso que o enunciado protege: serviço sem valor fechado.
                    nome: "Revisão completa de 30 itens",
                    descricao: null,
                    preco: null,
                    tempoMinutos: 120,
                    garantiaDias: null,
                    garantiaKm: null,
                },
            ],
        },
        {
            nome: "Freios",
            servicos: [
                {
                    id: "s-3",
                    nome: "Troca de pastilhas dianteiras",
                    descricao: null,
                    preco: 189.9,
                    tempoMinutos: null,
                    garantiaDias: 180,
                    garantiaKm: null,
                },
            ],
        },
        // Categoria VISÍVEL no retorno da API mas com todos os serviços escondidos: não pode render
        // um título solto na vitrine.
        { nome: "Ar-condicionado", servicos: [] },
    ],
    totalDeServicos: 3,
};

function render(dados: PortfolioPublico) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    client.setQueryData(portfolioKeys.publico(SLUG), dados);

    return renderToStaticMarkup(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[`/port/${SLUG}`]}>
                <Routes>
                    <Route path="/port/:id" element={<PortfolioPublicoPage />} />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

describe("/port/:id · vitrine pública", () => {
    it("monta com dados completos: capa, filial, headline, destaques e os serviços por categoria", () => {
        const html = render(COMPLETO);

        // Página em branco é o sintoma que este teste existe para pegar.
        expect(html.length).toBeGreaterThan(2000);

        expect(html).toContain("Maré Auto Centro");
        expect(html).toContain("Unidade Icaraí");
        expect(html).toContain("Revisão honesta, com peça de nota e garantia por escrito");
        expect(html).toContain("Somos uma oficina de bairro desde 2009.");
        expect(html).toContain("Peças com nota");

        // O coração da página: categoria e serviço.
        expect(html).toContain("Manutenção preventiva");
        expect(html).toContain("Freios");
        expect(html).toContain("Troca de óleo e filtro");
        expect(html).toContain("Troca de pastilhas dianteiras");

        // Garantia e tempo, discretos mas presentes.
        expect(html).toContain("Garantia de 90 dias ou 10.000 km");
        expect(html).toContain("45 min");
        expect(html).toContain("2h");

        // Endereço, horários e telefone.
        expect(html).toContain("Rua das Marés, 120");
        expect(html).toContain("Niterói, RJ");
        expect(html).toContain("Seg a Sex 8h–18h");
        expect(html).toContain("(21) 99988-7766");
        expect(html).toContain('href="tel:+5521999887766"');

        // A capa veio da foto da oficina, não do fundo da marca.
        expect(html).toContain("https://exemplo.test/capa.jpg");
        expect(html).not.toContain("bg-brand-section");
    });

    it("mostra o preço e, no serviço sem valor, diz que o orçamento é na oficina", () => {
        const html = render(COMPLETO);

        expect(html).toContain("320,00");
        expect(html).toContain("189,90");
        // Nenhum "sob consulta" em cima de um valor que não existe.
        expect(html).toContain("Orçamento na oficina");
        expect(html).not.toContain("sob consulta");
        expect(html).not.toContain("Sob consulta");
    });

    it("botão de WhatsApp fixo com a mensagem pronta", () => {
        const html = render(COMPLETO);

        expect(html).toContain("Pedir orçamento no WhatsApp");
        expect(html).toContain("https://wa.me/5521999887766");
        // A mensagem vai na URL, codificada.
        expect(html).toContain(encodeURIComponent(mensagemDeWhatsApp("Maré Auto Centro")));
    });

    it("sem whatsapp não há botão nenhum — `wa.me` de número vazio é pior que nada", () => {
        const html = render({ ...COMPLETO, whatsapp: null });

        expect(html).not.toContain("wa.me");
        expect(html).not.toContain("Pedir orçamento no WhatsApp");
        // Mas a vitrine continua inteira.
        expect(html).toContain("Troca de óleo e filtro");
        // E sem a barra fixa o rodapé não precisa do vão de 112 px.
        expect(html).not.toContain("pb-28");
    });

    it("`mostraPrecos: false` não imprime preço NENHUM, e explica onde o valor sai", () => {
        const html = render({ ...COMPLETO, mostraPrecos: false });

        expect(html).not.toContain("R$");
        expect(html).not.toContain("320,00");
        expect(html).not.toContain("189,90");
        // Nem a frase de preço por serviço: o recado é um só, acima da lista.
        expect(html).not.toContain("Orçamento na oficina");
        expect(html).toContain("Os valores são fechados na oficina, depois de olhar o veículo.");
        // Os serviços continuam todos lá — o que sai é o número, não o catálogo.
        expect(html).toContain("Troca de óleo e filtro");
        expect(html).toContain("Revisão completa de 30 itens");
    });

    it("categoria sem serviço visível não aparece", () => {
        const html = render(COMPLETO);

        expect(html).not.toContain("Ar-condicionado");
    });

    it("vitrine sem nenhum serviço visível cai no estado vazio, não em branco", () => {
        const html = render({
            ...COMPLETO,
            categorias: [{ nome: "Freios", servicos: [] }],
            totalDeServicos: 0,
        });

        expect(html).toContain("Lista de serviços em atualização");
        expect(html).not.toContain("Freios");
        // A saída útil continua de pé.
        expect(html).toContain("Pedir orçamento no WhatsApp");
    });

    it("sem capa, o fundo é o GRADIENTE da marca; sem filial, nada de linha vazia", () => {
        // Era `bg-brand-section` (cor chapada) até 14/12/2026. Virou gradiente a pedido do dono:
        // bloco chapado numa página que abre em tela cheia de celular parece "não carregou".
        const html = render({ ...COMPLETO, capaUrl: null, filial: null, logoUrl: null });

        expect(html).toContain("from-brand-700");
        expect(html).toContain("Maré Auto Centro");
        expect(html).not.toContain("Unidade Icaraí");
    });

    it("sem logo, a capa mostra as INICIAIS da oficina — não a marca do sistema", () => {
        // A vitrine é DA OFICINA. O símbolo do Maré Auto no topo faria uma oficina qualquer
        // parecer se chamar Maré Auto; ele tem lugar próprio, no rodapé.
        const html = render({ ...COMPLETO, capaUrl: null, logoUrl: null, oficina: "Auto Center do Zé" });

        expect(html).toContain(">AC<");
    });

    it("sem filial, a capa diz quantos serviços a oficina publicou", () => {
        // O número já vinha na resposta (`totalDeServicos`) e não aparecia em lugar nenhum. É a
        // resposta à pergunta que trouxe a pessoa, antes de ela rolar a lista.
        const html = render({ ...COMPLETO, capaUrl: null, filial: null });

        expect(html).toContain("serviços na lista");
    });

    it("o rodapé assina a vitrine com a marca do sistema", () => {
        const html = render(COMPLETO);

        expect(html).toContain("Vitrine feita com Maré Auto");
        expect(html).toContain("/brand/logo.svg");
    });

    it("sem endereço, horários e telefone o bloco da oficina não aparece", () => {
        const html = render({ ...COMPLETO, endereco: null, horarios: null, telefone: null });

        expect(html).not.toContain("A oficina</h2>");
        expect(html).not.toContain("tel:");
        expect(html).toContain("Troca de óleo e filtro");
    });

    it("enquanto a resposta não chega, o esqueleto compartilhado — não um 'Carregando...' solto", () => {
        // Sem semear o cache: a consulta fica pendente e a página mostra o `SkeletonCard`, que
        // anuncia "Carregando" no `aria-label`. É o caminho SEM dado, onde `dados` é nulo e um
        // `dados.oficina` desatento derrubaria a página.
        const html = renderComCache(new QueryClient({ defaultOptions: { queries: { retry: false } } }));

        expect(html).toContain('aria-label="Carregando"');
        expect(html).not.toContain("Carregando...");
    });

    it("link que não resolve mostra o estado de erro compartilhado, com saída e sem branco", async () => {
        // `retryOnMount: false` é SÓ do teste: sem ele o TanStack Query, ao montar uma consulta em
        // erro e sem dado, devolve um resultado otimista "pendente" (ele vai tentar de novo) e o
        // render pararia no esqueleto. Desligar a retentativa é o que deixa o estado de erro
        // chegar à árvore num render de servidor; em produção a retentativa continua ligada.
        const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false, gcTime: Infinity } } });
        // O erro entra no cache por um `prefetchQuery` que falha (ele engole a exceção e deixa a
        // consulta em `error`). É o caminho que o cliente vê quando o dono despublica a vitrine
        // depois de ter mandado o link.
        await client.prefetchQuery({
            queryKey: portfolioKeys.publico(SLUG),
            queryFn: () => Promise.reject(new Error("não encontrado")),
            retry: false,
        });

        const html = renderComCache(client);

        expect(html).toContain("Esta vitrine não está disponível");
        expect(html).toContain("Peça um novo para ela.");
        expect(html).toContain("Tentar de novo");
    });
});

function renderComCache(client: QueryClient) {
    return renderToStaticMarkup(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[`/port/${SLUG}`]}>
                <Routes>
                    <Route path="/port/:id" element={<PortfolioPublicoPage />} />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

describe("título da aba", () => {
    it("usa o nome da oficina, com a filial quando ela existe", () => {
        expect(tituloDaAba(COMPLETO)).toBe("Maré Auto Centro · Unidade Icaraí");
        expect(tituloDaAba({ ...COMPLETO, filial: null })).toBe("Maré Auto Centro");
    });
});

describe("mensagem pronta do WhatsApp", () => {
    it("diz de onde a pessoa veio e o que ela quer", () => {
        expect(mensagemDeWhatsApp("Maré Auto Centro")).toBe("Olá! Vi o portfólio da Maré Auto Centro e queria um orçamento.");
    });
});
