// TESTE DE RENDER + A INVERSÃO da tela da Vitrine (/portfolio).
//
// Dois alvos, e o segundo é o que importa de verdade:
//
//  1. a tela MONTA. Na onda passada uma tela subiu em branco e nenhum teste pegou, porque os testes
//     olhavam rótulo e cliente de API — nada renderizava a página. Um componente que lança ao montar
//     (um `Toggle` sem `slot`, um `.map` em campo `null`) derruba a tela inteira sem erro de
//     compilação. `renderToStaticMarkup` de `react-dom/server` pega exatamente essa classe de falha;
//     não há jsdom nesta base, e não é preciso para isto.
//
//  2. o MAPEAMENTO visível→oculto. A tela fala "visível", a API guarda "oculto". Inverter o sentido
//     por engano PUBLICA o que a oficina mandou esconder — e a tela não denuncia, porque ela mostra
//     o que o servidor devolveu. Por isso a conversão é função pura (`formulario.tsx`) e tem teste
//     direto, nos dois sentidos.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { categoriasOcultas, doServidor, estaSujo, paraSalvar, servicosOcultos, servicosVisiveis } from "@/components/features/portfolio/formulario";
import { MAXIMO_DE_DESTAQUES, type PortfolioEditavel, type PortfolioNaLista } from "@/lib/api/portfolio";
import PortfolioPage from "@/pages/portfolio/index";

const TENANT_ID = "11111111-1111-1111-1111-111111111111";

// `useAuth` exige o AuthProvider (que mexe em localStorage) e `notify` importa o sonner, que quer
// `document`. Os dois são da fundação e não são o que este arquivo verifica.
vi.mock("@/lib/auth", () => ({
    useAuth: () => ({
        tenant: { id: TENANT_ID, nome: "Maré Auto", timezone: "America/Sao_Paulo", logoUrl: null, telefone: null },
        user: { id: "u1", nome: "Dona Maré", papel: "Owner", avatarUrl: null, cor: "#0e7490" },
        role: "Owner",
        isAuthenticated: true,
        isLoading: false,
        can: () => true,
        canAny: () => true,
        hasRole: () => true,
        permissoes: [],
        permissionFlags: {},
        setPermissionFlags: () => {},
    }),
}));

vi.mock("@/lib/notify", () => ({
    notify: { success: () => {}, warning: () => {}, error: () => {} },
}));

const VITRINE: PortfolioEditavel = {
    id: "p-1",
    filialId: null,
    filialNome: null,
    slug: "mare-auto",
    publicado: true,
    headline: "Mecânica geral e revisão com garantia escrita",
    sobre: "Oficina de bairro desde 2004, no Meireles.",
    capaUrl: null,
    mostraPrecos: false,
    destaques: ["Garantia de 90 dias", "Orçamento no mesmo dia"],
    horarios: "Seg a sex, 8h às 18h",
    whatsapp: "5585999990000",
    categorias: [
        { nome: "Freios", servicos: 2, visivel: true },
        { nome: "Motor", servicos: 1, visivel: false },
    ],
    servicos: [
        { id: "s-1", nome: "Troca de pastilhas", categoria: "Freios", preco: 420, visivel: true },
        { id: "s-2", nome: "Troca de disco", categoria: "Freios", preco: 780, visivel: false },
        { id: "s-3", nome: "Retífica de cabeçote", categoria: "Motor", preco: 1900, visivel: true },
    ],
    urlPublica: "https://app.mareauto.com.br/port/mare-auto",
    visualizacoes: 37,
    ultimaVisualizacaoEm: "2026-12-10T12:00:00Z",
};

const NA_LISTA: PortfolioNaLista = {
    id: VITRINE.id,
    filialId: null,
    filialNome: null,
    slug: VITRINE.slug,
    publicado: true,
    servicos: 3,
    visualizacoes: 37,
    urlPublica: VITRINE.urlPublica,
};

/**
 * Cache já preenchido: com os dados na mão, o `useQuery` devolve o estado final no primeiro render e
 * o teste lê o conteúdo de verdade, em vez do esqueleto. Sem rede e sem relógio.
 */
function renderizar(opcoes?: { vitrines?: PortfolioNaLista[]; detalhe?: PortfolioEditavel; vazio?: boolean }) {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });

    if (!opcoes?.vazio) {
        const vitrines = opcoes?.vitrines ?? [NA_LISTA];
        const detalhe = opcoes?.detalhe ?? VITRINE;
        qc.setQueryData(["portfolio", TENANT_ID, "lista"], vitrines);
        qc.setQueryData(["portfolio", TENANT_ID, "item", vitrines[0].id], detalhe);
    }

    return renderToStaticMarkup(
        <QueryClientProvider client={qc}>
            <MemoryRouter initialEntries={["/portfolio"]}>
                <PortfolioPage />
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

describe("/portfolio · render", () => {
    it("monta e mostra o link, a apresentação e o catálogo", () => {
        const html = renderizar();

        expect(html).toContain("Vitrine");
        // O link é o que a pessoa vem buscar: tem de estar no HTML, com os dois botões.
        expect(html).toContain(VITRINE.urlPublica);
        expect(html).toContain("Copiar link");
        expect(html).toContain("Abrir");
        // Apresentação e destaques.
        expect(html).toContain("Mecânica geral e revisão com garantia escrita");
        expect(html).toContain("Garantia de 90 dias");
        // O catálogo vem da API, com categoria e serviço.
        expect(html).toContain("Freios");
        expect(html).toContain("Troca de pastilhas");
        // E a tela diz de onde vem a lista — ninguém cadastra serviço aqui.
        expect(html).toContain("não se cadastra serviço aqui");
        // Página em branco é o sintoma que este teste existe para pegar.
        expect(html.length).toBeGreaterThan(2000);
    });

    it("sem dados ainda, mostra o esqueleto em vez de estourar", () => {
        const html = renderizar({ vazio: true });

        expect(html).toContain("Carregando");
        expect(html).not.toContain(VITRINE.urlPublica);
    });

    it("com UMA vitrine não aparece seletor de filial", () => {
        const html = renderizar();

        expect(html).not.toContain("Vitrine de qual unidade?");
        expect(html).not.toContain("Editando a vitrine de");
    });

    it("com duas vitrines o seletor aparece e diz qual está sendo editada", () => {
        const segunda: PortfolioNaLista = {
            ...NA_LISTA,
            id: "p-2",
            filialId: "f-2",
            filialNome: "Unidade Centro",
            slug: "mare-auto-centro",
            publicado: false,
            urlPublica: "https://app.mareauto.com.br/port/mare-auto-centro",
        };
        const primeira: PortfolioNaLista = { ...NA_LISTA, filialId: "f-1", filialNome: "Matriz Meireles" };
        const html = renderizar({
            vitrines: [primeira, segunda],
            detalhe: { ...VITRINE, filialId: "f-1", filialNome: "Matriz Meireles" },
        });

        expect(html).toContain("Vitrine de qual unidade?");
        expect(html).toContain("Matriz Meireles");
        expect(html).toContain("Unidade Centro");
        expect(html).toContain("Editando a vitrine de");
        // O chip diz o estado de cada uma — a de fora do ar não se confunde com a publicada.
        expect(html).toContain("fora do ar");
    });

    it("fora do ar, a tela DIZ que o link não abre para ninguém", () => {
        const html = renderizar({ detalhe: { ...VITRINE, publicado: false } });

        expect(html).toContain("Fora do ar");
        expect(html).toContain("não abre para ninguém");
    });

    it("no ar, o aviso de fora do ar não aparece", () => {
        const html = renderizar();

        expect(html).toContain("No ar");
        expect(html).not.toContain("não abre para ninguém");
    });

    it("avisa que mudar o endereço quebra os links já enviados — ANTES de a pessoa digitar", () => {
        const html = renderizar();

        expect(html).toContain("QUEBRA todo link já enviado");
    });

    it("explica por que os preços vêm desligados", () => {
        const html = renderizar();

        expect(html).toContain("Mostrar os preços");
        expect(html).toContain("vira promessa");
    });

    it("mostra o contador de visualizações quando há", () => {
        expect(renderizar()).toContain("37 visualizações");
        // Vitrine nova não ganha um "0 visualizações" que não informa nada.
        expect(renderizar({ detalhe: { ...VITRINE, visualizacoes: 0, ultimaVisualizacaoEm: null } })).not.toContain("visualizações");
    });

    it("catálogo vazio não quebra a tela", () => {
        const html = renderizar({ detalhe: { ...VITRINE, categorias: [], servicos: [] } });

        expect(html).toContain("catálogo da oficina está vazio");
    });
});

// ── O QUE MAIS IMPORTA: visível (tela) → oculto (API) ──────────────────────────
describe("mapeamento visível→oculto", () => {
    it("o formulário nasce com a visibilidade que o servidor mandou", () => {
        const form = doServidor(VITRINE);

        expect(form.categoriasVisiveis).toEqual({ Freios: true, Motor: false });
        expect(form.servicosVisiveis).toEqual({ "s-1": true, "s-2": false, "s-3": true });
        expect(form.destaques).toEqual(VITRINE.destaques);
        expect(form.whatsapp).toBe("5585999990000");
    });

    it("o que está DESLIGADO na tela é o que vai como oculto para a API", () => {
        const corpo = paraSalvar(doServidor(VITRINE), VITRINE);

        // Motor está escondida; Freios, não.
        expect(corpo.categoriasOcultas).toEqual(["Motor"]);
        // s-2 está escondido; s-1 e s-3, não.
        expect(corpo.servicosOcultos).toEqual(["s-2"]);
    });

    it("ligar tudo na tela esvazia as listas de oculto (não o contrário)", () => {
        const form = doServidor(VITRINE);
        const tudoVisivel = {
            ...form,
            categoriasVisiveis: { Freios: true, Motor: true },
            servicosVisiveis: { "s-1": true, "s-2": true, "s-3": true },
        };

        const corpo = paraSalvar(tudoVisivel, VITRINE);

        expect(corpo.categoriasOcultas).toEqual([]);
        expect(corpo.servicosOcultos).toEqual([]);
    });

    it("desligar tudo na tela manda TODOS como ocultos", () => {
        const form = doServidor(VITRINE);
        const nadaVisivel = {
            ...form,
            categoriasVisiveis: { Freios: false, Motor: false },
            servicosVisiveis: { "s-1": false, "s-2": false, "s-3": false },
        };

        const corpo = paraSalvar(nadaVisivel, VITRINE);

        expect(corpo.categoriasOcultas).toEqual(["Freios", "Motor"]);
        expect(corpo.servicosOcultos).toEqual(["s-1", "s-2", "s-3"]);
    });

    it("categoria ou serviço que o formulário ainda não viu nasce APARECENDO, não escondido", () => {
        // Catálogo que cresceu depois de a tela carregar: a chave não existe no mapa.
        expect(categoriasOcultas(VITRINE.categorias, {})).toEqual([]);
        expect(servicosOcultos(VITRINE.servicos, {})).toEqual([]);
    });

    it("a volta fecha: salvar o estado atual não muda nada do que o servidor já tinha", () => {
        const corpo = paraSalvar(doServidor(VITRINE), VITRINE);

        expect(corpo.categoriasOcultas).toEqual(VITRINE.categorias.filter((c) => !c.visivel).map((c) => c.nome));
        expect(corpo.servicosOcultos).toEqual(VITRINE.servicos.filter((s) => !s.visivel).map((s) => s.id));
        // E nada de slug: ele só vai quando muda de verdade.
        expect(corpo.slug).toBeUndefined();
    });

    it("a contagem de 'aparecendo' respeita a categoria escondida", () => {
        // s-3 está visível, mas a categoria Motor está escondida: ele não aparece na vitrine.
        expect(servicosVisiveis(VITRINE, doServidor(VITRINE))).toBe(1);
    });

    it("texto em branco vira null, e não string vazia", () => {
        const form = { ...doServidor(VITRINE), headline: "   ", sobre: "", horarios: "\n" };
        const corpo = paraSalvar(form, VITRINE);

        expect(corpo.headline).toBeNull();
        expect(corpo.sobre).toBeNull();
        expect(corpo.horarios).toBeNull();
    });

    it("slug novo entra no corpo; o mesmo slug não", () => {
        expect(paraSalvar({ ...doServidor(VITRINE), slug: "mare-auto-matriz" }, VITRINE).slug).toBe("mare-auto-matriz");
        expect(paraSalvar({ ...doServidor(VITRINE), slug: VITRINE.slug }, VITRINE).slug).toBeUndefined();
    });

    it("o formulário só fica sujo quando algo muda", () => {
        const form = doServidor(VITRINE);

        expect(estaSujo(form, VITRINE)).toBe(false);
        expect(estaSujo({ ...form, mostraPrecos: true }, VITRINE)).toBe(true);
        expect(estaSujo({ ...form, servicosVisiveis: { ...form.servicosVisiveis, "s-1": false } }, VITRINE)).toBe(true);
    });

    it("o limite de destaques é o da API, não um número repetido na tela", () => {
        const muitos = Array.from({ length: MAXIMO_DE_DESTAQUES + 3 }, (_, i) => `Destaque ${i + 1}`);
        const form = doServidor({ ...VITRINE, destaques: muitos });

        expect(form.destaques).toHaveLength(MAXIMO_DE_DESTAQUES);
    });
});
