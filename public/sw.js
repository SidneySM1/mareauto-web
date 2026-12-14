/* eslint-disable no-restricted-globals */
// Service worker do Maré Auto — escrito à mão, de propósito.
//
// POR QUE À MÃO E NÃO `vite-plugin-pwa`: o plugin traria Workbox e um passo novo de build para
// gerar um arquivo que aqui tem menos de 200 linhas e uma regra inegociável (ver `/api` abaixo).
// Ficar em `public/` é parte do desenho: o Vite copia `public/` para `dist/` SEM passar pelo
// bundler, então este arquivo chega ao navegador exatamente como está escrito — nome fixo `/sw.js`,
// escopo `/`, sem hash. Um service worker com hash no nome não existe: o navegador precisa pedir
// sempre a MESMA URL para descobrir que há versão nova.
//
// ── A REGRA QUE NÃO SE NEGOCIA ────────────────────────────────────────────────────────────────
// `/api/*` NUNCA é cacheado, e este worker nem sequer intercepta essas requisições.
// Dado de oficina muda a cada minuto: o mecânico muda o status da OS, o estoquista separa a peça,
// a recepção aprova o orçamento. Uma resposta de API guardada em cache vira OS fantasma na tela —
// o pátio mostra um carro que já saiu, a fila do estoque mostra peça que já foi separada, e o pior:
// uma gravação otimista "confirmada" por uma leitura velha. Offline quem avisa é o `OfflineBanner`
// + o cache em memória do TanStack Query, que sabem a idade do dado; o cache do SW não sabe.
// Não interceptar (em vez de interceptar e não guardar) é a garantia ESTRUTURAL: não existe caminho
// de código deste arquivo que possa pôr uma resposta de `/api` dentro de um `Cache`.
//
// Versão do cache: SUBIR A CADA MUDANÇA NESTE ARQUIVO ou no conjunto pré-cacheado. O `activate`
// apaga todo cache com o prefixo e versão diferente — é assim que um deploy limpa o anterior.
const VERSAO = "v2";
const PREFIXO_DO_CACHE = "mare-auto-";
const NOME_DO_CACHE = PREFIXO_DO_CACHE + VERSAO;

/** A casca do app: a navegação offline cai sempre aqui. */
const CASCA = "/index.html";

// Pré-cache MÍNIMO: só o que tem nome fixo. Os JS/CSS do Vite têm hash no nome, que só existe
// depois do build — este arquivo não pode saber esses nomes, e é por isso que eles entram pelo
// `fetch` (stale-while-revalidate) na primeira visita, e não por aqui.
const PRE_CACHE = [CASCA, "/manifest.webmanifest", "/favicon.svg", "/brand/logo.svg", "/brand/logo-escuro.svg", "/icons/icone-192.png"];

/** Mensagem que a UI manda quando o usuário toca "Atualizar agora" (ver `src/lib/pwa.ts`). */
const MENSAGEM_ATUALIZAR = "mare-pwa-atualizar";

/** Mensagem que ESTE worker manda para a aba quando alguém clica num aviso (ver `src/lib/push.ts`). */
const MENSAGEM_NAVEGAR = "mare-push-navegar";

/** O que aparece quando o push chega sem carga legível (ver `lerCarga`). */
const AVISO_GENERICO = { titulo: "Maré Auto", corpo: "Você tem um aviso novo.", link: "/notificacoes", tag: "mare-generico", severidade: "Info" };

/**
 * Decide a estratégia de uma requisição. Função PURA e sem dependência do escopo do worker —
 * é o que `sw.test.ts` exercita caso a caso.
 *
 * - `"passar"`          → o worker não encosta: segue direto para a rede (não-GET, outra origem, o
 *                         próprio `/sw.js`).
 * - `"rede-sem-cache"`  → `/api/*`: rede, sempre, e NUNCA guardado (ver o bloco acima).
 * - `"casca"`           → navegação: rede primeiro (para o deploy novo aparecer na hora) e a casca
 *                         do cache quando a rede falha.
 * - `"revalidando"`     → resto do mesmo domínio (os assets com hash do Vite, ícones, manifest):
 *                         responde do cache na hora e atualiza por trás.
 *
 * @param {{ url: string, metodo?: string, modo?: string, destino?: string }} pedido
 * @param {string} origem origem do próprio worker (`self.location.origin`)
 * @returns {"passar" | "rede-sem-cache" | "casca" | "revalidando"}
 */
function escolherEstrategia(pedido, origem) {
    const metodo = (pedido.metodo || "GET").toUpperCase();
    // Só GET entra em cache. POST/PUT/PATCH/DELETE são gravações (foto de check-in, aprovação de
    // orçamento, apontamento) — repetir ou servir do cache seria fazer a gravação duas vezes.
    if (metodo !== "GET") return "passar";

    let endereco;
    try {
        endereco = new URL(pedido.url, origem);
    } catch {
        return "passar";
    }

    // Outra origem (fonts.googleapis.com, fonts.gstatic.com): fica com o cache HTTP do navegador.
    // Guardar resposta opaca de terceiro enche a cota sem dar para conferir se veio inteira.
    if (endereco.origin !== origem) return "passar";

    // O próprio worker: quem versiona isto é o navegador, não nós. Cachear `/sw.js` congelaria o
    // app na versão atual para sempre.
    if (endereco.pathname === "/sw.js") return "passar";

    if (endereco.pathname === "/api" || endereco.pathname.startsWith("/api/")) return "rede-sem-cache";

    if (pedido.modo === "navigate" || pedido.destino === "document") return "casca";

    return "revalidando";
}

// ── Instalação: pré-cache da casca ─────────────────────────────────────────────────────────────
self.addEventListener("install", (evento) => {
    evento.waitUntil(
        (async () => {
            const cache = await caches.open(NOME_DO_CACHE);
            // Um por um, tolerando falha. `cache.addAll` é tudo-ou-nada: um único 404 (um arquivo
            // de marca renomeado, por exemplo) faria a instalação INTEIRA falhar e o app ficaria
            // sem service worker nenhum, sem erro visível para o usuário.
            await Promise.all(
                PRE_CACHE.map(async (caminho) => {
                    try {
                        const resposta = await fetch(caminho, { cache: "reload" });
                        if (resposta && resposta.ok) await cache.put(caminho, resposta);
                    } catch {
                        // Sem rede durante a instalação: o `fetch` preenche depois.
                    }
                }),
            );
        })(),
    );
    // NÃO existe `skipWaiting()` aqui, e isso é a decisão central deste arquivo: o mecânico pode
    // estar no meio de um check-in com seis fotos tiradas e nada salvo. Trocar o worker por baixo
    // dele recarregaria a página e jogaria tudo fora. A versão nova espera; quem manda aplicar é o
    // usuário, pelo toast (ver a mensagem lá embaixo).
});

// ── Ativação: limpa versão antiga ──────────────────────────────────────────────────────────────
self.addEventListener("activate", (evento) => {
    evento.waitUntil(
        (async () => {
            const nomes = await caches.keys();
            await Promise.all(
                nomes
                    // Só os nossos: outra coisa na mesma origem (outro app, uma ferramenta) não é
                    // da nossa conta.
                    .filter((nome) => nome.startsWith(PREFIXO_DO_CACHE) && nome !== NOME_DO_CACHE)
                    .map((nome) => caches.delete(nome)),
            );
            await self.clients.claim();
        })(),
    );
});

// ── "Atualizar agora" veio da UI ───────────────────────────────────────────────────────────────
self.addEventListener("message", (evento) => {
    if (evento.data && evento.data.tipo === MENSAGEM_ATUALIZAR) self.skipWaiting();
});

/** Rede primeiro; cache da casca quando a rede falha. */
async function responderCasca(pedido) {
    const cache = await caches.open(NOME_DO_CACHE);
    try {
        const resposta = await fetch(pedido);
        // Toda rota do SPA devolve o mesmo index.html (nginx: `try_files $uri /index.html`), então
        // qualquer navegação bem-sucedida serve para renovar a casca guardada.
        if (resposta && resposta.ok && resposta.type === "basic") await cache.put(CASCA, resposta.clone());
        return resposta;
    } catch {
        const guardada = await cache.match(CASCA);
        if (guardada) return guardada;
        return new Response('<!doctype html><meta charset="utf-8"><title>Maré Auto</title><p>Sem conexão. Abra de novo quando a internet voltar.</p>', {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8" },
        });
    }
}

/** Responde do cache na hora e atualiza por trás (stale-while-revalidate). */
async function responderRevalidando(pedido, evento) {
    const cache = await caches.open(NOME_DO_CACHE);
    const guardada = await cache.match(pedido);

    const daRede = fetch(pedido)
        .then(async (resposta) => {
            // `type === "basic"` = mesma origem e resposta completa. `ok` descarta 404/500: guardar
            // um 404 faria o asset ficar quebrado até a próxima troca de versão do cache.
            if (resposta && resposta.ok && resposta.type === "basic") await cache.put(pedido, resposta.clone());
            return resposta;
        })
        .catch(() => undefined);

    if (guardada) {
        // Sem isto o navegador pode matar o worker assim que a resposta sai do cache, e a
        // revalidação nunca termina — o app ficaria preso na primeira versão que baixou.
        evento.waitUntil(daRede);
        return guardada;
    }

    const resposta = await daRede;
    return resposta || new Response("", { status: 504, statusText: "Sem conexão" });
}

self.addEventListener("fetch", (evento) => {
    const pedido = evento.request;
    const estrategia = escolherEstrategia({ url: pedido.url, metodo: pedido.method, modo: pedido.mode, destino: pedido.destination }, self.location.origin);

    // `rede-sem-cache` e `passar` saem sem `respondWith`: o navegador trata a requisição como se
    // não houvesse service worker. Para `/api/*` isso é a garantia de que nada é guardado, e de
    // quebra tira um salto pelo worker do caminho de toda chamada da API.
    if (estrategia === "passar" || estrategia === "rede-sem-cache") return;

    if (estrategia === "casca") {
        evento.respondWith(responderCasca(pedido));
        return;
    }

    evento.respondWith(responderRevalidando(pedido, evento));
});

// ── NOTIFICAÇÃO NO NAVEGADOR (Web Push) ────────────────────────────────────────────────────────
//
// Quem manda é o `PushWorker` da API, espelhando o canal "Sino" das Regras de mensagem — e só para
// a EQUIPE. O cliente é avisado por WhatsApp, que chega sem ele instalar nem permitir nada.
//
// A carga vem CIFRADA ponta a ponta (RFC 8291): o serviço de push do navegador (FCM, Mozilla, WNS)
// encaminha sem conseguir ler o título nem o corpo. O formato dos campos é contrato com
// `MareAuto.Infrastructure/Services/Push/CargaDePush.cs`.

/**
 * Lê a carga do push. Função PURA — recebe o texto já extraído, não o `PushEvent`.
 *
 * Push sem carga legível ACONTECE e não pode sumir calado: alguns serviços mandam push vazio para
 * conferir a inscrição, e o navegador exige que todo `push` termine em uma notificação visível (se
 * não mostrar nada, o Chrome mostra "Este site foi atualizado em segundo plano" por você, que é
 * pior). Daí o aviso genérico apontando para /notificacoes, onde está a lista de verdade.
 *
 * @param {string | null | undefined} texto
 * @returns {{ titulo: string, corpo: string, link: string, tag: string, severidade: string }}
 */
function lerCarga(texto) {
    if (!texto) return AVISO_GENERICO;
    let carga;
    try {
        carga = JSON.parse(texto);
    } catch {
        return AVISO_GENERICO;
    }
    if (!carga || typeof carga !== "object" || typeof carga.titulo !== "string" || carga.titulo === "") return AVISO_GENERICO;
    return {
        titulo: carga.titulo,
        corpo: typeof carga.corpo === "string" ? carga.corpo : "",
        // Link de outra origem é descartado: a carga é cifrada, mas um link absoluto na notificação
        // viraria um clique que leva para fora do app — não há motivo para isso existir.
        link: typeof carga.link === "string" && carga.link.startsWith("/") ? carga.link : AVISO_GENERICO.link,
        tag: typeof carga.tag === "string" && carga.tag !== "" ? carga.tag : AVISO_GENERICO.tag,
        severidade: typeof carga.severidade === "string" ? carga.severidade : "Info",
    };
}

self.addEventListener("push", (evento) => {
    const texto = evento.data ? evento.data.text() : null;
    const carga = lerCarga(texto);

    evento.waitUntil(
        self.registration.showNotification(carga.titulo, {
            body: carga.corpo,
            // Já está no PRE_CACHE: o aviso tem ícone mesmo quando chega sem rede.
            icon: "/icons/icone-192.png",
            // SEM `badge`: o ícone monocromático que o Android pede para a barra de status não
            // existe neste projeto, e passar o colorido faz o Android renderizar um borrão branco.
            // Melhor o ícone padrão do navegador do que um borrão.
            //
            // A TAG faz o aviso novo SUBSTITUIR o anterior da mesma coisa em vez de empilhar: três
            // peças chegando para a OS #96 viram um aviso, não três.
            tag: carga.tag,
            // `renotify` com tag: substitui E apita de novo. Sem isto o segundo aviso troca o texto
            // em silêncio, e quem está com o celular no bolso não fica sabendo.
            renotify: true,
            // Crítico fica na tela até alguém tocar; o resto some sozinho. Quem está debaixo de um
            // carro não pode depender de ver o aviso passar.
            requireInteraction: carga.severidade === "Critical",
            data: { link: carga.link },
        }),
    );
});

/**
 * Decide o que fazer com o clique. Função PURA, e é a decisão que o teste cobre caso a caso.
 *
 * - `"focar"`           → já existe aba NESTA tela: só trazer para a frente.
 * - `"focar-e-navegar"` → existe aba do app em OUTRA tela: trazer para a frente e pedir à aba que
 *                         navegue por dentro (ver abaixo).
 * - `"abrir"`           → não há aba nenhuma: abrir uma no link.
 *
 * POR QUE NÃO `cliente.navigate(link)` NA ABA ACHADA, que seria o caminho curto: `navigate` faz
 * CARGA COMPLETA da página. O mecânico pode estar no meio do check-in com seis fotos tiradas e nada
 * salvo — é a mesma razão pela qual este worker não tem `skipWaiting()`. Mandando a mensagem, o
 * router do React troca de tela sem recarregar e o rascunho sobrevive.
 *
 * @param {Array<{ url: string }>} janelas
 * @param {string} link caminho relativo do aviso (ex.: "/os/123")
 * @param {string} origem `self.location.origin`
 * @returns {{ acao: "focar" | "focar-e-navegar" | "abrir", indice: number }}
 */
function decidirClique(janelas, link, origem) {
    const alvo = new URL(link, origem).href;
    const doApp = [];

    for (let i = 0; i < janelas.length; i++) {
        let endereco;
        try {
            endereco = new URL(janelas[i].url);
        } catch {
            continue;
        }
        if (endereco.origin !== origem) continue;
        if (endereco.href === alvo) return { acao: "focar", indice: i };
        doApp.push(i);
    }

    if (doApp.length === 0) return { acao: "abrir", indice: -1 };
    // A primeira aba do app: `matchAll` devolve as mais recentemente focadas primeiro, então esta é
    // a aba em que a pessoa estava — e é nela que ela espera a tela trocar.
    return { acao: "focar-e-navegar", indice: doApp[0] };
}

self.addEventListener("notificationclick", (evento) => {
    // Fechar primeiro: no Android o aviso fica na bandeja se o handler demorar, e a pessoa toca duas
    // vezes achando que não funcionou.
    evento.notification.close();
    const link = (evento.notification.data && evento.notification.data.link) || "/notificacoes";

    evento.waitUntil(
        (async () => {
            // `includeUncontrolled: true` porque a aba aberta ANTES deste worker assumir o controle
            // não aparece sem isso — e é justamente a aba que o pessoal da oficina deixa aberta o dia
            // inteiro.
            const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
            const decisao = decidirClique(janelas, link, self.location.origin);

            if (decisao.acao === "abrir") {
                await self.clients.openWindow(link);
                return;
            }

            const janela = janelas[decisao.indice];
            // A mensagem vai ANTES do `focus()`: assim a aba já está trocando de tela enquanto vem
            // para a frente, em vez de aparecer na tela velha e piscar para a nova.
            if (decisao.acao === "focar-e-navegar") janela.postMessage({ tipo: MENSAGEM_NAVEGAR, link });
            if (janela.focus) await janela.focus();
        })(),
    );
});

// Só para o teste (`sw.test.ts` carrega este arquivo e lê daqui). Em um worker de verdade isto é
// uma propriedade a mais no escopo global, sem efeito nenhum — e é o preço de testar o arquivo
// REAL em vez de uma cópia da lógica, que é justamente o tipo de teste que não pega defeito.
self.__swMareAuto = {
    VERSAO,
    NOME_DO_CACHE,
    PREFIXO_DO_CACHE,
    CASCA,
    PRE_CACHE,
    MENSAGEM_ATUALIZAR,
    MENSAGEM_NAVEGAR,
    AVISO_GENERICO,
    escolherEstrategia,
    lerCarga,
    decidirClique,
};
