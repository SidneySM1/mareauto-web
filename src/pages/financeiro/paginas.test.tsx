// TESTE DE RENDER das cinco telas do financeiro.
//
// POR QUE ELE EXISTE, e por que cobre o módulo inteiro e não só a tela nova: `pages/financeiro/*`
// não tinha NENHUM teste de render, e as cinco montam `Table`, `MobileList`, `Select` e `Badge` do
// react-aria — a classe de componente que já subiu em branco nesta base, quando um `Checkbox`
// dentro de `Table` sem `slot` lançou em tempo de render e nenhum teste de rótulo pegou.
//
// `renderToStaticMarkup` executa a árvore de verdade e propaga a exceção. Sem DOM, não dá para
// clicar — o que se garante aqui é que a árvore MONTA e que o conteúdo que decide aparece.
//
// O SEGUNDO BLOCO é onde mora o risco: com as consultas vazias a página só desenha esqueleto e a
// tabela nunca monta. Por isso o cache é pré-carregado com as MESMAS chaves que a tela usa.
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { financeiroKeys } from "@/lib/api/financeiro";
import type { APagarFiltro, APagarResposta, ContaAPagar, ContaFixa } from "@/lib/api/financeiro-pagar";

vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/notify", () => ({
    notify: { success: () => {}, warning: () => {}, error: () => {} },
}));

// Sessão de quem de fato abre esta tela. Sem isto o `<Can permission="financeiro.pagar">` esconde
// os botões — comportamento CERTO, mas aí o teste mediria a tela de quem não pode pagar nada.
vi.mock("@/lib/auth", () => ({
    useAuth: () => ({
        tenant: null,
        user: { id: "u1", nome: "Ana Flávia", papel: "Finance", avatarUrl: null, cor: "#0e7490" },
        role: "Finance",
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

function novoClient() {
    return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function Casca({ children, rota, client }: { children: ReactNode; rota: string; client: QueryClient }) {
    return (
        <MemoryRouter initialEntries={[rota]}>
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        </MemoryRouter>
    );
}

const render = (children: ReactNode, rota: string, client: QueryClient = novoClient()) =>
    renderToStaticMarkup(
        <Casca rota={rota} client={client}>
            {children}
        </Casca>,
    );

// Sem sessão, `tenant?.id` é `undefined` e as chaves caem em `null` — o mesmo valor que a tela
// produz, então o `setQueryData` casa.
const TENANT = null;

/** O filtro EXATAMENTE como `/financeiro/a-pagar` o monta sem nenhum parâmetro na URL. */
const FILTRO_PADRAO: APagarFiltro = {
    status: ["Pending", "Overdue"],
    venceAte: null,
    categoriaId: null,
    q: undefined,
    page: 1,
    pageSize: 20,
};

const contaManual: ContaAPagar = {
    id: "c-1",
    numero: 12,
    descricao: "Aluguel da oficina",
    favorecido: "Imobiliária Centro",
    fornecedorId: null,
    categoriaId: "cat-1",
    categoriaRotulo: "Aluguel",
    vencimento: "2026-12-05",
    vencimentoRotulo: "venceu há 3 dias",
    diasDeAtraso: 3,
    valor: 2400,
    pago: 0,
    saldo: 2400,
    status: "Overdue",
    statusRotulo: "Vencida",
    origem: "Manual",
    origemRotulo: "Lançada na mão",
    origemDescricao: null,
    origemLink: null,
    contaFixaId: null,
    recorrenciaRotulo: "todo mês",
    rotulo: "recorrente",
    emissao: null,
    competencia: null,
    linhaDigitavel: null,
    documentoUrl: null,
    observacao: null,
    pagaEm: null,
    podeEditar: true,
    podeCancelar: true,
    rowVersion: 1,
};

const contaAutomatica: ContaAPagar = {
    ...contaManual,
    id: "c-2",
    numero: 13,
    descricao: "Pedido de compra #7",
    favorecido: "Auto Peças Maré",
    categoriaRotulo: "Peças e insumos",
    vencimento: "2027-01-20",
    vencimentoRotulo: "vence em 29 dias",
    diasDeAtraso: -29,
    valor: 1250,
    saldo: 1250,
    status: "Pending",
    statusRotulo: "Em aberto",
    origem: "PurchaseOrder",
    origemRotulo: "Pedido de compra",
    origemDescricao: "Pedido #7",
    origemLink: "/estoque/compras",
    recorrenciaRotulo: null,
    rotulo: "única",
};

const resposta: APagarResposta = {
    items: [contaManual, contaAutomatica],
    total: 2,
    page: 1,
    pageSize: 20,
    totalEmAberto: 3650,
    totalVencido: 2400,
    vencidas: 1,
    totalVenceHoje: 0,
    venceHoje: 0,
    totalProximos7: 0,
};

const regra: ContaFixa = {
    id: "r-1",
    descricao: "Aluguel da oficina",
    favorecido: "Imobiliária Centro",
    fornecedorId: null,
    categoriaId: "cat-1",
    categoriaRotulo: "Aluguel",
    valor: 2400,
    periodicidade: "Monthly",
    periodicidadeRotulo: "Todo mês",
    intervalo: 1,
    diaDoVencimento: 5,
    ultimoDiaDoMes: false,
    regraFimDeSemana: "KeepDay",
    regraFimDeSemanaRotulo: "Mantém a data",
    inicio: "2026-12-05",
    fim: null,
    ocorrencias: null,
    geradas: 2,
    proximoVencimento: "2027-01-05",
    status: "Active",
    statusRotulo: "Ativa",
    resumo: "Todo mês, dia 5.",
    rowVersion: 1,
};

async function telas() {
    const [aPagar, contasFixas, receber, hoje, comissoes] = await Promise.all([
        import("@/pages/financeiro/a-pagar"),
        import("@/pages/financeiro/contas-fixas"),
        import("@/pages/financeiro/receber"),
        import("@/pages/financeiro/index"),
        import("@/pages/financeiro/comissoes"),
    ]);
    return {
        APagar: aPagar.default,
        ContasFixas: contasFixas.default,
        Receber: receber.default,
        Hoje: hoje.default,
        Comissoes: comissoes.default,
    };
}

describe("o esqueleto monta — nenhuma das cinco telas lança", () => {
    it("as cinco sobem sem exceção", async () => {
        const { APagar, ContasFixas, Receber, Hoje, Comissoes } = await telas();

        expect(() => render(<Hoje />, "/financeiro")).not.toThrow();
        expect(() => render(<Receber />, "/financeiro/receber")).not.toThrow();
        expect(() => render(<APagar />, "/financeiro/a-pagar")).not.toThrow();
        expect(() => render(<ContasFixas />, "/financeiro/contas-fixas")).not.toThrow();
        expect(() => render(<Comissoes />, "/financeiro/comissoes")).not.toThrow();
    });

    it("A pagar traz o título, as quatro abas e os três KPIs", async () => {
        const { APagar } = await telas();
        const html = render(<APagar />, "/financeiro/a-pagar");

        expect(html).toContain("A pagar");
        expect(html).toContain("Hoje");
        expect(html).toContain("A receber");
        expect(html).toContain("Comissões");
        expect(html).toContain("Vence hoje");
        expect(html).toContain("Vencidas");
        expect(html).toContain("Próximos 7 dias");
    });

    it("sem filtro e sem dados, o estado vazio convida a lançar", async () => {
        const { APagar } = await telas();
        const client = novoClient();
        client.setQueryData(financeiroKeys.aPagar(TENANT, FILTRO_PADRAO), {
            ...resposta,
            items: [],
            total: 0,
            totalEmAberto: 0,
            totalVencido: 0,
            vencidas: 0,
        });

        const html = render(<APagar />, "/financeiro/a-pagar", client);

        expect(html).toContain("Nenhuma conta a pagar");
        expect(html).toContain("Nova conta");
    });

    it("com filtro e sem resultado, a saída é limpar o filtro e não lançar conta", async () => {
        const { APagar } = await telas();
        const client = novoClient();
        client.setQueryData(
            financeiroKeys.aPagar(TENANT, { ...FILTRO_PADRAO, status: ["Overdue"] }),
            { ...resposta, items: [], total: 0 },
        );

        const html = render(<APagar />, "/financeiro/a-pagar?filtro=vencidas", client);

        expect(html).toContain("Nenhuma conta com estes filtros.");
        expect(html).not.toContain("Nenhuma conta a pagar");
    });
});

describe("com dados, a tabela monta de verdade", () => {
    function comDados() {
        const client = novoClient();
        client.setQueryData(financeiroKeys.aPagar(TENANT, FILTRO_PADRAO), resposta);
        client.setQueryData(financeiroKeys.categoriasDeDespesa(TENANT), []);
        return client;
    }

    it("mostra conta, valor e o texto do vencimento", async () => {
        const { APagar } = await telas();
        const html = render(<APagar />, "/financeiro/a-pagar", comDados());

        expect(html).toContain("Aluguel da oficina");
        expect(html).toContain("Imobiliária Centro");
        expect(html).toContain("venceu há 3 dias");
        expect(html).toContain("Vencida");
    });

    it("a conta automática se explica e leva à origem — SEM esconder quem recebe", async () => {
        // O selo não substitui o favorecido: "quem recebe" é o dado que a pessoa procura ao
        // conferir o que vai pagar, e trocá-lo pela explicação tirava da tela o que importa.
        // Encontrado olhando a tela de verdade, depois de os testes já estarem verdes.
        const { APagar } = await telas();
        const html = render(<APagar />, "/financeiro/a-pagar", comDados());

        expect(html).toContain("Lançada pelo sistema");
        expect(html).toContain("Pedido #7");
        expect(html).toContain("/estoque/compras");
        expect(html).toContain("Auto Peças Maré");
    });

    it("Pagar fica na linha; Cancelar fica no menu fechado", async () => {
        // A destrutiva nunca ocupa a linha: o toque errado em 390 px cancelaria uma dívida real.
        const { APagar } = await telas();
        const html = render(<APagar />, "/financeiro/a-pagar", comDados());

        expect(html).toContain("Pagar");
        expect(html).not.toContain("Cancelar conta");
        expect(html).toContain("Mais ações da conta Aluguel da oficina");
    });

    it("a contagem do rodapé traz a SOMA, que é o que decide o caixa do dia", async () => {
        const { APagar } = await telas();
        const html = render(<APagar />, "/financeiro/a-pagar", comDados());

        expect(html).toContain("2 contas");
        expect(html).toContain("em aberto");
    });

    it("as contas fixas mostram a regra em uma frase e a próxima data", async () => {
        const { ContasFixas } = await telas();
        const client = novoClient();
        client.setQueryData(financeiroKeys.contasFixas(TENANT), [regra]);

        const html = render(<ContasFixas />, "/financeiro/contas-fixas", client);

        expect(html).toContain("Aluguel da oficina");
        expect(html).toContain("Todo mês, dia 5.");
        expect(html).toContain("Ativa");
    });

    it("nenhum rótulo sai como undefined em nenhum dos recortes", async () => {
        // O defeito que `Record` incompleto produz: a palavra "undefined" na tela. Os deep links do
        // sino e dos KPIs entram aqui porque são exatamente as URLs que ninguém abre à mão.
        const { APagar, ContasFixas } = await telas();
        const rotas = [
            "/financeiro/a-pagar",
            "/financeiro/a-pagar?filtro=vencidas",
            "/financeiro/a-pagar?filtro=vence_hoje",
            "/financeiro/a-pagar?categoria=cat-1",
        ];

        for (const rota of rotas) {
            expect(render(<APagar />, rota, comDados())).not.toContain("undefined");
        }

        const client = novoClient();
        client.setQueryData(financeiroKeys.contasFixas(TENANT), [regra]);
        expect(render(<ContasFixas />, "/financeiro/contas-fixas", client)).not.toContain("undefined");
    });
});
