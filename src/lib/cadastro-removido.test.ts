// Os rótulos de cadastro apagado são UM texto só, em um lugar só: lista, cartão, pátio e papel
// impresso dizem a mesma coisa. Se cada tela escrevesse o seu, "Cliente removido" viraria
// "Sem cliente", "—" e "null" em quatro cantos — e nenhum deles explicaria nada.
import { describe, expect, it } from "vitest";
import { CARRO_REMOVIDO, CLIENTE_REMOVIDO, nomeDoCarro, nomeDoCliente } from "@/lib/cadastro-removido";

describe("cadastro apagado por baixo da OS", () => {
    it("sem cliente, o rótulo diz que o cadastro sumiu", () => {
        expect(nomeDoCliente(null)).toBe(CLIENTE_REMOVIDO);
        expect(nomeDoCliente(undefined)).toBe(CLIENTE_REMOVIDO);
    });

    it("com cliente, devolve o nome e nada mais", () => {
        expect(nomeDoCliente({ nome: "Sidney Mota" })).toBe("Sidney Mota");
    });

    it("nome em branco conta como ausente — é o mesmo buraco com outra cara", () => {
        // Cliente criado pela tela com nome só de espaços passaria no `!== null` e deixaria a
        // célula vazia; para quem olha a lista, vazio e apagado são o mesmo problema.
        expect(nomeDoCliente({ nome: "   " })).toBe(CLIENTE_REMOVIDO);
    });

    it("o carro aparece pela família, que é como a oficina fala", () => {
        expect(nomeDoCarro({ familia: "Civic", modelo: "Civic Sed. LXL 1.8 Flex" })).toBe("Civic");
    });

    it("sem família, cai no modelo completo em vez de ficar vazio", () => {
        expect(nomeDoCarro({ familia: "", modelo: "Não identificado" })).toBe("Não identificado");
    });

    it("sem carro nenhum, o rótulo diz que o cadastro sumiu", () => {
        expect(nomeDoCarro(null)).toBe(CARRO_REMOVIDO);
        expect(nomeDoCarro({ familia: "", modelo: "  " })).toBe(CARRO_REMOVIDO);
    });

    it("os dois textos são curtos: cabem em célula de tabela e em cartão de 390 px", () => {
        // 20 caracteres é o que a célula de cliente da lista comporta antes de truncar.
        expect(CLIENTE_REMOVIDO.length).toBeLessThanOrEqual(20);
        expect(CARRO_REMOVIDO.length).toBeLessThanOrEqual(20);
    });
});
