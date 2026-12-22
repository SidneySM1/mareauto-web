// A frase do erro não repete a lista que vem embaixo dela.
//
// O defeito, visto em 15/12/2026 ao marcar a OS #98 como pronta: o servidor manda `message`
// (completa, já com todos os motivos juntos) E `motivos[]` (os mesmos, em pedaços). A folha
// mostrava as duas, então três itens em aberto apareciam seis vezes na tela.
//
// Teste de função pura, no Node sem DOM, como o resto da suíte: a decisão foi extraída para
// `cabecalhoDoErro` justamente para poder ser medida sem montar a árvore.
import { describe, expect, it } from "vitest";
import { cabecalhoDoErro } from "./transicao-sheet";

describe("cabecalhoDoErro", () => {
    it("corta a lista que o próprio servidor já repete em motivos[]", () => {
        const motivos = [
            "Faltam concluir 3 itens: Troca de pastilhas de freio dianteiras (a fazer), Pastilha de freio dianteira Civic (a fazer), Troca de óleo do motor (mão de obra) (a fazer). Marque cada um como feito (ou pule) na aba Execução.",
        ];
        const erro = `A OS não pode ir para Pronto: ${motivos.join("; ")}.`;

        expect(cabecalhoDoErro(erro, motivos)).toBe("A OS não pode ir para Pronto:");
    });

    it("corta igual quando são vários motivos", () => {
        const motivos = ["Informe o km de saída do veículo.", "Falta o aceite do termo de entrega."];
        const erro = `A OS não pode ir para Entregue: ${motivos.join("; ")}.`;

        expect(cabecalhoDoErro(erro, motivos)).toBe("A OS não pode ir para Entregue:");
    });

    it("sem motivos devolve a frase inteira — é o único texto que existe", () => {
        const erro = "Seu papel não pode fazer esta mudança de status.";

        expect(cabecalhoDoErro(erro, [])).toBe(erro);
    });

    it("quando a frase não contém a lista, nada é cortado", () => {
        // Servidor mais novo, outro formato de mensagem: melhor mostrar demais que esconder o erro.
        const erro = "Não deu para mudar o status agora. Tente de novo.";

        expect(cabecalhoDoErro(erro, ["Informe o km de saída do veículo."])).toBe(erro);
    });

    it("nunca devolve vazio, mesmo se a frase for só a lista", () => {
        // Se alguém mudar o servidor para mandar só os motivos, cortar deixaria o balão de erro
        // sem texto nenhum — pior que repetir.
        const motivos = ["Informe o km de saída do veículo."];

        expect(cabecalhoDoErro(motivos[0]!, motivos)).toBe(motivos[0]);
    });
});
