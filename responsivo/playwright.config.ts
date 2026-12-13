// Configuração da suíte de responsividade.
//
// Duas larguras, dois projetos: 390×844 (o celular do pátio) e 1280×800 (o PC da recepção). São
// as duas que `docs/TELAS.md:3` documenta por tela e que `docs/REQUISITOS.md:433` (NF-02) exige.
import { defineConfig, devices } from "@playwright/test";
import { ALVO, ARQUIVO_DE_SESSAO } from "./auxiliares/sessao";

/**
 * `channel` e não o Chromium que o Playwright baixa — isto foi MEDIDO nesta máquina.
 *
 * O Smart App Control do Windows 11 recusa executar binário novo e não assinado, e o Chromium
 * baixado para `%LOCALAPPDATA%\ms-playwright` cai exatamente nessa categoria: o `launch` morre
 * com `spawn UNKNOWN`, sem mensagem que explique. É o mesmo motivo que obriga o backend a
 * compilar em Docker. O Chrome e o Edge instalados são assinados e sobem — foram os dois
 * testados antes de escrever esta linha. Nunca desligue o Smart App Control para contornar.
 *
 * Instale com `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` para não baixar um navegador inútil.
 */
const CANAL = process.env.CANAL ?? "chrome";

export default defineConfig({
    testDir: ".",
    // Só os `.spec.ts` são do Playwright. Os `.test.ts` (as regras de `medidas.ts`) são do
    // Vitest, rodam em Node sem navegador e entram no `npm test` normal.
    testMatch: "**/*.spec.ts",

    globalSetup: "./auxiliares/sessao.ts",
    globalTeardown: "./auxiliares/relatorio.ts",

    // Medir é mais lento que afirmar texto: cada rota carrega a página de verdade e varre a
    // árvore inteira. 60 s por teste cobre a rota mais pesada com folga.
    timeout: 60_000,
    expect: { timeout: 10_000 },

    // Sem retry: medida de geometria que muda entre tentativas não é medida, é sorte. Se uma
    // rota falha de forma intermitente, isso é informação — e tem de aparecer.
    retries: 0,

    /**
     * UM worker, e isto NÃO é folclore de "paralelismo dá flaky" — é incompatibilidade medida
     * com o backend, e quem vier depois vai querer paralelizar de novo.
     *
     * `AuthEndpoints.cs:96-100` ROTACIONA e REVOGA o refresh token a cada uso. Todos os workers
     * partem do mesmo `estado-da-sessao.json`, então o segundo contexto que renova derruba o
     * token do primeiro. Some-se `RateLimit:AuthPerMinute = 10` contra 20 contextos e a sessão
     * morre no meio da execução.
     *
     * O estrago não foi teste vermelho: foi teste VERDE. Com `workers: 2`, sete rotas em 1280
     * px foram puladas como "tela vazia" e três mediram a TELA DE LOGIN — 24 elementos, nenhum
     * defeito, tudo verde. Verde falso é o pior defeito possível numa trava, porque desliga a
     * desconfiança de quem lê. Com um worker a sessão sobrevive e os vermelhos voltam idênticos.
     *
     * Para paralelizar de verdade é preciso um login POR WORKER (um `storageState` por índice de
     * worker), e aí o limite de 10 logins por minuto passa a ser o teto. Enquanto isso não
     * existir, um worker. As duas guardas do `responsivo.spec.ts` (coleta plausível e URL que
     * não é `/login`) ficam de pé de qualquer jeito: elas é que impedem o verde falso de voltar.
     */
    workers: 1,
    fullyParallel: false,

    reporter: [["list"], ["html", { outputFolder: "../.responsivo/playwright-html", open: "never" }]],
    outputDir: "../.responsivo/playwright",

    use: {
        baseURL: ALVO,
        // A sessão entra pela API no globalSetup; aqui só se reaproveita o estado.
        storageState: ARQUIVO_DE_SESSAO,
        locale: "pt-BR",
        timezoneId: "America/Sao_Paulo",
        // O PWA registra `/sw.js` no `main.tsx`, e o service worker entra na frente de qualquer
        // interceptação e de qualquer cache — inclusive servindo uma versão antiga da tela.
        serviceWorkers: "block",
        /**
         * `no-preference`, e NÃO `reduce` — o padrão estava medindo a tela da minoria.
         *
         * `prefers-reduced-motion` não é só enfeite nesta base: o Radar TROCA DE CAMINHO DE
         * CÓDIGO com ele, servindo `min-h-full` com botões Anterior/Próxima dentro do item em
         * vez do deck que desliza. Com `reduce` fixo, a suite media esse caminho em todas as
         * execuções e NUNCA media o que a maioria das pessoas vê.
         *
         * O que motivou o `reduce` era outra coisa — animação em curso move retângulo, e medir
         * no meio de um fade-in dá número aleatório. Só que isso se resolve congelando a
         * animação (ver `CSS_SEM_MOVIMENTO` no spec), sem MENTIR para o app sobre a preferência
         * de quem está usando. Uma coisa é o medidor ficar quieto; outra é trocar o layout.
         *
         * Para medir o caminho reduzido de propósito: `MOVIMENTO=reduzido npm run responsivo`.
         */
        reducedMotion: process.env.MOVIMENTO === "reduzido" ? "reduce" : "no-preference",
        screenshot: "off",
        trace: "retain-on-failure",
        launchOptions: { channel: CANAL },
    },

    projects: [
        {
            name: "celular-390",
            use: { ...devices["Desktop Chrome"], channel: CANAL, viewport: { width: 390, height: 844 }, isMobile: false, hasTouch: true },
        },
        {
            name: "recepcao-1280",
            use: { ...devices["Desktop Chrome"], channel: CANAL, viewport: { width: 1280, height: 800 } },
        },
    ],
});
