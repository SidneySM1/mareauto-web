// TESTE DE RENDER da tela do Radar.
//
// POR QUE ELE EXISTE: na onda passada a tela de Lembretes subiu EM BRANCO e nenhum teste pegou,
// porque os testes cobriam só rótulo e cliente de API. A causa foi um componente que LANÇA ao
// montar (um `Checkbox` do react-aria sem `slot` dentro de `Table`). Um teste de render é o único
// que denuncia isso antes de alguém abrir o navegador.
//
// Como se renderiza sem jsdom: `renderToStaticMarkup` do `react-dom/server`. Não há navegador aqui,
// então os efeitos não rodam — e é bom que seja assim: o que este arquivo garante é que a ÁRVORE
// MONTA e que o conteúdo que importa aparece no HTML. Qualquer `throw` em tempo de render (slot
// faltando, `undefined.algo`, hook fora de provider) vira teste vermelho.
import { StrictMode } from "react";
import type { InfiniteData } from "@tanstack/react-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { RadarCard } from "@/components/features/radar/radar-card";
import { RadarSidePanel } from "@/components/features/radar/radar-side-panel";
import { ReelsDeck } from "@/components/features/radar/reels-deck";
import type { CartaoDoRadar, DetalheDoRadar, FilaDoRadar } from "@/lib/api/radar";
import { radarKeys } from "@/lib/api/radar";
import { AuthProvider } from "@/lib/auth";
import { RADAR_COMO_FUNCIONA } from "@/lib/labels/radar";
import RadarPage from "@/pages/radar/index";

function render(elemento: React.ReactElement, semear?: (client: QueryClient) => void) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    semear?.(client);
    return renderToStaticMarkup(
        <StrictMode>
            <QueryClientProvider client={client}>
                <MemoryRouter initialEntries={["/radar"]}>{elemento}</MemoryRouter>
            </QueryClientProvider>
        </StrictMode>,
    );
}

const cartao: CartaoDoRadar = {
    id: "s-1",
    prioridade: "Critical",
    prioridadeRotulo: "Crítica",
    score: 436,
    veiculo: {
        id: "v-1",
        placa: "ABC1D23",
        placaFormatada: "ABC-1D23",
        formatoPlaca: "Mercosul",
        marca: "Honda",
        modelo: "Civic Sed. LXL 1.8 Flex",
        familia: "Civic",
        anoModelo: 2008,
        cor: "Prata",
        kmAtual: 146900,
        imagemUrl: "/api/vehicles/preview/imagem?brand=Honda&model=Civic&year=2008",
        logoUrl: "/api/vehicles/brands/Honda/logo",
        categoria: "Car",
    },
    cliente: {
        id: "c-1",
        primeiroNome: "Sidney",
        nome: "Sidney Mota",
        temWhatsApp: true,
        consentimentoMarketing: true,
        ultimaVisitaEm: "2026-03-14",
        totalOs: 4,
    },
    headline: "Civic 2008 de Sidney: pastilhas vencidas e hora do óleo",
    body: "Pastilhas de freio vencidas pelo plano preventivo (20/11/2025). Medir espessura e conferir disco.",
    messagePreview: "Oi Sidney, aqui é da Maré Auto. As pastilhas do seu Civic 2008 passaram do ponto. Quer agendar?",
    sinais: [
        {
            code: "brake_pads_overdue",
            priority: "Critical",
            priorityRotulo: "Crítica",
            label: "Pastilhas de freio vencidas",
            detail: "137.800 km em 20/11/2025 · vencido por 400 km",
            sourceEntityType: "MaintenancePlan",
            sourceEntityId: "p-1",
            sourceDate: "2025-11-20",
            sourceLabel: "Pastilhas de freio",
            origemRotulo: "Plano preventivo",
            maintenanceTypeId: "t-1",
            sinalRotulo: "Pastilhas de freio vencidas",
        },
        {
            code: "oil_overdue",
            priority: "High",
            priorityRotulo: "Alta",
            label: "Último óleo há 13 meses",
            detail: "136.500 km em 07/11/2025",
            sourceEntityType: "MaintenancePlan",
            sourceEntityId: "p-2",
            sourceDate: "2025-11-07",
            sourceLabel: "Troca de óleo e filtro",
            origemRotulo: "Plano preventivo",
            maintenanceTypeId: "t-2",
            sinalRotulo: "Óleo vencido",
        },
    ],
    servicosSugeridos: [{ id: "srv-1", nome: "Troca de pastilhas", preco: 420 }],
    kmEstimado: 148200,
    kmEhEstimado: true,
    enviavel: true,
    motivoNaoEnviavel: null,
    iaFallback: true,
    expiraEm: "2026-12-14T03:00:00Z",
    puladaPorMim: false,
    exibicoes: 0,
};

const detalhe: DetalheDoRadar = {
    cartao,
    ultimasOs: [
        { id: "o-1", numero: 1180, status: "Delivered", statusRotulo: "Entregue", entregueEm: "2026-03-14", km: 137800, total: 489.9, resumo: "Revisão" },
    ],
    plano: [
        {
            id: "p-1",
            tipo: "Pastilhas de freio",
            status: "Overdue",
            statusRotulo: "Vencida",
            ultimaEm: "2025-11-20",
            ultimoKm: 137800,
            proximaEm: null,
            proximoKm: 147800,
        },
    ],
    mensagens: [{ id: "m-1", evento: "radar.matched", corpo: "Oi Sidney…", status: "Sent", enviadaEm: "2026-10-02T12:00:00Z" }],
    sugestoesAnteriores: [
        {
            id: "s-0",
            prioridade: "Medium",
            status: "Expired",
            statusRotulo: "Expirada",
            headline: "Civic 2008 de Sidney: alinhamento",
            geradaEm: "2026-09-01T03:00:00Z",
            decididaEm: null,
            motivo: null,
        },
    ],
};

/**
 * A fila já respondida, posta no cache com a chave que a página monta SEM sessão
 * (`tenant?.id` é undefined → `null`). Com `data` presente a consulta desligada entrega o valor e a
 * tela passa do esqueleto para o cabeçalho — é o único jeito de olhar o cabeçalho aqui, onde não há
 * navegador nem login.
 */
function semearFila(cartoes: CartaoDoRadar[] = [cartao]): (client: QueryClient) => void {
    const fila: FilaDoRadar = {
        items: cartoes,
        proximoCursor: null,
        totalHoje: cartoes.length,
        vistosHoje: 0,
        matchesHoje: 0,
        puladasHoje: 0,
        whatsappConectado: true,
        iaDisponivel: true,
    };
    // Forma de `useInfiniteQuery`, e não a resposta crua: desde 13/12/2026 a fila é paginada (o
    // deck buscava só os 10 primeiros de 37 e o rodapé já convidava a gerar mais). O cache guarda
    // `{ pages, pageParams }` — semear a resposta solta faria a tela ler `pages` de `undefined`.
    const paginas: InfiniteData<FilaDoRadar> = { pages: [fila], pageParams: [null] };
    return (client) => client.setQueryData(radarKeys.fila(null, { prioridade: null, sinal: null, incluirPuladas: false, limite: 10 }), paginas);
}

describe("tela do Radar", () => {
    it("monta sem lançar e mostra o esqueleto enquanto não há dados", () => {
        // Sem sessão a consulta fica desligada e `data` é undefined: a tela TEM de mostrar o
        // esqueleto em vez de estourar ao ler `dados.totalHoje`.
        const html = render(
            <AuthProvider>
                <RadarPage />
            </AuthProvider>,
        );

        expect(html).toContain("Carregando");
        expect(html.length).toBeGreaterThan(200);
    });

    // O CABEÇALHO inteiro foi desenhado para o CELULAR, onde `/radar` é tela cheia: o header e a
    // barra inferior do app se escondem, e sem esta faixa não há como sair nem saber em que ponto
    // da fila se está. No desktop a barra lateral do sistema (Início, OS, Pátio) fica ao lado o
    // tempo todo, e a faixa só atravessava a tela para repetir "1 de 12" — que agora vive na coluna
    // de filtros, embaixo de "Gerar mais agora".
    //
    // O teste mede o CABEÇALHO e não o X: desde 13/12/2026 é ele que carrega o `lg:hidden`, e
    // afirmar isso do botão passaria a mentir no dia em que alguém mexesse no header.
    it("o cabeçalho do Radar existe, mas se esconde no desktop", () => {
        const html = render(
            <AuthProvider>
                <RadarPage />
            </AuthProvider>,
            semearFila(),
        );

        const cabecalho = /<header[^>]*>/.exec(html)?.[0] ?? "";
        expect(cabecalho).not.toBe("");
        expect(cabecalho).toContain("lg:hidden");

        // E o X continua existindo dentro dele — é a única saída no celular.
        expect(html).toContain('aria-label="Sair do Radar"');
    });
});

describe("RadarCard", () => {
    it("mostra headline, veículo, cliente, placa e os dois botões de decisão", () => {
        const html = render(<RadarCard cartao={cartao} />);

        expect(html).toContain("Civic 2008 de Sidney");
        expect(html).toContain("ABC-1D23");
        expect(html).toContain("Sidney Mota");
        expect(html).toContain("Crítica");
        // Km projetado aparece com "cerca de" (é projeção, não leitura).
        expect(html).toContain("cerca de");
        expect(html).toContain("Pular");
        expect(html).toContain("Match");
        // Adiar, Não se aplica e Ver veículo vivem num menu "⋮" desde 07/12/2026: o menu FECHADO não
        // renderiza os itens, então o que se mede aqui é o gatilho.
        expect(html).toContain("Mais ações desta sugestão");
    });

    it("usa o degradê do Radar na headline e no botão de Match", () => {
        const html = render(<RadarCard cartao={cartao} ativo />);

        expect(html).toContain("text-radar");
        expect(html).toContain("bg-radar");
        expect(html).toContain("glow-radar");
    });

    it("mostra os chips de evidência com o fato de cada sinal", () => {
        const html = render(<RadarCard cartao={cartao} />);

        expect(html).toContain("Pastilhas de freio vencidas");
        expect(html).toContain("Último óleo há 13 meses");
    });

    it("mostra o chip de sugestão automática quando o texto veio do fallback", () => {
        const html = render(<RadarCard cartao={cartao} />);
        expect(html).toContain("Sugestão automática");
    });

    // TRÊS tarjas, porque mandam a recepção para lugares diferentes — e quem decide qual é o
    // SERVIDOR (`motivoNaoEnviavel`). A tela já decidiu isto sozinha por `temWhatsApp`, que nasce
    // `true` no cadastro, e acusava cliente sem telefone de "não querer mensagens".
    it("cliente sem telefone nenhum diz 'Sem contato', não 'Não quer mensagens'", () => {
        const semContato = { ...cartao, enviavel: false, motivoNaoEnviavel: "sem_contato" as const };
        const html = render(<RadarCard cartao={semContato} />);

        expect(html).toContain("Match (sem contato)");
        expect(html).toContain("Sem contato");
        // A acusação só aparece quando o cliente de fato recusou.
        expect(html).not.toContain("Não quer mensagens");
    });

    it("telefone que não é WhatsApp fala do cadastro", () => {
        const semZap = { ...cartao, enviavel: false, motivoNaoEnviavel: "sem_whatsapp" as const };
        const html = render(<RadarCard cartao={semZap} />);

        expect(html).toContain("Match (sem contato)");
        expect(html).toContain("Sem WhatsApp");
    });

    it("cliente que PEDIU para não receber tem tarja própria", () => {
        const semOptIn = { ...cartao, enviavel: false, motivoNaoEnviavel: "sem_autorizacao" as const };
        const html = render(<RadarCard cartao={semOptIn} />);

        expect(html).toContain("Não quer mensagens");
        // Dizer "sem WhatsApp" aqui mandaria alguém corrigir um telefone que já está certo.
        expect(html).not.toContain("Sem WhatsApp");
    });

    // O BOTÃO É SEMPRE O MATCH — pedido do dono em 13/12/2026.
    //
    // Antes o cartão sem envio trocava de cor (`bg-brand-solid`) além de nome, e isso fazia parecer
    // uma segunda ação. Não é: o clique é o mesmo, abre a mesma OS em Contato com o mesmo rascunho
    // de orçamento; só não enfileira mensagem. Este teste existe porque "voltar a diferenciar pela
    // cor" é exatamente o tipo de coisa que volta sozinha num ajuste de estilo.
    it("o cartão sem envio usa o MESMO degradê do Match, não a cor da marca", () => {
        const semContato = { ...cartao, enviavel: false, motivoNaoEnviavel: "sem_contato" as const };
        const html = render(<RadarCard cartao={semContato} />);

        expect(html).toContain("bg-radar");
        expect(html).not.toContain("bg-brand-solid");
    });

    it("o cartão que ENVIA continua dizendo só 'Match'", () => {
        // O parêntese é o aviso; sem motivo para avisar, ele não aparece e o rótulo fica curto.
        const html = render(<RadarCard cartao={{ ...cartao, enviavel: true, motivoNaoEnviavel: null }} />);

        expect(html).toContain(">Match<");
        expect(html).not.toContain("sem contato");
    });

    it("sem motivo do servidor, nenhuma tarja é inventada", () => {
        const html = render(<RadarCard cartao={{ ...cartao, enviavel: false, motivoNaoEnviavel: null }} />);

        expect(html).toContain("Match (sem contato)");
        expect(html).not.toContain("Sem contato");
        expect(html).not.toContain("Não quer mensagens");
    });

    // ── Descrição de uma linha + foco ──────────────────────────────────────
    //
    // O pedido do dono: no deck a descrição disputava altura com os chips e as tarjas e sobrava
    // cortada. Agora é UMA linha com "Ver mais", e o texto inteiro vive no foco — onde os chips e
    // as tarjas saem do cartão e vão para as laterais.

    it("no deck a descrição fica em UMA linha, com 'Ver mais'", () => {
        const html = render(<RadarCard cartao={cartao} onAbrirFoco={() => {}} />);

        expect(html).toContain("line-clamp-1");
        expect(html).toContain("Ver mais");
        // Três linhas era o desenho antigo.
        expect(html).not.toContain("line-clamp-3");
    });

    /** Só as classes do `<article>` — o `cursor-pointer` dos botões internos não conta. */
    function classesDoCartao(html: string) {
        return /<article[^>]*class="([^"]*)"/.exec(html)?.[1] ?? "";
    }

    it("sem quem abrir o foco, o cartão não finge ser clicável nem oferece 'Ver mais'", () => {
        const html = render(<RadarCard cartao={cartao} />);

        expect(classesDoCartao(html)).not.toContain("cursor-pointer");
        expect(html).not.toContain("Ver mais");
    });

    it("com foco disponível, o cartão inteiro vira alvo de clique", () => {
        const html = render(<RadarCard cartao={cartao} onAbrirFoco={() => {}} />);

        expect(classesDoCartao(html)).toContain("cursor-pointer");
    });
    it("no foco a descrição aparece inteira e os chips/tarjas saem do cartão", () => {
        const html = render(<RadarCard cartao={cartao} expandido onAbrirFoco={() => {}} />);

        expect(html).toContain(cartao.body);
        expect(html).not.toContain("line-clamp-1");
        expect(html).not.toContain("Ver mais");
        // O chip de evidência e a tarja de "Sugestão automática" são das laterais agora.
        expect(html).not.toContain("Sugestão automática");
        // Pelo `aria-label` do chip, e não pelo rótulo dele: o texto "Pastilhas de freio vencidas"
        // também aparece DENTRO da descrição, então procurar o rótulo testaria a coisa errada.
        expect(html).not.toContain("Ver de onde veio");
        // Mas o cartão continua sendo o cartão: foto, headline e as ações.
        expect(html).toContain(cartao.headline);
        expect(html).toContain("Pular");
    });

    it("as três ações são colunas iguais, e a hierarquia fica na cor", () => {
        // 07/12/2026: o Match tinha 64 px contra 56 do Pular, e a hierarquia morava na LARGURA
        // (`flex-[1.4]` contra `flex-1`).
        // 13/12/2026, a pedido do dono: a barra parecia desalinhada — três larguras e três formas
        // na mesma linha, mais um "⋮" estreito sem rótulo na ponta. Passou para o idioma da
        // `BottomTabBar`: ícone em cima, rótulo pequeno embaixo, colunas de MESMA largura.
        //
        // A hierarquia não sumiu, mudou de veículo: o Match é o único PREENCHIDO, com o degradê do
        // Radar e o brilho. E coluna igual não o torna mais fácil de errar, porque ele abre a
        // prévia — nada sai sem alguém ler.
        const html = render(<RadarCard cartao={cartao} />);

        // Grade e não flex: largura igual por construção, então "Registrar contato" não empurra os
        // vizinhos como empurrava antes — ele quebra dentro da própria coluna.
        expect(html).toContain("grid grid-cols-3");
        expect(html).not.toContain("flex-[1.4]");

        const classes = [...html.matchAll(/class="([^"]*)"/g)].map((m) => m[1]);
        const colunas = classes.filter((c) => c.includes("text-[11px]") && c.includes("min-h-14"));

        // As TRÊS: Pular, Match e Mais. Antes o menu era o único sem rótulo e com outra altura.
        expect(colunas).toHaveLength(3);

        // O rótulo do menu existe: um "⋮" sem palavra não diz que há mais ações.
        expect(html).toContain("Mais");

        // Só o Match é preenchido.
        const match = classes.find((c) => c.includes("bg-radar") && c.includes("text-[11px]"));
        expect(match).toBeDefined();
        expect(match).toContain("glow-radar");
    });

    it("o rodapé é UMA linha: as ações menos usadas ficam no menu", () => {
        // Eram duas linhas, e a de baixo tirava altura da foto e da descrição por três ações que
        // quase ninguém toca.
        const html = render(<RadarCard cartao={cartao} />);

        expect(html).toContain("Mais ações desta sugestão");
        // Os itens só existem com o menu ABERTO — se aparecessem aqui, estariam fora do menu.
        expect(html).not.toContain("Não se aplica");
        expect(html).not.toContain("Ver veículo");
    });
    it("o rodapé de ações é o mesmo no foco — dá para dar Match e abrir o menu de lá", () => {
        const html = render(<RadarCard cartao={cartao} expandido />);

        expect(html).toContain("Match");
        expect(html).toContain("Pular");
        expect(html).toContain("Mais ações desta sugestão");
    });

    it("mostra o texto de sucesso no lugar dos botões depois do Match", () => {
        const html = render(<RadarCard cartao={cartao} sucesso="Enviado para Sidney · OS #1234 em Contato" />);

        expect(html).toContain("OS #1234 em Contato");
        expect(html).not.toContain("Pular");
    });

    it("sem veículo e sem cliente ainda monta (dado incompleto não derruba o deck)", () => {
        const html = render(<RadarCard cartao={{ ...cartao, veiculo: null, cliente: null, sinais: [], servicosSugeridos: [] }} />);

        expect(html).toContain(cartao.headline);
        expect(html).toContain("Sem placa");
    });

    it("na variante lista o card cresce até o fim e a ação fica no rodapé (CONTEXTO §5.4)", () => {
        const html = render(<RadarCard cartao={cartao} variante="lista" />);

        expect(html).toContain("h-full");
        expect(html).toContain("mt-auto");
    });

    // ALVOS DE TOQUE, MEDIDOS EM 13/12/2026 com Playwright em 390 px.
    //
    // "Ver mais" dava 58×20 px e o chip "Ver de onde veio" 228×36, repetidos nos dez cartões da
    // fila: trinta dos defeitos da primeira varredura de geometria eram estes botões. O mínimo
    // do projeto é 44 px (`docs/CONTEXTO.md` §5.3) e isto é alvo de dedo no pátio, com a mão
    // suja. Depois do conserto: 66×44 e 228×44.
    //
    // Os 24 px de altura do "Ver mais" vêm de `min-h-11` com `-my-3`: a CAIXA do botão fica com
    // 44 px e a margem negativa devolve os 24 ao fluxo, então a linha da descrição continua com
    // 20 px — num celular de 640 px o cartão não tem 24 px para dar.
    it("o “Ver mais” tem 44 px de alvo sem roubar altura do cartão", () => {
        const html = render(<RadarCard cartao={cartao} onAbrirFoco={() => {}} />);

        const verMais = /<button[^>]*>Ver mais<\/button>/.exec(html)?.[0] ?? "";
        expect(verMais, "o botão “Ver mais” não foi encontrado").not.toBe("");
        expect(verMais, `alvo abaixo de 44 px (CONTEXTO §5.3): ${verMais}`).toContain("min-h-11");
        expect(verMais, "sem a margem negativa o alvo de 44 px custa 24 px de altura em cada cartão").toContain("-my-3");
    });

    it("o chip de evidência tem 44 px de alvo (medido em 36 antes de 13/12/2026)", () => {
        const html = render(<RadarCard cartao={cartao} />);

        const chip = /<button[^>]*aria-label="Ver de onde veio[^>]*>/.exec(html)?.[0] ?? "";
        expect(chip, "o chip de evidência não foi encontrado — o cartão de teste tem `sinais`?").not.toBe("");
        expect(chip, `alvo abaixo de 44 px (CONTEXTO §5.3): ${chip}`).toContain("min-h-11");
        expect(chip, "`min-h-9` eram os 36 px medidos; o projeto exige 44").not.toContain("min-h-9");
    });
});

describe("deck", () => {
    it("empilha os cartões com encaixe e pré-carrega as próximas imagens", () => {
        const cartoes = [cartao, { ...cartao, id: "s-2" }, { ...cartao, id: "s-3" }, { ...cartao, id: "s-4" }];

        const html = render(
            <ReelsDeck cartoes={cartoes} ativo={0} onAtivoChange={() => {}}>
                {(c) => <RadarCard cartao={c} />}
            </ReelsDeck>,
        );

        expect(html).toContain("snap-y");
        expect(html).toContain("snap-mandatory");
        expect(html).toContain('data-indice="0"');
        expect(html).toContain('data-indice="3"');
        expect(html).toContain('rel="preload"');
    });
});

describe("altura do deck", () => {
    // REGRESSÃO MEDIDA EM 12/12/2026.
    //
    // O deck era `h-dvh` — a tela inteira. Só que ele divide a coluna com o cabeçalho e os
    // banners, então sobrava para ele a tela MENOS 94 px, e ele insistia em ocupar 674. O pai é
    // `overflow-hidden`, e `overflow:hidden` não impede rolagem por programa: ao trazer para a
    // vista o cartão com foco, o navegador rolava o pai os mesmos 94 px. Iam junto o cabeçalho
    // inteiro (com o X de "Sair do Radar", que parou em −86 px) e o topo do painel lateral, onde
    // ficam as abas do veículo. Sem barra de rolagem, sem erro no console, sem saída da tela.
    //
    // Nenhum teste pegou porque todos olhavam CONTEÚDO, e isto é geometria. Este olha a classe:
    // é o que separa "ocupa o espaço que tem" de "ocupa a tela".
    //
    // E ELE RECORTA O ELEMENTO, desde 13/12/2026. Antes afirmava `toContain("h-full")` e
    // `not.toContain("h-dvh")` sobre o HTML INTEIRO: passava se QUALQUER nó da árvore tivesse a
    // classe, e bastava um `h-full` em qualquer lugar para a trava dar verde com o deck errado.
    // É por isso que a raiz da página em `h-dvh` atravessou duas varreduras sem ninguém notar.
    // O teste do `<header>` em cima já recortava o seu elemento; este passa a fazer igual.
    it("ocupa o espaço que sobra, e não a tela inteira", () => {
        const html = render(
            <ReelsDeck cartoes={[cartao]} ativo={0} onAtivoChange={() => {}}>
                {(c) => <RadarCard cartao={c} />}
            </ReelsDeck>,
        );

        const deck = /<div[^>]*data-testid="radar-deck"[^>]*>/.exec(html)?.[0] ?? "";
        expect(deck, "o deck precisa do `data-testid=radar-deck` — é por ele que a suíte de responsividade o mede").not.toBe("");
        expect(deck).toContain("h-full");
        expect(deck).not.toContain("h-dvh");
    });

    // MEDIDO EM 13/12/2026, e é o defeito que estava no ar — não o `h-dvh` de que se suspeitava.
    //
    // A caixa entre o item do deck e o `<article>` era `w-full` e mais nada. Sem altura nela, o
    // `h-full` do cartão resolvia contra altura indefinida, que em CSS vira `auto`: o cartão
    // passava a medir o próprio conteúdo. Os dez cartões da fila mediram 544, 604, 611, 619,
    // 624, 639, 650, 653, 694 e 733 px em 390 px de largura — dez alturas, porque a foto
    // (`h-2/5`) caía em `auto` junto e assumia a proporção do arquivo. Em 390×640 (o celular com
    // a barra de endereço aberta) o item do deck tem 580 px, e oito dos dez cartões passavam
    // disso: o rodapé de Pular/Match ficava 76 px abaixo da dobra, inalcançável por causa do
    // `snap-mandatory`. Com a altura de volta, os dez medem exatamente a fatia e a foto volta a
    // ser 2/5 dela.
    it("a caixa que embrulha o cartão tem altura — sem ela o cartão mede o conteúdo", () => {
        const html = render(
            <AuthProvider>
                <RadarPage />
            </AuthProvider>,
            semearFila(),
        );

        const caixa = /<div class="[^"]*lg:max-w-120[^"]*"/.exec(html)?.[0] ?? "";
        expect(caixa, "a caixa do cartão no deck (`lg:max-w-120`) não foi encontrada").not.toBe("");
        expect(caixa, `sem altura nesta caixa o \`h-full\` do cartão cai em \`auto\`: ${caixa}`).toContain("h-full");
        // `lg:h-auto` porque no desktop quem manda é o `lg:max-h-[85vh]` do cartão, dentro do
        // `lg:py-4` do palco — ali `h-full` transbordaria o padding.
        expect(caixa).toContain("lg:h-auto");
    });
});

describe("painel lateral", () => {
    it("mostra as abas e o histórico do veículo", () => {
        const html = render(<RadarSidePanel cartao={cartao} detalhe={detalhe} carregando={false} />);

        expect(html).toContain("Veículo");
        expect(html).toContain("Histórico");
        expect(html).toContain("Evidências");
        expect(html).toContain("Civic Sed. LXL 1.8 Flex");
        expect(html).toContain("Pastilhas de freio");
    });

    it("sem detalhe carregado ainda monta (carregando ou API fora)", () => {
        const html = render(<RadarSidePanel cartao={cartao} detalhe={null} carregando={false} />);

        expect(html).toContain("Sem plano calculado");
    });
});

// O cabeçalho do Radar é só do celular (`lg:hidden`), e ali o X ficava sozinho à esquerda com a
// direita vazia: o contador do meio é `flex-1` entre um botão e o nada, então não ficava centrado.
//
// Mas o motivo de o botão ser INFO, e não um espaçador, é outro: a tela não se explica. O Radar é
// um baralho de tela cheia sem menu, sem título e sem texto de apoio, e no celular nem o cabeçalho
// do app aparece. No desktop havia "Atalhos do teclado" na coluna lateral — que no celular não
// existe, e nem faria sentido. Agora os dois abrem a MESMA gaveta.
describe("como funciona o Radar", () => {
    it("o cabeçalho do celular tem o botão de info, e ele abre a mesma gaveta do desktop", () => {
        const html = render(
            <AuthProvider>
                <RadarPage />
            </AuthProvider>,
            semearFila(),
        );

        const cabecalho = /<header[^>]*>/.exec(html)?.[0] ?? "";
        expect(cabecalho).toContain("lg:hidden");
        expect(html).toContain('aria-label="Como funciona o Radar"');
    });

    // O CORPO da gaveta não dá para afirmar aqui: o `BottomSheet` não renderiza nada fechado, e
    // sem DOM não há como abri-lo. Então o teste afirma o que existe de verdade — o conteúdo —, e
    // a ligação entre o botão e a gaveta fica no teste acima, pelo `aria-label`.
    it("a explicação responde as três perguntas da primeira vez", () => {
        expect(RADAR_COMO_FUNCIONA).toHaveLength(3);

        for (const item of RADAR_COMO_FUNCIONA) {
            expect(item.titulo.length).toBeGreaterThan(0);
            // Curto de propósito: ninguém lê ajuda no pátio. Passar disso é sinal de que virou
            // manual, e manual ninguém abre.
            expect(item.texto.length).toBeLessThan(260);
        }

        const tudo = RADAR_COMO_FUNCIONA.map((i) => `${i.titulo} ${i.texto}`).join(" ");
        expect(tudo).toContain("Match");
        expect(tudo).toContain("histórico");
        expect(tudo).toContain("ANTES de enviar");
    });
});
