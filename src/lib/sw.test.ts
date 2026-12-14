// Testes do service worker (`public/sw.js`).
//
// POR QUE O TESTE NÃO FICA AO LADO DO ARQUIVO: tudo que está em `public/` é copiado tal e qual
// para `dist/` pelo Vite. Um `public/sw.test.ts` iria para o servidor junto com o app. Então o
// teste mora aqui, ao lado de `pwa.ts`, que é a outra metade do mesmo assunto.
//
// COMO ELE CARREGA O WORKER: pega o ARQUIVO REAL (`?raw`, que o Vite entrega como texto) e avalia
// com `self`, `caches` e `fetch` como parâmetros — que sombreiam os globais que não existem no
// Node. Testar uma cópia da lógica não pegaria defeito nenhum: o que quebra em produção é o
// arquivo publicado, não o que foi copiado para o teste.
import { beforeEach, describe, expect, it, vi } from "vitest";
import codigoDoSw from "../../public/sw.js?raw";

const ORIGEM = "https://oficina.exemplo.com.br";

type Estrategia = "passar" | "rede-sem-cache" | "casca" | "revalidando";

interface RespostaFalsa {
    ok: boolean;
    type: string;
    corpo: string;
    clone: () => RespostaFalsa;
}

/** `new Response()` do Node nasce com `type: "default"`; no navegador, mesma origem é `"basic"`. */
function resposta(corpo: string, { ok = true, type = "basic" } = {}): RespostaFalsa {
    const r: RespostaFalsa = { ok, type, corpo, clone: () => ({ ...r }) };
    return r;
}

function pedido(caminho: string, extras: { method?: string; mode?: string; destination?: string } = {}) {
    return {
        url: caminho.startsWith("http") ? caminho : ORIGEM + caminho,
        method: extras.method ?? "GET",
        mode: extras.mode ?? "no-cors",
        destination: extras.destination ?? "",
    };
}

function chave(alvo: unknown): string {
    return typeof alvo === "string" ? alvo : ((alvo as { url?: string }).url ?? String(alvo));
}

interface CacheFalso {
    match: (alvo: unknown) => Promise<unknown>;
    put: (alvo: unknown, valor: unknown) => Promise<void>;
}

function criarCaches() {
    const guardados = new Map<string, Map<string, unknown>>();
    const apagados: string[] = [];
    const aberturas: string[] = [];

    return {
        guardados,
        apagados,
        aberturas,
        async open(nome: string): Promise<CacheFalso> {
            aberturas.push(nome);
            if (!guardados.has(nome)) guardados.set(nome, new Map());
            const mapa = guardados.get(nome)!;
            return {
                match: async (alvo: unknown) => mapa.get(chave(alvo)),
                put: async (alvo: unknown, valor: unknown) => {
                    mapa.set(chave(alvo), valor);
                },
            };
        },
        async keys(): Promise<string[]> {
            return [...guardados.keys()];
        },
        async delete(nome: string): Promise<boolean> {
            apagados.push(nome);
            return guardados.delete(nome);
        },
    };
}

interface CargaDePush {
    titulo: string;
    corpo: string;
    link: string;
    tag: string;
    severidade: string;
}

interface Decisao {
    acao: "focar" | "focar-e-navegar" | "abrir";
    indice: number;
}

interface InternoDoSw {
    VERSAO: string;
    NOME_DO_CACHE: string;
    PREFIXO_DO_CACHE: string;
    CASCA: string;
    PRE_CACHE: string[];
    MENSAGEM_ATUALIZAR: string;
    MENSAGEM_NAVEGAR: string;
    AVISO_GENERICO: CargaDePush;
    escolherEstrategia: (p: { url: string; metodo?: string; modo?: string; destino?: string }, origem: string) => Estrategia;
    lerCarga: (texto: string | null | undefined) => CargaDePush;
    decidirClique: (janelas: { url: string }[], link: string, origem: string) => Decisao;
}

/** Janela de mentira: o `focus` e o `postMessage` que o `notificationclick` usa. */
function janelaFalsa(url: string) {
    return { url, focus: vi.fn().mockResolvedValue(undefined), postMessage: vi.fn() };
}

/** Avalia `public/sw.js` num escopo de mentira e devolve o que ele registrou. */
function carregarSw(rede: (alvo: unknown) => Promise<unknown>, janelas: ReturnType<typeof janelaFalsa>[] = []) {
    const ouvintes = new Map<string, (evento: never) => void>();
    const caches = criarCaches();
    const skipWaiting = vi.fn();
    const claim = vi.fn().mockResolvedValue(undefined);
    const matchAll = vi.fn().mockResolvedValue(janelas);
    const openWindow = vi.fn().mockResolvedValue(undefined);
    const showNotification = vi.fn().mockResolvedValue(undefined);

    const escopo = {
        location: { origin: ORIGEM },
        addEventListener: (tipo: string, ouvinte: (evento: never) => void) => void ouvintes.set(tipo, ouvinte),
        skipWaiting,
        clients: { claim, matchAll, openWindow },
        registration: { showNotification },
    } as Record<string, unknown>;

    const rodar = new Function("self", "caches", "fetch", codigoDoSw);
    rodar(escopo, caches, rede);

    const disparar = <T>(tipo: string, evento: T) => (ouvintes.get(tipo) as unknown as (e: T) => void)(evento);
    return { caches, skipWaiting, claim, matchAll, openWindow, showNotification, disparar, interno: escopo.__swMareAuto as InternoDoSw };
}

/** Um `FetchEvent` do tamanho do que o worker usa. */
function eventoDeFetch(request: unknown) {
    const esperas: unknown[] = [];
    let resposta: Promise<unknown> | undefined;
    return {
        request,
        esperas,
        respondWith: (p: Promise<unknown>) => void (resposta = p),
        waitUntil: (p: unknown) => void esperas.push(p),
        get resposta() {
            return resposta;
        },
    };
}

/** Um `ExtendableEvent` (install/activate): só o `waitUntil`. */
function eventoEstendido() {
    const esperas: unknown[] = [];
    return { esperas, waitUntil: (p: unknown) => void esperas.push(p) };
}

describe("escolherEstrategia", () => {
    const { interno } = carregarSw(async () => resposta("x"));
    const decidir = (caminho: string, extras: { metodo?: string; modo?: string; destino?: string } = {}) =>
        interno.escolherEstrategia({ url: caminho.startsWith("http") ? caminho : ORIGEM + caminho, ...extras }, ORIGEM);

    it("manda /api pela rede e fora do cache", () => {
        expect(decidir("/api/os")).toBe("rede-sem-cache");
        expect(decidir("/api/os/123?aba=orcamento")).toBe("rede-sem-cache");
        expect(decidir("/api")).toBe("rede-sem-cache");
        expect(decidir("/api/public/os/abc")).toBe("rede-sem-cache");
    });

    // "/api" como PREFIXO DE TEXTO pegaria rota que não é da API. A regra é o SEGMENTO.
    it("não confunde uma rota que só começa com as letras de /api", () => {
        expect(decidir("/apiario/relatorio")).toBe("revalidando");
        expect(decidir("/apice.js")).toBe("revalidando");
    });

    it("não encosta em gravação (qualquer método fora de GET)", () => {
        expect(decidir("/api/os", { metodo: "POST" })).toBe("passar");
        expect(decidir("/assets/app-a1b2c3d4.js", { metodo: "POST" })).toBe("passar");
        expect(decidir("/os/1/fotos", { metodo: "PUT" })).toBe("passar");
        expect(decidir("/os/1", { metodo: "delete" })).toBe("passar");
    });

    it("não encosta em outra origem nem no próprio worker", () => {
        expect(decidir("https://fonts.googleapis.com/css2?family=Inter")).toBe("passar");
        expect(decidir("https://fonts.gstatic.com/s/inter/v1/a.woff2")).toBe("passar");
        expect(decidir("/sw.js")).toBe("passar");
    });

    it("navegação cai na casca", () => {
        expect(decidir("/", { modo: "navigate" })).toBe("casca");
        expect(decidir("/os/1234", { modo: "navigate" })).toBe("casca");
        expect(decidir("/p/os/token-do-cliente", { modo: "navigate" })).toBe("casca");
        expect(decidir("/radar", { destino: "document" })).toBe("casca");
    });

    it("asset com hash do Vite e arquivo de marca ficam em stale-while-revalidate", () => {
        expect(decidir("/assets/index-a1b2c3d4.js")).toBe("revalidando");
        expect(decidir("/assets/index-a1b2c3d4.css")).toBe("revalidando");
        expect(decidir("/icons/icone-192.png")).toBe("revalidando");
        expect(decidir("/manifest.webmanifest")).toBe("revalidando");
    });

    // Com uma origem válida como base, `new URL` resolve qualquer bobagem como caminho relativo —
    // o que importa é que nada disso escapa para "rede-sem-cache". O `catch` existe para o caso de
    // a BASE não ser URL, e aí o worker sai de fininho em vez de estourar em TODA requisição.
    it("texto estranho vira caminho do próprio domínio; base inválida faz o worker passar reto", () => {
        expect(interno.escolherEstrategia({ url: "::isto não é uma URL::" }, ORIGEM)).toBe("revalidando");
        expect(interno.escolherEstrategia({ url: `${ORIGEM}::quebrada::` }, ORIGEM)).toBe("passar");
        expect(interno.escolherEstrategia({ url: "/api/os" }, "isto-não-é-uma-origem")).toBe("passar");
    });
});

describe("a regra do /api", () => {
    // Este é O teste do arquivo. Se um dia alguém "melhorar" o worker cacheando a API para o app
    // abrir mais rápido, é aqui que aparece: o pátio mostraria carro que já saiu.
    it("nem responde a /api — a requisição vai inteira para o navegador e nenhum cache é aberto", () => {
        const rede = vi.fn(async () => resposta("não deveria ser chamado"));
        const carga = carregarSw(rede);

        for (const alvo of [pedido("/api/os"), pedido("/api/radar/fila"), pedido("/api/os", { method: "POST" })]) {
            const evento = eventoDeFetch(alvo);
            carga.disparar("fetch", evento);
            expect(evento.resposta).toBeUndefined();
        }

        expect(carga.caches.aberturas).toEqual([]);
        expect([...carga.caches.guardados.keys()]).toEqual([]);
        expect(rede).not.toHaveBeenCalled();
    });
});

describe("stale-while-revalidate dos assets", () => {
    let rede: ReturnType<typeof vi.fn>;
    let carga: ReturnType<typeof carregarSw>;

    beforeEach(() => {
        rede = vi.fn(async () => resposta("da rede"));
        carga = carregarSw(rede as unknown as (alvo: unknown) => Promise<unknown>);
    });

    it("responde do cache na hora e revalida por trás", async () => {
        const alvo = pedido("/assets/index-a1b2c3d4.js");
        const cache = await carga.caches.open(carga.interno.NOME_DO_CACHE);
        await cache.put(alvo, resposta("do cache"));

        const evento = eventoDeFetch(alvo);
        carga.disparar("fetch", evento);
        const resultado = (await evento.resposta) as RespostaFalsa;

        expect(resultado.corpo).toBe("do cache");
        // Sem o waitUntil o navegador pode matar o worker antes de a revalidação terminar, e o app
        // ficaria preso para sempre na primeira versão baixada.
        expect(evento.esperas).toHaveLength(1);
        await Promise.all(evento.esperas);
        expect(rede).toHaveBeenCalledTimes(1);
        expect(((await cache.match(alvo)) as RespostaFalsa).corpo).toBe("da rede");
    });

    it("sem nada no cache, busca na rede e guarda", async () => {
        const alvo = pedido("/assets/index-a1b2c3d4.js");
        const evento = eventoDeFetch(alvo);
        carga.disparar("fetch", evento);

        expect(((await evento.resposta) as RespostaFalsa).corpo).toBe("da rede");
        const cache = await carga.caches.open(carga.interno.NOME_DO_CACHE);
        expect(((await cache.match(alvo)) as RespostaFalsa).corpo).toBe("da rede");
    });

    it("não guarda resposta que não veio inteira (404)", async () => {
        const quebrada = carregarSw(async () => resposta("não achei", { ok: false }));
        const alvo = pedido("/assets/some-a1b2c3d4.js");
        const evento = eventoDeFetch(alvo);
        quebrada.disparar("fetch", evento);
        await evento.resposta;

        const cache = await quebrada.caches.open(quebrada.interno.NOME_DO_CACHE);
        expect(await cache.match(alvo)).toBeUndefined();
    });

    it("sem rede e sem cache devolve 504 em vez de estourar", async () => {
        const semRede = carregarSw(async () => {
            throw new TypeError("Failed to fetch");
        });
        const evento = eventoDeFetch(pedido("/assets/index-a1b2c3d4.js"));
        semRede.disparar("fetch", evento);

        expect(((await evento.resposta) as Response).status).toBe(504);
    });
});

describe("navegação", () => {
    it("com rede: responde da rede e renova a casca guardada", async () => {
        const carga = carregarSw(async () => resposta("<html>novo</html>"));
        const evento = eventoDeFetch(pedido("/os/1234", { mode: "navigate" }));
        carga.disparar("fetch", evento);
        await evento.resposta;

        const cache = await carga.caches.open(carga.interno.NOME_DO_CACHE);
        expect(((await cache.match(carga.interno.CASCA)) as RespostaFalsa).corpo).toBe("<html>novo</html>");
    });

    it("sem rede: devolve a casca que estava guardada", async () => {
        const carga = carregarSw(async () => {
            throw new TypeError("Failed to fetch");
        });
        const cache = await carga.caches.open(carga.interno.NOME_DO_CACHE);
        await cache.put(carga.interno.CASCA, resposta("<html>casca</html>"));

        const evento = eventoDeFetch(pedido("/os/1234", { mode: "navigate" }));
        carga.disparar("fetch", evento);

        expect(((await evento.resposta) as RespostaFalsa).corpo).toBe("<html>casca</html>");
    });

    it("sem rede e sem casca: página de aviso, não erro do navegador", async () => {
        const carga = carregarSw(async () => {
            throw new TypeError("Failed to fetch");
        });
        const evento = eventoDeFetch(pedido("/", { mode: "navigate" }));
        carga.disparar("fetch", evento);
        const resultado = (await evento.resposta) as Response;

        expect(resultado.status).toBe(503);
        expect(await resultado.text()).toContain("Sem conexão");
    });
});

describe("instalação", () => {
    it("guarda a casca e NÃO assume o controle sozinho", async () => {
        const carga = carregarSw(async (alvo) => resposta(`conteúdo de ${chave(alvo)}`));
        const evento = eventoEstendido();
        carga.disparar("install", evento);
        await Promise.all(evento.esperas);

        const cache = await carga.caches.open(carga.interno.NOME_DO_CACHE);
        for (const caminho of carga.interno.PRE_CACHE) expect(await cache.match(caminho)).toBeDefined();

        // A trava do check-in com fotos: trocar o worker na hora recarregaria a página.
        expect(carga.skipWaiting).not.toHaveBeenCalled();
    });

    it("um arquivo que falta não derruba a instalação inteira", async () => {
        const carga = carregarSw(async (alvo) => {
            if (chave(alvo).includes("logo-escuro")) throw new TypeError("404");
            return resposta("ok");
        });
        const evento = eventoEstendido();
        carga.disparar("install", evento);

        await expect(Promise.all(evento.esperas)).resolves.toBeDefined();
        const cache = await carga.caches.open(carga.interno.NOME_DO_CACHE);
        expect(await cache.match(carga.interno.CASCA)).toBeDefined();
    });
});

describe("ativação", () => {
    it("apaga só as versões antigas do nosso cache", async () => {
        const carga = carregarSw(async () => resposta("x"));
        await carga.caches.open(`${carga.interno.PREFIXO_DO_CACHE}v0`);
        await carga.caches.open(carga.interno.NOME_DO_CACHE);
        await carga.caches.open("outra-ferramenta-na-mesma-origem");

        const evento = eventoEstendido();
        carga.disparar("activate", evento);
        await Promise.all(evento.esperas);

        expect(carga.caches.apagados).toEqual([`${carga.interno.PREFIXO_DO_CACHE}v0`]);
        expect(carga.claim).toHaveBeenCalled();
    });

    it("o nome do cache carrega a versão", () => {
        const { interno } = carregarSw(async () => resposta("x"));
        expect(interno.NOME_DO_CACHE).toBe(interno.PREFIXO_DO_CACHE + interno.VERSAO);
    });
});

describe("mensagem da UI", () => {
    it('só "atualizar agora" troca o worker', () => {
        const carga = carregarSw(async () => resposta("x"));

        carga.disparar("message", { data: { tipo: "outra-coisa" } });
        carga.disparar("message", { data: undefined });
        expect(carga.skipWaiting).not.toHaveBeenCalled();

        carga.disparar("message", { data: { tipo: carga.interno.MENSAGEM_ATUALIZAR } });
        expect(carga.skipWaiting).toHaveBeenCalledTimes(1);
    });
});

// ── Notificação no navegador (Web Push) ────────────────────────────────────────────────────────

describe("lerCarga", () => {
    const { interno } = carregarSw(async () => resposta("x"));

    it("lê o que o PushWorker mandou", () => {
        const carga = interno.lerCarga(
            JSON.stringify({ titulo: "Veículo pronto", corpo: "Fiesta ABC-1D23", link: "/os/123", tag: "k", severidade: "Warning" }),
        );

        expect(carga).toEqual({ titulo: "Veículo pronto", corpo: "Fiesta ABC-1D23", link: "/os/123", tag: "k", severidade: "Warning" });
    });

    // Push sem carga ACONTECE (alguns serviços mandam um vazio para conferir a inscrição) e o
    // navegador EXIGE um aviso visível para cada push: se não mostrarmos nada, o Chrome mostra
    // "Este site foi atualizado em segundo plano" no nosso lugar, que é pior.
    it("push vazio, texto que não é JSON e JSON sem título caem no aviso genérico", () => {
        expect(interno.lerCarga(null)).toEqual(interno.AVISO_GENERICO);
        expect(interno.lerCarga("")).toEqual(interno.AVISO_GENERICO);
        expect(interno.lerCarga("isto não é json")).toEqual(interno.AVISO_GENERICO);
        expect(interno.lerCarga("[1,2,3]")).toEqual(interno.AVISO_GENERICO);
        expect(interno.lerCarga(JSON.stringify({ corpo: "sem título" }))).toEqual(interno.AVISO_GENERICO);
        expect(interno.lerCarga(JSON.stringify({ titulo: "" }))).toEqual(interno.AVISO_GENERICO);
    });

    it("link absoluto é descartado: clique em aviso não leva para fora do app", () => {
        const carga = interno.lerCarga(JSON.stringify({ titulo: "Oi", link: "https://outro-site.exemplo/isca" }));

        expect(carga.link).toBe(interno.AVISO_GENERICO.link);
    });

    it("campo faltando não quebra: vira o padrão", () => {
        const carga = interno.lerCarga(JSON.stringify({ titulo: "Oi" }));

        expect(carga.corpo).toBe("");
        expect(carga.link).toBe(interno.AVISO_GENERICO.link);
        expect(carga.tag).toBe(interno.AVISO_GENERICO.tag);
        expect(carga.severidade).toBe("Info");
    });
});

describe("push", () => {
    it("mostra o aviso com ícone, tag e o link nos dados", async () => {
        const carga = carregarSw(async () => resposta("x"));
        const evento = eventoEstendido();

        carga.disparar("push", {
            ...evento,
            data: { text: () => JSON.stringify({ titulo: "Peça chegou", corpo: "Pastilha", link: "/os/9", tag: "t" }) },
        });
        await Promise.all(evento.esperas);

        const [titulo, opcoes] = carga.showNotification.mock.calls[0];
        expect(titulo).toBe("Peça chegou");
        expect(opcoes.body).toBe("Pastilha");
        expect(opcoes.tag).toBe("t");
        expect(opcoes.renotify).toBe(true);
        expect(opcoes.data).toEqual({ link: "/os/9" });
        // O ícone está no PRE_CACHE: o aviso tem ícone mesmo chegando sem rede.
        expect(carga.interno.PRE_CACHE).toContain(opcoes.icon);
    });

    it("aviso crítico fica na tela até alguém tocar", async () => {
        const carga = carregarSw(async () => resposta("x"));
        const evento = eventoEstendido();

        carga.disparar("push", {
            ...evento,
            data: { text: () => JSON.stringify({ titulo: "Sessão do WhatsApp caiu", severidade: "Critical" }) },
        });
        await Promise.all(evento.esperas);

        expect(carga.showNotification.mock.calls[0][1].requireInteraction).toBe(true);
    });

    it("push sem dado nenhum ainda mostra um aviso", async () => {
        const carga = carregarSw(async () => resposta("x"));
        const evento = eventoEstendido();

        carga.disparar("push", { ...evento, data: null });
        await Promise.all(evento.esperas);

        expect(carga.showNotification).toHaveBeenCalledTimes(1);
    });
});

describe("decidirClique", () => {
    const { interno } = carregarSw(async () => resposta("x"));

    it("sem aba aberta, abre uma", () => {
        expect(interno.decidirClique([], "/os/123", ORIGEM)).toEqual({ acao: "abrir", indice: -1 });
    });

    it("aba JÁ NA TELA do aviso: só traz para a frente", () => {
        const janelas = [{ url: `${ORIGEM}/patio` }, { url: `${ORIGEM}/os/123` }];

        expect(interno.decidirClique(janelas, "/os/123", ORIGEM)).toEqual({ acao: "focar", indice: 1 });
    });

    it("aba do app em outra tela: traz para a frente E pede a navegação", () => {
        // `matchAll` devolve a mais recentemente focada primeiro: é a aba em que a pessoa estava.
        const janelas = [{ url: `${ORIGEM}/patio` }, { url: `${ORIGEM}/agenda` }];

        expect(interno.decidirClique(janelas, "/os/123", ORIGEM)).toEqual({ acao: "focar-e-navegar", indice: 0 });
    });

    it("aba de outra origem não conta como aba do app", () => {
        const janelas = [{ url: "https://mail.google.com/" }];

        expect(interno.decidirClique(janelas, "/os/123", ORIGEM)).toEqual({ acao: "abrir", indice: -1 });
    });

    it("url que não dá para interpretar é ignorada em vez de derrubar o clique", () => {
        const janelas = [{ url: "nao-e-url" }, { url: `${ORIGEM}/agenda` }];

        expect(interno.decidirClique(janelas, "/os/123", ORIGEM)).toEqual({ acao: "focar-e-navegar", indice: 1 });
    });

    it("a query faz parte da tela: /mensagens?aba=fila não é /mensagens", () => {
        const janelas = [{ url: `${ORIGEM}/mensagens` }];

        expect(interno.decidirClique(janelas, "/mensagens?aba=fila", ORIGEM).acao).toBe("focar-e-navegar");
    });
});

describe("notificationclick", () => {
    const aviso = (link?: string) => ({ close: vi.fn(), data: link ? { link } : undefined });

    it("foca a aba aberta e pede a navegação por dentro, em vez de recarregar", async () => {
        const janela = janelaFalsa(`${ORIGEM}/patio`);
        const carga = carregarSw(async () => resposta("x"), [janela]);
        const evento = { ...eventoEstendido(), notification: aviso("/os/123") };

        carga.disparar("notificationclick", evento);
        await Promise.all(evento.esperas);

        // `client.navigate()` recarregaria a página e jogaria fora o check-in em andamento — mesma
        // razão de este worker não ter `skipWaiting()`.
        expect(janela.postMessage).toHaveBeenCalledWith({ tipo: carga.interno.MENSAGEM_NAVEGAR, link: "/os/123" });
        expect(janela.focus).toHaveBeenCalled();
        expect(carga.openWindow).not.toHaveBeenCalled();
        expect(evento.notification.close).toHaveBeenCalled();
    });

    it("sem aba aberta, abre uma no link do aviso", async () => {
        const carga = carregarSw(async () => resposta("x"), []);
        const evento = { ...eventoEstendido(), notification: aviso("/os/123") };

        carga.disparar("notificationclick", evento);
        await Promise.all(evento.esperas);

        expect(carga.openWindow).toHaveBeenCalledWith("/os/123");
    });

    it("aba já na tela certa é só focada, sem mandar navegar de novo", async () => {
        const janela = janelaFalsa(`${ORIGEM}/os/123`);
        const carga = carregarSw(async () => resposta("x"), [janela]);
        const evento = { ...eventoEstendido(), notification: aviso("/os/123") };

        carga.disparar("notificationclick", evento);
        await Promise.all(evento.esperas);

        expect(janela.focus).toHaveBeenCalled();
        expect(janela.postMessage).not.toHaveBeenCalled();
    });

    it("aviso sem link cai em /notificacoes em vez de não fazer nada", async () => {
        const carga = carregarSw(async () => resposta("x"), []);
        const evento = { ...eventoEstendido(), notification: aviso() };

        carga.disparar("notificationclick", evento);
        await Promise.all(evento.esperas);

        expect(carga.openWindow).toHaveBeenCalledWith("/notificacoes");
    });

    it("procura inclusive a aba que este worker ainda não controla", async () => {
        // A aba aberta ANTES de o worker assumir não aparece sem `includeUncontrolled` — e é
        // justamente a que o pessoal da oficina deixa aberta o dia inteiro.
        const carga = carregarSw(async () => resposta("x"), []);
        const evento = { ...eventoEstendido(), notification: aviso("/os/1") };

        carga.disparar("notificationclick", evento);
        await Promise.all(evento.esperas);

        expect(carga.matchAll).toHaveBeenCalledWith({ type: "window", includeUncontrolled: true });
    });
});
