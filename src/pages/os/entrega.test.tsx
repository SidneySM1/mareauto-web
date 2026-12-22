// A linha de apoio de cada item na conferência da entrega.
//
// O defeito, visto em 15/12/2026 entregando a OS #98: debaixo de cada um dos três itens aparecia
// "undefined× · —". É a última tela antes de o cliente assinar o termo — onde ele confere o que
// está pagando. Dois enganos no mesmo lugar: o tipo do front declarava `quantidade` e `valorTotal`,
// e a API mandava só `total`; nenhum dos dois nomes existia na resposta.
import { describe, expect, it } from "vitest";
import { moneyLabel } from "@/lib/labels/os";
import { hintDoItem } from "./entrega";

// `moneyLabel` usa `Intl`, que separa "R$" do número com espaço NÃO-SEPARÁVEL (U+00A0). Escrever
// "R$ 249,00" com espaço comum no teste compara duas strings que parecem iguais e não são — a
// mensagem de falha fica incompreensível ("expected 'R$ 249,00' to be 'R$ 249,00'"). O valor
// esperado sai da mesma função que a tela usa.

describe("hintDoItem", () => {
    it("item unitário mostra só o valor — '1×' não informa nada", () => {
        expect(hintDoItem({ quantidade: 1, total: 249 })).toBe(moneyLabel(249));
    });

    it("com mais de uma unidade, a quantidade vem junto", () => {
        expect(hintDoItem({ quantidade: 2, total: 498 })).toBe(`2× · ${moneyLabel(498)}`);
    });

    it("nunca escreve undefined nem travessão quando a API não manda os campos", () => {
        // Era exatamente este caso: resposta sem `quantidade` e sem `valorTotal`.
        const texto = hintDoItem({});

        expect(texto).not.toContain("undefined");
        expect(texto).not.toContain("—");
        expect(texto).toBe(moneyLabel(0));
    });

    it("nulo é tratado como ausente, não como zero unidades", () => {
        expect(hintDoItem({ quantidade: null, total: 80 })).toBe(moneyLabel(80));
    });
});
