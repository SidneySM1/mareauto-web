// GEOMETRIA DO /radar — a rota que originou o fluxo de responsividade.
//
// O dono abriu `/radar` no celular e disse que "alguma coisa deixou a responsividade ruim". O
// plano chutou um culpado (`h-dvh` na raiz da página); a varredura de classe não provou nem
// refutou. Este arquivo encerra a discussão com número.
//
// ── O QUE FOI MEDIDO AQUI, EM 13/12/2026 ─────────────────────────────────────────────────────
//
// 1. O `h-dvh` da raiz NÃO era o defeito — é o que sustenta a tela. Trocado por `h-full` e
//    medido: o `<main>` do layout é `flex-1` numa coluna `min-h-dvh` e não oferece altura
//    definida, então a porcentagem cai em `auto` na cadeia inteira. Cada cartão foi de 733 para
//    6774 px, a foto para 2710, e o deck parou de rolar por dentro — a tela virou uma coluna de
//    67 mil px. Revertido.
//
// 2. O DEFEITO ERA O CARTÃO, e ele é mais grave que diferença de altura: a caixa entre o item do
//    deck e o `<article>` era `w-full` sem altura, então o `h-full` do cartão caía em `auto` e o
//    cartão media o próprio conteúdo. Medidos os 10 cartões da fila em 390 px: 544, 604, 611,
//    619, 624, 639, 650, 653, 694 e 733 px — dez alturas diferentes, porque a foto (`h-2/5`)
//    caía em `auto` junto e assumia a proporção do arquivo (193 a 382 px). Num celular de 640 px
//    de altura o item do deck tem 580, e OITO dos dez cartões passavam disso: o rodapé de
//    Pular/Match do primeiro terminava em 716 contra uma tela de 640 — 76 px abaixo da dobra, e
//    o `snap-mandatory` não deixa parar no meio para alcançá-lo. O mecânico não perdia altura:
//    perdia o botão.
//
// ── OS LIMITES DESTA MEDIÇÃO, DECLARADOS ─────────────────────────────────────────────────────
//
// · `env(safe-area-inset-*)` é 0 no Chromium de mesa. O rodapé do cartão usa
//   `pb-[max(0.75rem,env(safe-area-inset-bottom))]`, e num iPhone com barra de gestos isso vira
//   ~34 px em vez de 12 — ou seja, 22 px a MAIS de rodapé do que o medido aqui. O mesmo vale
//   para o `pt-[max(0.5rem,env(safe-area-inset-top))]` do cabeçalho. Quem medir num aparelho de
//   verdade vai achar número maior; a folga desta suíte não cobre isso.
// · A BARRA DE ENDEREÇO DINÂMICA não existe aqui: o Playwright não a emula, e é ela que muda o
//   valor de `dvh` enquanto a pessoa rola. A tela curta de 390×640 é o que esta suíte tem de
//   mais próximo do celular com a barra aberta — é uma APROXIMAÇÃO, não a coisa.
// · Chromium não é WebKit. `dvh`, `snap-mandatory` e `scrollIntoView` têm implementação própria
//   no Safari do iPhone, que é onde o dono olhou. Nada aqui prova o iOS.
import { expect, test } from "@playwright/test";
import { DATA_FIXA } from "./auxiliares/sessao";

/** Mínimo de alvo de toque do projeto (`docs/CONTEXTO.md` §5.3). */
const ALVO_MINIMO = 44;

/** Folga de 1 px: `getBoundingClientRect` devolve fracionário e o arredondamento não é defeito. */
const FOLGA = 1;

const CELULAR_ALTO = { width: 390, height: 844 };
/** A TELA CURTA. É o celular real com a barra de endereço aberta — o caso que ninguém mediu. */
const CELULAR_CURTO = { width: 390, height: 640 };
const RECEPCAO = { width: 1280, height: 800 };

/**
 * Este arquivo dirige as próprias larguras (precisa de três, e a configuração tem duas), então
 * roda uma vez só — no projeto do celular. Sem isto cada medição sairia em dobro.
 */
function umaVezSo() {
    if (test.info().project.name === "recepcao-1280") test.skip(true, "radar.spec.ts dirige as próprias larguras; roda no projeto do celular");
}

interface Caixa {
    topo: number;
    base: number;
    altura: number;
    largura: number;
    rolagem: number;
    visivel: number;
    scrollTop: number;
}

/** Colhe as caixas que interessam. Fica no navegador; quem julga são as asserções abaixo. */
const COLHER = `(() => {
    const caixa = (seletor) => {
        const e = document.querySelector(seletor);
        if (!e) return null;
        const r = e.getBoundingClientRect();
        return {
            topo: r.top, base: r.bottom, altura: r.height, largura: r.width,
            rolagem: e.scrollHeight, visivel: e.clientHeight, scrollTop: e.scrollTop,
        };
    };
    const raiz = document.documentElement;
    return {
        viewport: window.innerHeight,
        paginaRolagem: raiz.scrollHeight,
        paginaVisivel: raiz.clientHeight,
        paginaScrollTop: raiz.scrollTop,
        pagina: Math.round(window.scrollY),
        raiz: caixa('[data-testid=radar-raiz]'),
        palco: caixa('[data-testid=radar-palco]'),
        deck: caixa('[data-testid=radar-deck]'),
        cabecalho: caixa('header'),
        sair: caixa('[aria-label="Sair do Radar"]'),
        item: caixa('[data-indice="0"]'),
        cartoes: Array.from(document.querySelectorAll('article')).map((a) => {
            const r = a.getBoundingClientRect();
            const foto = a.firstElementChild.getBoundingClientRect();
            const acoes = a.querySelector('[data-testid=radar-acoes]');
            const ar = acoes ? acoes.getBoundingClientRect() : null;
            // A FATIA DESTE cartão, não a do primeiro: em movimento reduzido o item do deck é
            // \`min-h-full\` e cresce com o conteúdo, então cada um tem a sua altura.
            const fatia = a.closest('[data-indice]');
            return {
                altura: r.height, topo: r.top, base: r.bottom,
                fatia: fatia ? fatia.getBoundingClientRect().height : null,
                foto: foto.height,
                acoesTopo: ar ? ar.top : null, acoesBase: ar ? ar.bottom : null,
            };
        }),
        alvos: Array.from(document.querySelectorAll('article button, article [role=button]'))
            .filter((b) => b.getBoundingClientRect().width > 0 && b.getBoundingClientRect().height > 0)
            .map((b) => {
                const r = b.getBoundingClientRect();
                return {
                    rotulo: (b.getAttribute('aria-label') || b.textContent || '?').trim().slice(0, 40),
                    altura: Math.round(r.height), largura: Math.round(r.width),
                };
            }),
    };
})()`;

interface Colheita {
    viewport: number;
    paginaRolagem: number;
    paginaVisivel: number;
    paginaScrollTop: number;
    pagina: number;
    raiz: Caixa | null;
    palco: Caixa | null;
    deck: Caixa | null;
    cabecalho: Caixa | null;
    sair: Caixa | null;
    item: Caixa | null;
    cartoes: { altura: number; topo: number; base: number; fatia: number | null; foto: number; acoesTopo: number | null; acoesBase: number | null }[];
    alvos: { rotulo: string; altura: number; largura: number }[];
}

/**
 * Abre `/radar` num tamanho e com uma preferência de movimento, e espera a tela ASSENTAR.
 *
 * `reducedMotion` é explícito em cada chamada de propósito: a configuração da suíte fixa
 * `reduce` para todo mundo (animação em curso move retângulo e estraga medida), e com isso o
 * deck do Radar NUNCA tinha sido medido no layout que o mecânico vê — em movimento reduzido o
 * item do deck é `min-h-full` e ganha botões Anterior/Próxima por dentro. São dois layouts
 * diferentes, e os dois precisam de medida.
 */
async function abrirRadar(
    page: import("@playwright/test").Page,
    tamanho: { width: number; height: number },
    movimento: "reduce" | "no-preference",
    fotos: "stub" | "reais" = "stub",
) {
    if (fotos === "stub") await stubDeImagens(page);
    await page.emulateMedia({ reducedMotion: movimento });
    await page.setViewportSize(tamanho);
    await page.clock.setFixedTime(DATA_FIXA);
    await page.goto("/radar", { waitUntil: "domcontentloaded" });
    await expect(
        page.locator("[data-testid=radar-deck]"),
        "o deck não apareceu. Antes de caçar defeito de layout: a tela em branco também sai quando a API devolve 429 " +
            "(limitador global de 300 req/min em `LimiteDeRequisicoes.cs`) — confira `docker logs mare-auto-api | grep 429`.",
    ).toBeVisible({ timeout: 25_000 });
    await page.locator("article").first().waitFor({ state: "attached", timeout: 20_000 });
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await page.evaluate(() => document.fonts.ready);
    // A foto do cartão é o que decide a altura; medir antes de ela carregar mede outro cartão.
    await page.waitForTimeout(900);
}

const colher = (page: import("@playwright/test").Page) => page.evaluate(COLHER) as Promise<Colheita>;

/** PNG de 2×1 px, cinza. Proporção 2:1 para cair no mesmo tratamento de uma foto de carro
 *  (`object-cover`) e não no de logo quadrado (`object-contain`, abaixo de 1,2:1). */
const PNG_2x1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAC0lEQVR4nGM4AQYAEG8EsXsvZQ8AAAAASUVORK5CYII=", "base64");

/**
 * TROCA AS IMAGENS DO CARTÃO POR UM PNG DE 2×1 — e é por limite de requisição, não por estética.
 *
 * MEDIDO em 13/12/2026: a API tem limitador global de 300 requisições por minuto por usuário
 * (`LimiteDeRequisicoes.cs`, `RateLimit:ApiPerMinute`). Cada carga de `/radar` pede a foto e o
 * logo dos dez cartões da fila, ou seja ~30 requisições; este arquivo carrega a página 15 vezes.
 * Passado o teto, o 429 cai em `/api/auth/me` ou em `/api/radar/fila` e a tela nem monta — o
 * sintoma é "element(s) not found" esperando o deck, que parece defeito de layout e não é.
 *
 * Isto é SEGURO para medir geometria depois do conserto de 13/12: a altura da foto é 2/5 da
 * altura do cartão, que não depende mais do arquivo. E continua pegando a regressão: se o
 * `h-2/5` voltar a cair em `auto`, a foto desaba para o piso de `min-h-45` (180 px) e a conta
 * dos 2/5 falha de qualquer jeito. O teste do cartão em 390×640 roda com as FOTOS REAIS, de
 * propósito, para provar que o arquivo não manda mais na altura.
 */
async function stubDeImagens(page: import("@playwright/test").Page) {
    const responder = (rota: import("@playwright/test").Route) => rota.fulfill({ status: 200, contentType: "image/png", body: PNG_2x1 });
    await page.route("**/api/vehicles/preview/imagem**", responder);
    await page.route("**/api/vehicles/brands/**", responder);
    await page.route("**/api/arquivos/**", responder);
}

/** Quanto o deck passa do espaço que tem. Zero é o único valor aceitável. */
function transbordo(m: Colheita): number {
    const deck = m.deck!;
    const palco = m.palco!;
    return Math.round(Math.max(deck.altura - palco.altura, deck.base - m.paginaVisivel, (m.raiz?.rolagem ?? 0) - (m.raiz?.visivel ?? 0), 0));
}

test.describe("radar · o deck cabe no palco", () => {
    for (const tamanho of [CELULAR_ALTO, CELULAR_CURTO, RECEPCAO]) {
        test(`${tamanho.width}×${tamanho.height}`, async ({ page }) => {
            umaVezSo();
            await abrirRadar(page, tamanho, "no-preference");
            const m = await colher(page);

            expect(m.raiz, "a raiz do Radar não foi encontrada — `data-testid=radar-raiz` saiu do lugar?").not.toBeNull();
            expect(m.palco, "o palco do deck não foi encontrado — `data-testid=radar-palco` saiu do lugar?").not.toBeNull();
            expect(m.deck, "o deck não foi encontrado").not.toBeNull();

            expect(
                m.deck!.altura,
                `o deck tem ${Math.round(m.deck!.altura)} px num palco de ${Math.round(m.palco!.altura)} px — ele divide a coluna com o cabeçalho e os banners, não ocupa a tela`,
            ).toBeLessThanOrEqual(m.palco!.altura + FOLGA);

            expect(
                m.deck!.base,
                `o deck termina em ${Math.round(m.deck!.base)} px numa tela de ${m.paginaVisivel} px — ${Math.round(m.deck!.base - m.paginaVisivel)} px abaixo da dobra`,
            ).toBeLessThanOrEqual(m.paginaVisivel + FOLGA);

            // A raiz é `overflow-hidden`, e `overflow:hidden` NÃO impede rolagem por programa:
            // se ela tem mais conteúdo do que mostra, o navegador rola isso sozinho ao trazer um
            // cartão para a vista — e o cabeçalho vai embora sem barra de rolagem e sem erro.
            expect(
                m.raiz!.rolagem,
                `a raiz guarda ${m.raiz!.rolagem} px e mostra ${m.raiz!.visivel} — sobram ${m.raiz!.rolagem - m.raiz!.visivel} px que o navegador pode rolar por programa, levando o cabeçalho com eles`,
            ).toBeLessThanOrEqual(m.raiz!.visivel + FOLGA);
        });
    }
});

test.describe("radar · o cartão cabe na fatia que recebe", () => {
    // O defeito que estava no ar. Em 390×640 oito dos dez cartões eram mais altos que o item do
    // deck e jogavam o rodapé de Pular/Match abaixo da dobra, onde o encaixe não deixa chegar.
    for (const tamanho of [CELULAR_ALTO, CELULAR_CURTO]) {
        test(`${tamanho.width}×${tamanho.height} · o rodapé de ações fica na tela`, async ({ page }) => {
            umaVezSo();
            // A TELA CURTA RODA COM AS FOTOS REAIS: era o arquivo que mandava na altura do
            // cartão, e é aqui que se prova que não manda mais.
            await abrirRadar(page, tamanho, "no-preference", tamanho === CELULAR_CURTO ? "reais" : "stub");
            const m = await colher(page);

            expect(m.cartoes.length, "a fila veio vazia — sem cartão não há o que medir").toBeGreaterThan(0);
            const item = m.item!.altura;

            const altosDemais = m.cartoes
                .map((c, i) => ({ i, excesso: Math.round(c.altura - item) }))
                .filter(({ excesso }) => excesso > FOLGA);
            expect(
                altosDemais,
                `cartões mais altos que a fatia de ${Math.round(item)} px que o deck lhes dá: ${altosDemais.map(({ i, excesso }) => `#${i} +${excesso}px`).join(", ")}. ` +
                    `Alturas medidas: ${m.cartoes.map((c) => Math.round(c.altura)).join(", ")}. Dez alturas diferentes significam que o \`h-full\` do cartão caiu em \`auto\`.`,
            ).toHaveLength(0);

            const rodapesForaDaTela = m.cartoes
                .map((c, i) => ({ i, abaixo: Math.round((c.acoesBase ?? 0) - m.paginaVisivel) }))
                .filter(({ i, abaixo }) => abaixo > FOLGA && m.cartoes[i].topo < m.paginaVisivel && m.cartoes[i].base > 0);
            expect(
                rodapesForaDaTela,
                `rodapé de ações (Pular · Match · ⋮) abaixo da dobra em cartão visível: ${rodapesForaDaTela.map(({ i, abaixo }) => `#${i} ${abaixo}px`).join(", ")}. ` +
                    `Com \`snap-mandatory\` não se para no meio para alcançá-lo: o botão fica inacessível.`,
            ).toHaveLength(0);

            // A FOTO PROVA A CADEIA. `h-2/5` só resolve se o cartão tiver altura definida; se
            // cair em `auto`, a foto assume a proporção do arquivo e varia de carro para carro.
            const esperado = item * 0.4;
            for (const [i, c] of m.cartoes.entries()) {
                expect(
                    Math.abs(c.foto - esperado),
                    `a foto do cartão #${i} tem ${Math.round(c.foto)} px; 2/5 de ${Math.round(item)} px seriam ${Math.round(esperado)}. ` +
                        `Fora dessa conta, \`h-2/5\` caiu em \`auto\` e a altura veio da proporção do arquivo.`,
                ).toBeLessThanOrEqual(2);
            }
        });
    }
});

test.describe("radar · rolar não leva o cabeçalho embora", () => {
    // O defeito de 12/12/2026 (`4111bf0`): a raiz rolava por programa e o X de "Sair do Radar"
    // parava em −86 px. No celular esse X é a ÚNICA saída da tela (a rota é tela cheia).
    for (const tamanho of [CELULAR_ALTO, CELULAR_CURTO]) {
        test(`${tamanho.width}×${tamanho.height}`, async ({ page }) => {
            umaVezSo();
            await abrirRadar(page, tamanho, "no-preference");

            await page.locator("article").first().click({ position: { x: 8, y: 8 }, force: true }).catch(() => undefined);
            await page.keyboard.press("Escape").catch(() => undefined);
            await page.waitForTimeout(400);
            await page.keyboard.press("ArrowDown");
            await page.waitForTimeout(700);
            await page.keyboard.press("j");
            await page.waitForTimeout(700);

            // O foco num botão fundo da árvore é o gatilho do defeito antigo: o navegador traz o
            // elemento para a vista rolando TODO ancestral que tenha o que rolar, `overflow-hidden`
            // incluído.
            await page.evaluate(() => document.querySelector<HTMLElement>('[data-indice="3"] button')?.focus());
            await page.waitForTimeout(700);

            const m = await colher(page);

            expect(m.raiz!.scrollTop, `a raiz rolou ${m.raiz!.scrollTop} px por programa — é assim que o cabeçalho sai de vista`).toBe(0);
            expect(m.cabecalho!.topo, `o cabeçalho do Radar está em ${Math.round(m.cabecalho!.topo)} px`).toBeGreaterThanOrEqual(-FOLGA);
            expect(m.sair!.topo, `o X de "Sair do Radar" está em ${Math.round(m.sair!.topo)} px — no celular ele é a única saída da tela`).toBeGreaterThanOrEqual(0);
            expect(m.pagina, `a página rolou ${m.pagina} px; o Radar não deve rolar na vertical`).toBe(0);
        });
    }
});

test.describe("radar · prova por mutação", () => {
    // SE A RÉGUA NÃO ACUSA O DEFEITO INJETADO, ELA NÃO TEM DENTE — e isso é mais importante que o
    // defeito. Aqui se devolve ao deck o `h-dvh` que ele tinha em 12/12/2026 e se EXIGE transbordo.
    for (const tamanho of [CELULAR_ALTO, CELULAR_CURTO]) {
        test(`${tamanho.width}×${tamanho.height} · com h-dvh o medidor tem de acusar`, async ({ page }) => {
            umaVezSo();
            await abrirRadar(page, tamanho, "no-preference");

            const antes = transbordo(await colher(page));
            expect(antes, `com \`h-full\` o deck já transborda ${antes} px — a linha de base está errada antes da mutação`).toBe(0);

            await page.addStyleTag({ content: "[data-testid=radar-deck]{height:100dvh !important}" });
            await page.waitForTimeout(500);
            await page.evaluate(() => document.querySelector<HTMLElement>('[data-indice="2"] button')?.focus());
            await page.waitForTimeout(500);

            const depois = transbordo(await colher(page));
            console.log(`[radar] ${tamanho.width}×${tamanho.height}: com h-dvh, transbordo de ${depois} px; com h-full, ${antes} px.`);
            expect(
                depois,
                `com \`h-dvh\` no deck o medidor NÃO acusou transbordo (${depois} px). O defeito de 12/12/2026 passaria batido: a régua é que não tem dente.`,
            ).toBeGreaterThanOrEqual(1);
        });
    }

    // A MUTAÇÃO INVERSA: tira a altura da caixa que embrulha o cartão e recria EXATAMENTE o
    // código que estava no ar antes de 13/12/2026 (`w-full` sem altura). O medidor tem de acusar
    // o rodapé de ações abaixo da dobra — senão a trava do cartão também é decoração.
    test(`${CELULAR_CURTO.width}×${CELULAR_CURTO.height} · sem altura na caixa do cartão, o medidor tem de acusar`, async ({ page }) => {
        umaVezSo();
        await abrirRadar(page, CELULAR_CURTO, "no-preference");

        // "Fora da fatia" é a medida certa aqui, e não "fora da tela": só um cartão está na tela
        // por vez, e os outros nove estão legitimamente abaixo dela, à espera do encaixe.
        const foraDaFatia = (m: Colheita) => m.cartoes.filter((c) => c.altura - (c.fatia ?? c.altura) > FOLGA).length;

        const antes = await colher(page);
        expect(foraDaFatia(antes), "a linha de base já tem cartão maior que a fatia antes da mutação").toBe(0);

        await page.addStyleTag({ content: "[data-indice] > div > div{height:auto !important}" });
        await page.waitForTimeout(600);

        const depois = await colher(page);
        const alturas = depois.cartoes.map((c) => Math.round(c.altura));
        const foraDepois = foraDaFatia(depois);
        console.log(
            `[radar] sem altura na caixa: alturas ${alturas.join(", ")} px numa fatia de ${Math.round(depois.item!.altura)} px; ` +
                `${foraDepois} de ${alturas.length} cartões maiores que a fatia, com o rodapé de ações para fora dela. Com altura: todos iguais à fatia, 0 fora.`,
        );
        expect(
            foraDepois,
            "sem altura na caixa do cartão o medidor NÃO acusou cartão fora da fatia — a régua do cartão não tem dente.",
        ).toBeGreaterThanOrEqual(1);
    });

    test(`${RECEPCAO.width}×${RECEPCAO.height} · aqui h-dvh é inofensivo, e isso é correto`, async ({ page }) => {
        umaVezSo();
        await abrirRadar(page, RECEPCAO, "no-preference");
        const antes = transbordo(await colher(page));
        await page.addStyleTag({ content: "[data-testid=radar-deck]{height:100dvh !important}" });
        await page.waitForTimeout(500);
        const depois = transbordo(await colher(page));

        // Acima de `lg` o cabeçalho do deck é `lg:hidden` e os banners não existem: o palco JÁ é a
        // tela inteira, então `100dvh` e "o que sobra" são o mesmo número. A mutação não tem o que
        // revelar aqui — e é por isso que a prova vale em 390 px, não nesta largura.
        console.log(`[radar] ${RECEPCAO.width}×${RECEPCAO.height}: com h-dvh, transbordo de ${depois} px; com h-full, ${antes} px (o palco já é a tela).`);
        expect(antes).toBe(0);
        expect(depois, "em 1280 px o palco já é a tela inteira; se h-dvh transborda aqui, alguma coisa voltou a dividir a coluna").toBe(0);
    });
});

test.describe("radar · alvos de toque do cartão", () => {
    test(`${CELULAR_ALTO.width}×${CELULAR_ALTO.height} · tudo que se toca tem ${ALVO_MINIMO} px`, async ({ page }) => {
        umaVezSo();
        await abrirRadar(page, CELULAR_ALTO, "no-preference");
        const m = await colher(page);

        // "Ver mais" media 58×20 e o chip "Ver de onde veio" 36 px de altura, repetidos nos dez
        // cartões: 30 dos defeitos que a primeira varredura achou no Radar eram estes três botões.
        const pequenos = m.alvos.filter((a) => a.altura < ALVO_MINIMO || a.largura < ALVO_MINIMO);
        expect(
            pequenos,
            `alvos abaixo de ${ALVO_MINIMO} px (CONTEXTO §5.3) no cartão: ${pequenos.map((a) => `"${a.rotulo}" ${a.largura}×${a.altura}`).join(" · ")}`,
        ).toHaveLength(0);
    });
});

test.describe("radar · movimento reduzido", () => {
    // Layout DIFERENTE: o encaixe sai, o item do deck vira `min-h-full` e os botões
    // Anterior/Próxima entram POR DENTRO do item. A configuração da suíte fixa `reduce` para todo
    // mundo, então era este o layout que estava sendo medido — e o outro, o que o mecânico vê,
    // nunca tinha sido.
    for (const tamanho of [CELULAR_ALTO, CELULAR_CURTO]) {
        test(`${tamanho.width}×${tamanho.height} · o rodapé continua alcançável`, async ({ page }) => {
            umaVezSo();
            await abrirRadar(page, tamanho, "reduce");
            const m = await colher(page);

            expect(m.deck!.base, `o deck termina ${Math.round(m.deck!.base - m.paginaVisivel)} px abaixo da dobra`).toBeLessThanOrEqual(m.paginaVisivel + FOLGA);
            expect(m.pagina, "a página rolou; o Radar não deve rolar na vertical").toBe(0);

            // Sem encaixe o cartão pode ser mais alto que a tela — aqui isso é LEGÍTIMO, porque o
            // deck rola livre e o dedo alcança o rodapé. O que não pode é o item ficar menor que o
            // cartão: aí o rodapé some dentro de uma caixa que não rola.
            const cortados = m.cartoes.map((c, i) => ({ i, excesso: Math.round(c.altura - (c.fatia ?? c.altura)) })).filter(({ excesso }) => excesso > FOLGA);
            expect(cortados, `cartão maior que o item que o contém: ${cortados.map(({ i, excesso }) => `#${i} +${excesso}px`).join(", ")}`).toHaveLength(0);
            expect(m.deck!.rolagem, "o deck tem de rolar por dentro para o rodapé ser alcançável sem encaixe").toBeGreaterThan(m.deck!.visivel);
        });
    }
});

test.describe("radar · offline", () => {
    // O `OfflineBanner` é IRMÃO do `<main>` (`src/layouts/app-layout.tsx`), ou seja fica FORA do
    // `h-dvh` desta página: a coluna passa a medir 100dvh + a faixa, e o Radar inteiro desce.
    // Medido em 390×844: a faixa tem 76 px, a raiz desce para 76 e termina em 920 — o rodapé de
    // ações vai para 76 px abaixo da dobra.
    //
    // A correção está em `app-layout.tsx`, que não é deste conserto; e `h-full` aqui não serve
    // (medido: destrói a tela — ver o cabeçalho deste arquivo). O que esta trava garante é o que
    // importa para quem está no pátio sem sinal: o rodapé continua ALCANÇÁVEL, porque a página
    // ganha rolagem suficiente para trazê-lo de volta.
    test(`${CELULAR_CURTO.width}×${CELULAR_CURTO.height} · o rodapé continua alcançável com a faixa de offline`, async ({ page, context }) => {
        umaVezSo();
        await abrirRadar(page, CELULAR_CURTO, "no-preference");
        await context.setOffline(true);
        await page.waitForTimeout(2500);

        const m = await colher(page);
        const empurrao = Math.round((m.raiz?.topo ?? 0));
        test.info().annotations.push({ type: "medido", description: `a faixa de offline empurra o Radar ${empurrao} px para baixo` });

        if (empurrao <= FOLGA) {
            console.log("[radar] offline não empurrou o Radar — a faixa pode não ter aparecido nesta execução.");
            return;
        }

        const rolagemDisponivel = m.paginaRolagem - m.paginaVisivel;
        expect(
            rolagemDisponivel,
            `a faixa de offline empurrou o Radar ${empurrao} px, e a página só tem ${rolagemDisponivel} px de rolagem para devolver — o rodapé de ações fica inalcançável`,
        ).toBeGreaterThanOrEqual(empurrao - FOLGA);

        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(400);
        const depois = await colher(page);
        const visiveis = depois.cartoes.filter((c) => c.topo < depois.paginaVisivel && c.base > 0);
        for (const c of visiveis) {
            expect(
                Math.round(c.acoesBase ?? 0),
                `mesmo rolando a página até o fim, o rodapé de ações termina em ${Math.round(c.acoesBase ?? 0)} px numa tela de ${depois.paginaVisivel}`,
            ).toBeLessThanOrEqual(depois.paginaVisivel + FOLGA);
        }

        await context.setOffline(false);
    });
});

test.describe("radar · o alvo medido é o código do working tree", () => {
    // ISTO NÃO É TESTE DE LAYOUT, É SENTINELA DE ALVO — e ela existe porque a suíte estava
    // medindo outra coisa. `mareauto.localhost` é servido pelo proxy `edge` para o container
    // `mareauto-web`, que ninguém reconstrói: em 13/12/2026 ele tinha imagem de 12/12 17:26 e
    // NÃO continha os dois últimos commits do Radar. O cabeçalho do deck virou `lg:hidden` em
    // `8afacd0`; no alvo antigo ele ainda atravessava a tela do desktop. Se esta asserção falhar,
    // o alvo está velho — reconstrua o front (`docker compose -f docker/docker-compose.local.yml
    // up -d --build front`, que serve em :8087) e aponte `RESPONSIVO_URL` para ele.
    test("em 1280 px o cabeçalho do celular não existe na tela", async ({ page }) => {
        umaVezSo();
        await abrirRadar(page, RECEPCAO, "no-preference");
        const m = await colher(page);
        expect(
            Math.round(m.cabecalho?.altura ?? 0),
            "o cabeçalho `lg:hidden` do deck apareceu em 1280 px. Ou a classe saiu do header, ou o alvo medido é um build antigo (ver o comentário acima).",
        ).toBe(0);
    });
});
