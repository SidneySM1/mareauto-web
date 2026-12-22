// O que falta para a decisão sair — e em que ordem levar a pessoa até lá.
//
// O defeito que originou isto, em 15/12/2026: o dono abriu o orçamento no celular, tocou em
// "Aprovar selecionados" e, da tela dele, nada aconteceu. A validação tinha rodado e escrito
// "Marque a autorização para continuar" — no meio da página, acima da barra grudada no rodapé onde
// está o botão. Ele achou que o sistema estava quebrado; do lado da oficina o orçamento seguia
// "Enviado". É o pior desfecho possível: ninguém dos dois lados sabe.
//
// A decisão de PARA ONDE rolar foi extraída numa função pura para poder ser medida aqui, no Node
// sem DOM, como o resto da suíte.
import { describe, expect, it } from "vitest";
import { type EstadoDaDecisao, primeiroImpedimento } from "./os-orcamento";

const ok: EstadoDaDecisao = {
    nome: "Sidney Mota",
    aceite: true,
    segurancaSemConfirmar: false,
    recusaTotal: false,
    motivo: null,
};

describe("primeiroImpedimento", () => {
    it("sem impedimento nenhum, devolve null e a decisão é enviada", () => {
        expect(primeiroImpedimento(ok)).toBeNull();
    });

    it("o caso real: faltava só marcar a autorização", () => {
        expect(primeiroImpedimento({ ...ok, aceite: false })).toBe("aceite");
    });

    it("nome em branco ou curto demais para ser nome", () => {
        expect(primeiroImpedimento({ ...ok, nome: "" })).toBe("nome");
        expect(primeiroImpedimento({ ...ok, nome: "  " })).toBe("nome");
        expect(primeiroImpedimento({ ...ok, nome: "S" })).toBe("nome");
        expect(primeiroImpedimento({ ...ok, nome: "Zé" })).toBeNull();
    });

    it("recusar tudo exige motivo; com motivo, passa", () => {
        expect(primeiroImpedimento({ ...ok, recusaTotal: true })).toBe("motivo");
        expect(primeiroImpedimento({ ...ok, recusaTotal: true, motivo: "Preco" })).toBeNull();
    });

    it("motivo só é cobrado quando a recusa é TOTAL", () => {
        // Aprovar parte e deixar o resto não é recusa: ninguém precisa justificar nada.
        expect(primeiroImpedimento({ ...ok, recusaTotal: false, motivo: null })).toBeNull();
    });

    it("item de segurança sem confirmação vem antes de tudo", () => {
        // RN-17: recusar item de segurança exige confirmação explícita. É o impedimento mais ao
        // ALTO da página, e por isso o primeiro — a pessoa resolve descendo a partir dali.
        const tudoErrado: EstadoDaDecisao = {
            nome: "",
            aceite: false,
            segurancaSemConfirmar: true,
            recusaTotal: true,
            motivo: null,
        };
        expect(primeiroImpedimento(tudoErrado)).toBe("seguranca");
    });

    it("a ordem é a da página, de cima para baixo", () => {
        // Segurança (lista de itens) → motivo (chips) → nome → aceite. Resolver um revela o
        // próximo, sempre para BAIXO: a pessoa nunca é mandada de volta para cima.
        let estado: EstadoDaDecisao = {
            nome: "",
            aceite: false,
            segurancaSemConfirmar: true,
            recusaTotal: true,
            motivo: null,
        };
        expect(primeiroImpedimento(estado)).toBe("seguranca");

        estado = { ...estado, segurancaSemConfirmar: false };
        expect(primeiroImpedimento(estado)).toBe("motivo");

        estado = { ...estado, motivo: "Preco" };
        expect(primeiroImpedimento(estado)).toBe("nome");

        estado = { ...estado, nome: "Sidney Mota" };
        expect(primeiroImpedimento(estado)).toBe("aceite");

        estado = { ...estado, aceite: true };
        expect(primeiroImpedimento(estado)).toBeNull();
    });
});
