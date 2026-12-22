// As 10 rotas da 1ª rodada e COMO cada uma chega a um estado estável.
//
// O problema que este arquivo resolve: a fila do Radar muda todo dia (worker às 05h, amostragem
// aleatória) e o pátio depende de OS abertas. Se uma falha puder significar "hoje veio vazio", a
// suíte é desligada em uma semana. Por isso cada rota declara um seletor que SÓ existe quando há
// dado na tela; sem ele, o teste PULA com aviso — nunca falha.
//
// Os `{id}` não estão escritos no código de propósito: o banco é semeado e os ids são v7, mudam a
// cada semeadura. Quem os descobre é `sessao.ts`, pela API, antes de a suíte começar.
import { readFile } from "node:fs/promises";
import { ARQUIVO_DE_CONTEXTO, type ContextoDasRotas } from "./sessao";

export interface Rota {
    /** Nome curto em kebab-case: vira nome de arquivo de print e linha do relatório. */
    nome: string;
    /** O caminho como a pessoa o digita, para o relatório. */
    rotulo: string;
    /** Caminho de verdade, já com os ids resolvidos. */
    caminho: string;
    /**
     * Seletor que prova que a TELA montou (não que há dado). Esperar por ele em vez de por um
     * tempo fixo é o que impede medir o esqueleto de carregamento.
     */
    seletorDePronto: string;
    /**
     * Seletor que só existe quando há DADO na tela. Ausente depois do prazo → pula com aviso.
     * `null` nas telas que não dependem de dado (formulário, grade da agenda vazia): ali o
     * layout é o mesmo com ou sem registro, e exigir dado só criaria pulo falso.
     */
    seletorDeDado: string | null;
    /** Por que esta rota está na 1ª rodada — a evidência que o plano levantou. */
    porQue: string;
}

/**
 * A URL em que o navegador parou é a que se pediu, ou a sessão caiu e ele foi para o login?
 *
 * Devolve o motivo quando NÃO dá para medir, `null` quando dá. Existe porque o contrário disto
 * já aconteceu: com a sessão morta, o app redireciona para `/login`, a tela monta, o seletor de
 * pronto (`main h1`) casa com o "Entrar", e a suíte mede a tela de login e passa. Três rotas
 * ficaram VERDES assim. Medir a tela errada tem de ser erro ruidoso, nunca sucesso silencioso.
 */
export function conferirQueNaoCaiuNoLogin(urlAtual: string, caminhoPedido: string): string | null {
    const destino = new URL(urlAtual).pathname;
    const pedido = new URL(caminhoPedido, "http://exemplo.invalido").pathname;
    if (destino === pedido) return null;

    const rotasDeFora = ["/login", "/convite", "/recuperar-senha", "/redefinir-senha"];
    if (rotasDeFora.some((rota) => destino.startsWith(rota))) {
        return `a sessão caiu: pedi \`${pedido}\` e o navegador parou em \`${destino}\`. O refresh token é rotacionado a cada uso (AuthEndpoints.cs:96-100), então dois contextos partindo do mesmo storageState se derrubam — confira se a suíte está rodando com um worker só.`;
    }
    if (destino === "/sem-acesso") {
        return `o usuário da medição não tem permissão para \`${pedido}\` (parou em \`/sem-acesso\`). Não é defeito de responsividade, mas também não é medição.`;
    }
    return `pedi \`${pedido}\` e o navegador parou em \`${destino}\`. Medir outra tela não vale como medição desta.`;
}

/** Lê o contexto que o `globalSetup` gravou. Falha com instrução em vez de `undefined`. */
export async function carregarContexto(): Promise<ContextoDasRotas> {
    const bruto = await readFile(ARQUIVO_DE_CONTEXTO, "utf8").catch(() => null);
    if (!bruto) throw new Error(`Contexto não encontrado em ${ARQUIVO_DE_CONTEXTO}. O globalSetup de \`responsivo/auxiliares/sessao.ts\` rodou?`);
    return JSON.parse(bruto) as ContextoDasRotas;
}

/**
 * Monta as 10 rotas com os ids já resolvidos.
 *
 * Quando não há OS nenhuma no banco, as três rotas de OS individual saem da lista em vez de
 * virar erro de navegação: não há o que medir, e o relatório registra a ausência.
 */
export function montarRotas(contexto: ContextoDasRotas): Rota[] {
    const rotas: Rota[] = [
        {
            nome: "inicio",
            rotulo: "/inicio (é /)",
            caminho: "/",
            seletorDePronto: "main h1",
            // O painel tem faixa de KPIs e "Primeiros passos", que montam com ou sem movimento
            // na oficina. Exigir dado aqui produziria pulo numa tela que sempre tem conteúdo.
            seletorDeDado: null,
            porQue: "`grid-cols-N` sem variante responsiva (24 ocorrências no projeto) + faixa de KPIs com trilho `max-sm:snap-x`",
        },
        {
            nome: "radar",
            rotulo: "/radar",
            caminho: "/radar",
            // O `<h1>` do Radar mora na barra lateral `hidden lg:flex`: em 390 px ele existe no
            // HTML com `display: none`. Quem prova que a tela montou nas DUAS larguras é o deck.
            seletorDePronto: "[data-testid='radar-deck'], main h1",
            seletorDeDado: "article",
            porQue: "`h-dvh` + `overflow-hidden` ainda na raiz (`pages/radar/index.tsx:510`); 3 commits de conserto; maior densidade de `fixed`/`min-w-` do projeto",
        },
        {
            // FIN-05. Nenhuma rota de `/financeiro*` era medida, e esta é a PRIMEIRA tela do
            // sistema com linha de filtros de TRÊS controles (chips + busca + categoria) e com
            // descrição, selo, valor, data e ação no mesmo cartão de 390 px. É o caso exato para
            // que a suíte foi feita — e de quebra passa a cobrir a aba A receber, que tem o mesmo
            // cartão e também nunca foi medida.
            nome: "a-pagar",
            rotulo: "/financeiro/a-pagar",
            caminho: "/financeiro/a-pagar",
            seletorDePronto: "main h1",
            // `table tbody tr` no desktop, `article` no celular — as duas montagens contam.
            seletorDeDado: "table tbody tr, article",
            porQue: "linha de filtros de 3 controles em 390 px + cartão com descrição, selo de origem, valor, data e ação",
        },
        {
            nome: "financeiro",
            rotulo: "/financeiro",
            caminho: "/financeiro",
            seletorDePronto: "main h1",
            seletorDeDado: null,
            porQue: "trilho de CINCO KPIs em 390 px (era quatro antes de contas a pagar)",
        },
        {
            nome: "patio",
            rotulo: "/patio",
            caminho: "/patio",
            seletorDePronto: "main h1",
            seletorDeDado: "article",
            porQue: "carga de mecânicos em `overflow-x-auto` + card em grade com rodapé `mt-auto`",
        },
        {
            nome: "os-lista",
            rotulo: "/os",
            caminho: "/os",
            // `table tbody tr` no desktop e `article` (MobileList) no celular: as DUAS montagens
            // vêm no HTML, uma escondida por breakpoint. Como seletor de dado tanto faz qual
            // apareceu — o que importa é que a lista recebeu linhas.
            seletorDePronto: "main h1",
            seletorDeDado: "table tbody tr, article",
            porQue: "`linha-de-filtros` com quatro controles de alturas divergentes (defeito já consertado — aqui é a trava)",
        },
        {
            nome: "veiculos",
            rotulo: "/veiculos",
            caminho: "/veiculos",
            seletorDePronto: "main h1",
            seletorDeDado: "table tbody tr, article",
            porQue: "retrato do veículo + popover; `grid-cols-N` sem variante responsiva",
        },
        {
            nome: "clientes",
            rotulo: "/clientes",
            caminho: "/clientes",
            seletorDePronto: "main h1",
            seletorDeDado: "table tbody tr, article",
            porQue: "`ContactActions` lado a lado com selo e nome em 390 px",
        },
        {
            nome: "agenda",
            rotulo: "/agenda",
            caminho: "/agenda",
            seletorDePronto: "main h1",
            // A grade da semana monta vazia (sete colunas de horários), e é EXATAMENTE ela que se
            // quer medir: `week-view.tsx:154` tem `min-w-[640px]` sem fallback de cards.
            seletorDeDado: null,
            porQue: "`week-view.tsx:154` `min-w-[640px]` SEM fallback de cards — a única das quatro tabelas largas sem `md:hidden`",
        },
        {
            nome: "os-nova",
            rotulo: "/os/nova",
            caminho: "/os/nova",
            seletorDePronto: "main h1, form",
            // Wizard de tela cheia: é formulário, não lista. Não há dado para faltar.
            seletorDeDado: null,
            porQue: "wizard de tela cheia; `0712432` já fez o botão de avançar sumir",
        },
    ];

    if (contexto.osId) {
        rotas.push({
            nome: "os-detalhe",
            rotulo: `/os/{id} (OS #${contexto.osNumero ?? "?"})`,
            caminho: `/os/${contexto.osId}`,
            seletorDePronto: "main h1",
            seletorDeDado: "[role='tablist']",
            porQue: "abas da OS em `overflow-x-auto`; cabeçalho com placa, status e ações numa linha de 326 px",
        });
    }

    if (contexto.osComOrcamentoId) {
        rotas.push({
            nome: "os-orcamento",
            rotulo: "/os/{id}?aba=orcamento",
            caminho: `/os/${contexto.osComOrcamentoId}?aba=orcamento`,
            seletorDePronto: "main h1",
            seletorDeDado: "table tbody tr, article",
            porQue: "`quote-table.tsx:95` `min-w-[56rem]` = 896 px (tem fallback `md:hidden` — a regra precisa NÃO acusar)",
        });
    }

    return rotas;
}
