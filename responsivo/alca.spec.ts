// A ALÇA DO DECK NÃO PODE ANDAR QUANDO A DICA SOME.
//
// Relato do dono, 13/12/2026, sobre `/radar` no celular: *"quando desce para a segunda opção, a
// barrinha central pequena desce e fica no meio da tela, acho que por causa do 'deslize', que
// some"*. O diagnóstico dele estava certo, e a causa é de uma linha:
//
//     <div className="absolute inset-x-0 -bottom-6 flex flex-col items-center gap-0.5">
//         <span className="h-1 w-10 rounded-full bg-radar opacity-70" />   ← a alça
//         {ativo === 0 && <span>↑ deslize</span>}                          ← a dica, que some
//     </div>
//
// A caixa é ancorada pelo RODAPÉ (`-bottom-6`) e o conteúdo flui de cima para baixo. Com a dica
// dentro, a caixa é alta e o topo dela sobe — a alça fica junto do cabeçalho. No segundo cartão a
// dica desmonta, a caixa encolhe, o rodapé continua pregado no mesmo lugar e a ALÇA DESCE a altura
// inteira da dica, indo parar sobre o cartão.
//
// Este arquivo mede a alça no primeiro e no segundo cartão e exige o mesmo lugar. A dica pode
// aparecer e sumir à vontade; o que ela não pode é mover a alça.
import { expect, test } from "@playwright/test";
import { abrirRadar } from "./auxiliares/radar";

const CELULAR_ALTO = { width: 390, height: 844 };
const CELULAR_CURTO = { width: 390, height: 640 };

/** `getBoundingClientRect` devolve fracionário; 1 px de arredondamento não é defeito. */
const FOLGA = 1;

/**
 * A alça. Por `data-testid` e não por classe: a página tem DOIS `<header>` (o da tela e o do
 * cartão), e um seletor de classe dependeria da ordem no DOM para desempatar.
 */
const ALCA = "[data-testid=radar-alca]";

function umaVezSo() {
    if (test.info().project.name === "recepcao-1280") test.skip(true, "a alça é `lg:hidden`; roda no projeto do celular");
}

/** Topo da alça, arredondado. `null` quando ela não está na tela. */
async function topoDaAlca(page: import("@playwright/test").Page): Promise<number | null> {
    const caixa = await page.locator(ALCA).first().boundingBox();
    return caixa ? Math.round(caixa.y) : null;
}

/** Rola o deck para o cartão seguinte e espera a dica desmontar. */
async function irParaOSegundoCartao(page: import("@playwright/test").Page) {
    await page.locator("[data-testid=radar-deck]").evaluate((el) => el.scrollBy({ top: el.clientHeight, behavior: "instant" }));
    await expect(page.getByText("deslize", { exact: true })).toHaveCount(0, { timeout: 10_000 });
    // O encaixe (`snap-mandatory`) acomoda depois do scroll; medir no meio mede o meio.
    await page.waitForTimeout(400);
}

for (const tamanho of [CELULAR_ALTO, CELULAR_CURTO]) {
    test(`${tamanho.width}×${tamanho.height} · a alça fica parada quando a dica "deslize" some`, async ({ page }) => {
        umaVezSo();
        await abrirRadar(page, tamanho, "reduce");

        const antes = await topoDaAlca(page);
        expect(antes, "a alça não foi encontrada no primeiro cartão — as classes `rounded-full bg-radar` saíram do lugar?").not.toBeNull();
        await expect(page.getByText("deslize", { exact: true }), "a dica tem de existir no PRIMEIRO cartão").toHaveCount(1);

        await irParaOSegundoCartao(page);

        const depois = await topoDaAlca(page);
        expect(depois, "a alça sumiu no segundo cartão — ela é permanente, só a dica some").not.toBeNull();

        expect(
            Math.abs(depois! - antes!),
            `a alça ANDOU ${Math.abs(depois! - antes!)} px ao trocar de cartão (de ${antes} para ${depois}). ` +
                "A caixa da alça está ancorada pelo rodapé e a dica desmontando encolhe a caixa: " +
                "a dica precisa sair do fluxo, ou a alça precisa ser ancorada pelo próprio topo.",
        ).toBeLessThanOrEqual(FOLGA);
    });
}
