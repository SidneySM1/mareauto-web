// O esmaecer do rodapé de ações do deck.
//
// O dono pediu em 15/12/2026: "ao deslizar para cima ter um esmaecer nos botões de ação, fazendo
// eles desaparecer, e voltar quando rolar de volta, para não ter risco de miss click e ficar bem
// bonito a passagem".
//
// A razão é concreta: no celular o rodapé fica colado na base do cartão e, durante a rolagem,
// passa debaixo do polegar que acabou de empurrar — e o Match manda mensagem para um cliente de
// verdade. A curva foi extraída numa função pura para poder ser medida aqui, no Node sem DOM.
import { describe, expect, it } from "vitest";
import { opacidadeDoRodape } from "./reels-deck";

describe("opacidadeDoRodape", () => {
    it("cartão inteiro à vista: rodapé cheio", () => {
        expect(opacidadeDoRodape(1)).toBe(1);
    });

    it("some por completo na metade, bem antes de confundir", () => {
        expect(opacidadeDoRodape(0.5)).toBe(0);
        expect(opacidadeDoRodape(0.2)).toBe(0);
        expect(opacidadeDoRodape(0)).toBe(0);
    });

    it("não começa a apagar enquanto o cartão está confortavelmente na tela", () => {
        // Acima de 85% a pessoa ainda está LENDO o cartão; apagar ali seria o botão fugindo da mão.
        expect(opacidadeDoRodape(0.95)).toBe(1);
        expect(opacidadeDoRodape(0.85)).toBe(1);
    });

    it("entre 85% e 50% desce de forma contínua", () => {
        const meio = opacidadeDoRodape(0.675);

        expect(meio).toBeGreaterThan(0);
        expect(meio).toBeLessThan(1);
        expect(meio).toBeCloseTo(0.5, 2);
    });

    it("é monótona: rolar mais nunca deixa o botão MAIS visível", () => {
        let anterior = -1;
        for (let r = 0; r <= 1.0001; r += 0.05) {
            const v = opacidadeDoRodape(r);
            expect(v).toBeGreaterThanOrEqual(anterior);
            anterior = v;
        }
    });

    it("volta sozinha ao rolar de volta — é função da posição, sem memória", () => {
        expect(opacidadeDoRodape(0.3)).toBe(0);
        expect(opacidadeDoRodape(1)).toBe(1);
        expect(opacidadeDoRodape(0.3)).toBe(0);
    });

    it("valor fora da faixa ou inválido não apaga o rodapé por engano", () => {
        // `intersectionRatio` deveria ficar em [0,1]; se um navegador devolver outra coisa, o
        // certo é o botão APARECER. Sumir calado é o defeito que esta tela não pode ter.
        expect(opacidadeDoRodape(1.4)).toBe(1);
        expect(opacidadeDoRodape(Number.NaN)).toBe(1);
        expect(opacidadeDoRodape(Number.POSITIVE_INFINITY)).toBe(1);
        expect(opacidadeDoRodape(-3)).toBe(0);
    });
});
