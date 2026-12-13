// Testes DA COLHEITA, num navegador de verdade com DOM controlado.
//
// `medidas.test.ts` cobre as regras em Node, sem navegador. Só que os campos que as regras
// consomem são calculados em `coleta.ts`, DENTRO da página — e um campo calculado errado produz
// regra certa com resposta errada, que é pior que regra errada: parece medição.
//
// Aconteceu. `temAncestralPosicionadoAntesDoRolador` testava `overflow` antes de `position`, e o
// conserto canônico deste defeito é pôr `relative` NO PRÓPRIO rolador — ou seja, exatamente o
// caso em que os dois estão no mesmo elemento. A suíte continuou acusando escape numa tela já
// consertada, dizendo a quem consertou que o conserto não pegou. Nenhum teste de Node pegaria:
// não há DOM para o helper subir.
//
// Aqui a página é montada na mão com `setContent`, então cada caso é uma situação de CSS nomeada.
import { expect, test } from "@playwright/test";
import { coletarDoDom, TETO_DE_ELEMENTOS } from "./auxiliares/coleta";
import { escapouDoRolador } from "./auxiliares/medidas";

/** Monta a página, colhe e devolve o elemento marcado com `id="alvo"`. */
async function colher(page: import("@playwright/test").Page, corpo: string) {
    await page.setContent(`<!doctype html><html><body style="margin:0">${corpo}</body></html>`);
    const coleta = await page.evaluate(coletarDoDom, TETO_DE_ELEMENTOS);
    const alvo = coleta.elementos.find((e) => e.seletor.includes("#alvo") || e.seletor === "#alvo");
    expect(alvo, `nenhum elemento #alvo na colheita. Seletores: ${coleta.elementos.map((e) => e.seletor).join(" | ")}`).toBeDefined();
    return { alvo: alvo!, coleta };
}

test.describe("coleta · absoluto dentro de rolador", () => {
    test("o rolador que TAMBÉM é `relative` contém o absoluto — não há escape", async ({ page }) => {
        // O conserto canônico: `<div className="relative … overflow-x-auto">`. Em CSS, quem define
        // o bloco contêiner é a POSIÇÃO; se o mesmo elemento rola, o absoluto rola junto.
        const { alvo } = await colher(
            page,
            `<div style="position:relative;overflow-x:auto;width:200px">
                <div style="width:900px"><span id="alvo" style="position:absolute;left:880px">Ações</span></div>
             </div>`,
        );
        expect(alvo.posicao).toBe("absolute");
        expect(alvo.temAncestralPosicionadoAntesDoRolador).toBe(true);
        expect(escapouDoRolador(alvo)).toBe(false);
    });

    test("rolador SEM `relative` e sem ninguém posicionado acima — o absoluto escapa", async ({ page }) => {
        const { alvo } = await colher(
            page,
            `<div style="overflow-x:auto;width:200px">
                <div style="width:900px"><span id="alvo" style="position:absolute;left:880px">Ações</span></div>
             </div>`,
        );
        expect(alvo.temAncestralPosicionadoAntesDoRolador).toBe(false);
        expect(escapouDoRolador(alvo)).toBe(true);
    });

    test("`relative` em qualquer ancestral ANTES do rolador também contém", async ({ page }) => {
        const { alvo } = await colher(
            page,
            `<div style="overflow-x:auto;width:200px">
                <div style="position:relative;width:900px"><span id="alvo" style="position:absolute;left:880px">Ações</span></div>
             </div>`,
        );
        expect(alvo.temAncestralPosicionadoAntesDoRolador).toBe(true);
        expect(escapouDoRolador(alvo)).toBe(false);
    });

    test("sem rolador nenhum acima não há de que escapar", async ({ page }) => {
        const { alvo } = await colher(page, `<div style="width:900px"><span id="alvo" style="position:absolute;left:880px">Ações</span></div>`);
        expect(alvo.overflowDoAncestralX).toBeNull();
        expect(escapouDoRolador(alvo)).toBe(false);
    });
});

test.describe("coleta · sr-only", () => {
    test("é COLHIDO e marcado, não descartado — foi o descarte que cegou a régua", async ({ page }) => {
        const { alvo } = await colher(
            page,
            `<span id="alvo" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap">Ações</span>`,
        );
        expect(alvo.ehSrOnly).toBe(true);
    });

    test("conteúdo normal não é marcado como sr-only", async ({ page }) => {
        const { alvo } = await colher(page, `<p id="alvo">Orçamento enviado</p>`);
        expect(alvo.ehSrOnly).toBe(false);
    });
});

test.describe("coleta · isenções de rolagem", () => {
    test("`overflow-x: auto` acima vira `auto` no campo — conteúdo alcançável", async ({ page }) => {
        const { alvo } = await colher(page, `<div style="overflow-x:auto;width:100px"><div id="alvo" style="width:500px">largo</div></div>`);
        expect(alvo.overflowDoAncestralX).toBe("auto");
    });

    test("`overflow-x: hidden` acima vira `hidden` — conteúdo inalcançável", async ({ page }) => {
        const { alvo } = await colher(page, `<div style="overflow-x:hidden;width:100px"><div id="alvo" style="width:500px">largo</div></div>`);
        expect(alvo.overflowDoAncestralX).toBe("hidden");
    });

    test("para no PRIMEIRO que corta: um `hidden` dentro de um `auto` responde `hidden`", async ({ page }) => {
        const { alvo } = await colher(
            page,
            `<div style="overflow-x:auto;width:100px"><div style="overflow-x:hidden"><div id="alvo" style="width:500px">largo</div></div></div>`,
        );
        expect(alvo.overflowDoAncestralX).toBe("hidden");
    });
});

test.describe("coleta · alvo de toque ampliado", () => {
    test("o `<label>` em volta conta como alvo do mesmo toque", async ({ page }) => {
        const { alvo } = await colher(
            page,
            `<label style="box-sizing:border-box;display:block;width:200px;height:44px;padding:14px 0"><input id="alvo" type="checkbox" style="width:16px;height:16px;margin:0"></label>`,
        );
        expect(alvo.interativo).toBe(true);
        // O checkbox tem 16 px; o que o dedo acerta são os 44 px do rótulo em volta.
        expect(alvo.retangulo.altura).toBe(16);
        expect(alvo.alvoDeToqueEfetivo?.altura).toBe(44);
    });

    test("um pai maior que NÃO contém o elemento não é alvo do mesmo toque", async ({ page }) => {
        const { alvo } = await colher(
            page,
            `<div style="width:300px"><button id="alvo" style="width:20px;height:20px;padding:0;margin:0"></button><label style="display:inline-block;width:200px;height:44px"></label></div>`,
        );
        expect(alvo.alvoDeToqueEfetivo).toBeNull();
    });
});
