// Sessão e contexto da suíte de responsividade: entra UMA vez pela API, guarda o `storageState`
// e descobre os ids que as rotas precisam.
//
// Entrar pela API e não pelo formulário é decisão de propósito: isto é teste de layout, não de
// login. Passar pelo formulário em cada um dos 20 testes custaria 20 navegações e transformaria
// qualquer mudança na tela de login em falha de responsividade.
//
// Os tokens vivem em `localStorage` (`src/lib/auth/session.ts`: `mare_token` e `mare_refresh`),
// não em cookie — por isso o `storageState` é montado na mão, com `origins`, em vez de sair de
// um `context.storageState()` depois de um login pelo navegador.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";

/** Credenciais do dono da oficina de demonstração (semeadas por `SeedData`). */
const EMAIL = process.env.RESPONSIVO_EMAIL ?? "rubens@mareauto.site";
const SENHA = process.env.RESPONSIVO_SENHA ?? "Rubens@123";

/**
 * Alvo da medição: o serviço `front` de `docker/docker-compose.local.yml`, que é construído a
 * partir DESTE repositório. Nginx sobre `vite build` — o mesmo artefato de produção, e não o
 * `vite dev`: no build o Tailwind faz purge, e classe montada por string dinâmica existe em dev
 * e SOME em produção. Medir no dev esconderia a classe de defeito que originou esta tarefa.
 *
 * NÃO é `http://mareauto.localhost`, e a primeira rodada desta suíte errou exatamente nisso.
 * Aquele endereço é servido pelo proxy `edge` para o container `mareauto-web`, construído de
 * `C:\Users\Sidney\mareauto-web` — o espelho de DEPLOY, sincronizado por repasse manual. Medir
 * ali é medir um artefato que ninguém editou: a imagem estava seis commits atrás, o cabeçalho
 * do deck do Radar ainda renderizava 60 px de altura (é `lg:hidden` nesta árvore desde
 * `8afacd0`) e nenhum dos `data-testid` novos existia. Conferido comparando os bundles
 * servidos: `radar-raiz`, `radar-palco` e `radar-acoes` aparecem em 8087 e não aparecem no edge.
 *
 * Antes de medir:
 *     docker compose -f docker/docker-compose.local.yml up -d --build front
 *
 * Sem isso mede-se a imagem anterior, que é a mesma armadilha com outro endereço.
 */
export const ALVO = (process.env.RESPONSIVO_URL ?? "http://localhost:8087").replace(/\/+$/, "");

/**
 * O MESMO alvo, pelo endereço que o Node alcança — e eles são diferentes de propósito.
 *
 * `mareauto.localhost` é servido pelo proxy `edge`, que escolhe o container pelo cabeçalho
 * `Host`. O navegador resolve qualquer `*.localhost` para 127.0.0.1 por regra própria (RFC 6761);
 * o DNS do Node NÃO faz isso e devolve `ENOTFOUND`. Ou seja: o Playwright navega sem problema e
 * o `globalSetup` quebraria na primeira chamada de login.
 *
 * A saída é falar com 127.0.0.1 mandando o `Host` na mão, que é o que o `curl` faz. Dá no mesmo
 * container, pela mesma rota do nginx.
 */
const PARA_NODE = (() => {
    if (process.env.RESPONSIVO_URL_NODE) return { base: process.env.RESPONSIVO_URL_NODE.replace(/\/+$/, ""), host: null as string | null };
    const url = new URL(ALVO);
    if (!url.hostname.endsWith(".localhost") || url.hostname === "localhost") return { base: ALVO, host: null as string | null };
    return { base: `${url.protocol}//127.0.0.1${url.port ? `:${url.port}` : ""}`, host: url.host };
})();

/**
 * Relógio congelado da medição. "Última visita há 9 meses" vira "há 10 meses" num dia qualquer,
 * o texto muda de largura e a suíte acusa defeito que não existe. Junto com o `timezoneId` da
 * configuração, é o que faz duas execuções em dias diferentes medirem a mesma coisa.
 */
export const DATA_FIXA = new Date("2026-12-13T14:00:00-03:00");

export const PASTA_DE_SAIDA = path.resolve(import.meta.dirname, "../../.responsivo");
export const ARQUIVO_DE_SESSAO = path.join(PASTA_DE_SAIDA, "estado-da-sessao.json");
export const ARQUIVO_DE_CONTEXTO = path.join(PASTA_DE_SAIDA, "contexto.json");

/** Ids descobertos na API. Nunca fixos no código: o banco é semeado e os ids v7 mudam a cada semeadura. */
export interface ContextoDasRotas {
    /** Uma OS qualquer, para `/os/{id}`. */
    osId: string | null;
    /** OS com orçamento, para `/os/{id}?aba=orcamento`. Cai na `osId` quando não houver melhor. */
    osComOrcamentoId: string | null;
    /** Número da OS escolhida, só para o relatório dizer de qual OS se trata. */
    osNumero: number | null;
    colhidoEm: string;
}

interface RespostaDeLogin {
    accessToken?: string;
    refreshToken?: string;
}

interface OsDaLista {
    id: string;
    numero: number;
    status: string;
    temOrcamentoPendente?: boolean;
}

interface Resposta {
    status: number;
    corpo: string;
}

/**
 * Requisição pelo endereço que o Node alcança, com o `Host` do alvo quando preciso.
 *
 * `node:http` e NÃO `fetch`: `Host` é cabeçalho PROIBIDO na especificação do fetch, e o undici
 * o descarta em silêncio — o pedido chega no proxy sem Host, cai no servidor padrão e volta o
 * HTML de outro produto. Foi medido: o login respondia `<!doctype html>`.
 */
function pedirBruto(caminho: string, opcoes: { metodo?: string; corpo?: string; cabecalhos?: Record<string, string> } = {}): Promise<Resposta> {
    const url = new URL(`${PARA_NODE.base}${caminho}`);
    const cabecalhos: Record<string, string> = { ...opcoes.cabecalhos };
    if (PARA_NODE.host) cabecalhos.Host = PARA_NODE.host;
    if (opcoes.corpo) {
        cabecalhos["Content-Type"] = "application/json";
        cabecalhos["Content-Length"] = String(Buffer.byteLength(opcoes.corpo));
    }

    return new Promise<Resposta>((resolver, rejeitar) => {
        const pedido = http.request(
            { hostname: url.hostname, port: url.port || 80, path: `${url.pathname}${url.search}`, method: opcoes.metodo ?? "GET", headers: cabecalhos },
            (resposta) => {
                let corpo = "";
                resposta.setEncoding("utf8");
                resposta.on("data", (parte: string) => (corpo += parte));
                resposta.on("end", () => resolver({ status: resposta.statusCode ?? 0, corpo }));
            },
        );
        pedido.on("error", rejeitar);
        if (opcoes.corpo) pedido.write(opcoes.corpo);
        pedido.end();
    });
}

async function pedir<T>(caminho: string, opcoes: Parameters<typeof pedirBruto>[1] = {}): Promise<T> {
    const resposta = await pedirBruto(caminho, opcoes);
    if (resposta.status < 200 || resposta.status >= 300) {
        throw new Error(`${opcoes.metodo ?? "GET"} ${caminho} respondeu ${resposta.status}. Corpo: ${resposta.corpo.slice(0, 300)}`);
    }
    return JSON.parse(resposta.corpo) as T;
}

/** Confere que a pilha está no ar ANTES de tudo. Sem isso o erro aparece como 20 timeouts. */
export async function conferirAlvo(): Promise<void> {
    const resposta = await pedirBruto("/api/health").catch((erro: unknown) => {
        throw new Error(`A pilha local não respondeu em ${ALVO} (via ${PARA_NODE.base}). Suba a pilha e tente de novo. Erro: ${String(erro)}`);
    });
    if (resposta.status !== 200) throw new Error(`${ALVO}/api/health respondeu ${resposta.status}. A pilha está no ar?`);
}

/**
 * O que está NO AR é o código DESTA árvore de trabalho?
 *
 * Esta guarda existe porque a 1ª rodada mediu, por quase um dia, o build de outro repositório
 * — seis commits atrás — e nada no resultado denunciava isso: as telas montavam, os dados
 * vinham, os defeitos pareciam plausíveis. Medir artefato velho não dá erro, dá números errados
 * com cara de certos, e quem conserta vai atrás de defeito que já não existe.
 *
 * O marcador são os `data-testid` literais da árvore: são baratos de achar nos dois lados e
 * mudam justamente quando alguém mexe no front. Se a árvore tem um que o bundle servido não
 * tem, o alvo está atrasado — e a mensagem diz o comando que resolve.
 */
export async function conferirQueOAlvoEADaArvore(): Promise<void> {
    const html = await pedirBruto("/");
    const scripts = [...html.corpo.matchAll(/src="\/?(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
    if (scripts.length === 0) {
        console.warn("[responsivo] não achei o bundle na página do alvo; pulando a conferência de artefato.");
        return;
    }

    let servido = "";
    for (const script of scripts) servido += (await pedirBruto(`/${script}`)).corpo;

    const raizDoFront = path.resolve(import.meta.dirname, "../../src");
    const naArvore = new Set<string>();
    const varrer = async (pasta: string): Promise<void> => {
        for (const entrada of await readdir(pasta, { withFileTypes: true })) {
            const caminho = path.join(pasta, entrada.name);
            if (entrada.isDirectory()) await varrer(caminho);
            // Arquivo de teste não entra no bundle: os `data-testid` que ele cita são do código,
            // e procurá-los aqui só duplicaria o que já vem do .tsx de verdade.
            else if (entrada.name.endsWith(".tsx") && !entrada.name.includes(".test.")) {
                const fonte = await readFile(caminho, "utf8");
                for (const achado of fonte.matchAll(/data-testid="([^"{}]+)"/g)) naArvore.add(achado[1]);
            }
        }
    };
    await varrer(raizDoFront);

    const faltando = [...naArvore].filter((testid) => !servido.includes(testid)).sort();
    if (faltando.length > 0) {
        throw new Error(
            `O ALVO ESTÁ ATRASADO em relação à árvore de trabalho: ${ALVO} não serve ${faltando.length} marcador(es) que existem em src/frontend/src — ${faltando.join(", ")}.\n` +
                `Medir assim produz números de um código que ninguém editou. Reconstrua o alvo e rode de novo:\n` +
                `    docker compose -f docker/docker-compose.local.yml up -d --build front`,
        );
    }
    console.log(`[responsivo] alvo confere com a árvore (${naArvore.size} marcadores).`);
}

export async function entrar(): Promise<{ accessToken: string; refreshToken: string }> {
    const dados = await pedir<RespostaDeLogin>("/api/auth/login", { metodo: "POST", corpo: JSON.stringify({ email: EMAIL, senha: SENHA }) });
    if (!dados.accessToken) throw new Error(`O login de ${EMAIL} não devolveu accessToken.`);
    return { accessToken: dados.accessToken, refreshToken: dados.refreshToken ?? "" };
}

/**
 * Descobre os ids pela API. Prefere, para a aba de orçamento, uma OS que tenha orçamento de
 * verdade — abrir a aba numa OS sem itens mediria o estado vazio, que não é o caso de risco
 * (`quote-table.tsx` com `min-w-[56rem]` = 896 px só existe quando há linhas).
 */
export async function descobrirContexto(accessToken: string): Promise<ContextoDasRotas> {
    const autorizacao = { Authorization: `Bearer ${accessToken}` };
    const lista = await pedir<{ items: OsDaLista[] }>("/api/os?pageSize=50", { cabecalhos: autorizacao }).catch(() => ({ items: [] as OsDaLista[] }));
    const itens = lista.items ?? [];

    const comOrcamento = itens.find((os) => os.status === "QuoteSent" || os.temOrcamentoPendente === true);
    const escolhida = comOrcamento ?? itens[0] ?? null;

    return {
        osId: escolhida?.id ?? null,
        osComOrcamentoId: comOrcamento?.id ?? escolhida?.id ?? null,
        osNumero: escolhida?.numero ?? null,
        colhidoEm: new Date().toISOString(),
    };
}

/**
 * `storageState` montado na mão. O formato é o que o Playwright espera em
 * `use.storageState`: cookies (nenhum, a API é por Bearer) e `origins[].localStorage`.
 */
async function gravarEstadoDaSessao(tokens: { accessToken: string; refreshToken: string }): Promise<void> {
    const estado = {
        cookies: [],
        origins: [
            {
                origin: ALVO,
                localStorage: [
                    { name: "mare_token", value: tokens.accessToken },
                    { name: "mare_refresh", value: tokens.refreshToken },
                    // Tema claro fixo: medir no claro e no escuro são duas medições, e a segunda
                    // não foi pedida. Sem fixar, o tema sai de `prefers-color-scheme` do runner.
                    { name: "ui-theme", value: "light" },
                ],
            },
        ],
    };
    await writeFile(ARQUIVO_DE_SESSAO, JSON.stringify(estado, null, 2), "utf8");
}

/** `globalSetup` do Playwright: confere a pilha, entra, descobre os ids e grava os dois arquivos. */
export default async function prepararSessao(): Promise<void> {
    await mkdir(PASTA_DE_SAIDA, { recursive: true });
    await conferirAlvo();
    await conferirQueOAlvoEADaArvore();

    const tokens = await entrar();
    await gravarEstadoDaSessao(tokens);

    const contexto = await descobrirContexto(tokens.accessToken);
    await writeFile(ARQUIVO_DE_CONTEXTO, JSON.stringify(contexto, null, 2), "utf8");

    console.log(`[responsivo] alvo ${ALVO} · sessão de ${EMAIL} gravada · OS #${contexto.osNumero ?? "?"} (${contexto.osId ?? "nenhuma"})`);
}
