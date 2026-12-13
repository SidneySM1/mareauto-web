// ASSUMIR A OS DE OUTRA PESSOA no pátio — a pergunta antes do clique valer.
//
// Pedido do dono em 13/12/2026: "tem um atendimento com botão retomar e o responsável é o João,
// mas por que consigo pegar e retomar e não muda o responsável para mim?".
//
// Eram dois defeitos no mesmo lugar:
//   1. ele é DONO, e `execucao.apontar` dá alcance TOTAL a dono e gerente — o guarda que diz
//      "Esta OS está atribuída a outra pessoa" só valia para mecânico e auxiliar;
//   2. começar o cronômetro nunca mexia no responsável, a não ser num caso estreito (OS SEM
//      responsável, e só para mecânico/auxiliar). Então o pátio mostrava o João enquanto quem
//      estava com o carro era outro.
//
// A regra agora: quem começa o serviço é o responsável. Carro de outra pessoa pergunta antes.
//
// Esta suíte roda em Node, sem DOM, e o `ConfirmModal` não renderiza fechado — então o que se
// tranca aqui é a DECISÃO de perguntar, que é onde o erro moraria.
import { describe, expect, it } from "vitest";
import { precisaAssumir } from "@/lib/labels/execucao";

const eu = "u-1";
const joao = { id: "u-2", nome: "João Pereira", avatarUrl: null, cor: null };
const euMesmo = { id: eu, nome: "Rubens Levi", avatarUrl: null, cor: null };

describe("quando o pátio pergunta antes de começar", () => {
    it("carro de outra pessoa pergunta, e diz de quem é", () => {
        expect(precisaAssumir(joao, eu)).toBe("João Pereira");
    });

    it("carro meu não pergunta nada", () => {
        // Perguntar ao dono do carro se ele quer o próprio carro é atrito puro.
        expect(precisaAssumir(euMesmo, eu)).toBeNull();
    });

    it("carro sem responsável não pergunta — não há de quem tomar", () => {
        expect(precisaAssumir(null, eu)).toBeNull();
    });

    it("sem saber quem sou eu, pergunta", () => {
        // Sessão sem usuário resolvido é estado transitório. Perguntar a mais custa um clique;
        // a menos troca o responsável de um carro sem ninguém ter pedido.
        expect(precisaAssumir(joao, undefined)).toBe("João Pereira");
    });
});
