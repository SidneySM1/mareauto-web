// Auxiliares de medição do /radar, compartilhados pelos `.spec` que medem esta rota.
//
// `abrirRadar` e o stub de imagens nasceram dentro de `radar.spec.ts`. Saíram para cá quando um
// segundo arquivo (`alca.spec.ts`) precisou da mesma preparação: um `.spec` importando de outro
// `.spec` faz o Playwright carregar os testes do vizinho junto, e a duplicata do stub apodreceria
// no dia em que o limitador de requisições mudasse de valor.
import { expect } from "@playwright/test";
import { DATA_FIXA } from "./sessao";

export async function abrirRadar(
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
export async function stubDeImagens(page: import("@playwright/test").Page) {
    const responder = (rota: import("@playwright/test").Route) => rota.fulfill({ status: 200, contentType: "image/png", body: PNG_2x1 });
    await page.route("**/api/vehicles/preview/imagem**", responder);
    await page.route("**/api/vehicles/brands/**", responder);
    await page.route("**/api/arquivos/**", responder);
}
