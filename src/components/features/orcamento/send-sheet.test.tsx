// O CAMPO DE CPF/CNPJ na gaveta de "Enviar orçamento" — e as regras dele.
//
// Pedido do dono em 13/12/2026: "na hora de emitir um orçamento, solicite cpf do cliente ou cnpj se
// for empresa, opcional, se não tiver, segue sem".
//
// POR QUE O TESTE É SOBRE UMA FUNÇÃO E NÃO SOBRE O HTML: a gaveta é um `BottomSheet`, que usa o
// modal do react-aria e NÃO RENDERIZA NADA sem DOM — e esta suíte roda em Node, com
// `renderToStaticMarkup`. Afirmar sobre o HTML dela seria afirmar sobre string vazia, e o teste
// passaria para sempre sem olhar nada. Então a decisão toda vive em `rotuloDoDocumento`, e é ela
// que se tranca aqui.
import { describe, expect, it } from "vitest";
import { rotuloDoDocumento } from "@/lib/labels/orcamento";

describe("quando a gaveta de envio pede CPF/CNPJ", () => {
    it("pede CPF de pessoa física sem documento", () => {
        expect(rotuloDoDocumento({ tipo: "Individual", temDocumento: false })).toBe("CPF do cliente (opcional)");
    });

    it("pede CNPJ de empresa sem documento", () => {
        // Pedir "CPF" a uma transportadora é o tipo de detalhe que faz o recepcionista
        // desconfiar da tela inteira.
        expect(rotuloDoDocumento({ tipo: "Company", temDocumento: false })).toBe("CNPJ do cliente (opcional)");
    });

    it("não pergunta a quem já tem documento", () => {
        // Campo que pede o que o sistema já sabe é campo que se aprende a ignorar.
        expect(rotuloDoDocumento({ tipo: "Individual", temDocumento: true })).toBeNull();
        expect(rotuloDoDocumento({ tipo: "Company", temDocumento: true })).toBeNull();
    });

    it("sem a informação, prefere perguntar", () => {
        // `temDocumento` ausente é o estado de um servidor mais antigo que o front. Perguntar a
        // mais custa um campo em branco; a menos perde o dado, porque este é o único momento em
        // que a recepção está com o cliente na frente.
        expect(rotuloDoDocumento({ tipo: "Individual" })).toBe("CPF do cliente (opcional)");
    });

    it("sem cliente não há o que perguntar", () => {
        expect(rotuloDoDocumento(null)).toBeNull();
        expect(rotuloDoDocumento(undefined)).toBeNull();
    });

    it("no pedido de autorização do item novo não se pergunta", () => {
        // O round acontece com o carro JÁ na oficina e o cliente já atendido: o cadastro dele foi
        // feito na entrada. Repetir aqui seria atrito no meio do serviço.
        expect(rotuloDoDocumento({ tipo: "Individual", temDocumento: false }, "round")).toBeNull();
    });

    it("o rótulo diz OPCIONAL no próprio nome do campo", () => {
        // É o que impede alguém de ler a tela como "faltou preencher". A palavra no rótulo vale
        // mais que a dica embaixo, que muita gente não lê.
        for (const tipo of ["Individual", "Company"]) {
            expect(rotuloDoDocumento({ tipo, temDocumento: false })).toContain("(opcional)");
        }
    });
});
