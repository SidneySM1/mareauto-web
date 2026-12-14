// QUANDO A FILA DO RADAR BUSCA A PRÓXIMA PÁGINA.
//
// Relato do dono em 13/12/2026, olhando `/radar` no celular: *"diz 10 de 37, mas já exibiu o
// 'gerar mais sugestões', por quê mesmo?"*.
//
// Porque a tela nunca pedia a segunda página. O servidor pagina de 10 em 10 (`RadarEndpoints.cs`:
// `LimitePadrao = 10`) e devolve `proximoCursor`; a tela usava um `useQuery` comum, recebia o
// cursor e o jogava fora. As outras 27 sugestões existiam no banco e ninguém as via — e o rodapé
// do deck, que é o mesmo componente da fila vazia, ainda oferecia GERAR MAIS, gastando cota do dia
// para criar sugestão nova enquanto as antigas esperavam.
//
// A decisão mora numa função pura porque é ela que erra, e o erro não aparece em teste de HTML:
// pedir cedo demais gasta 4G do pátio, pedir tarde demais para o deslize no rodapé, e pedir
// enquanto já se está buscando dispara a mesma página várias vezes.
import { describe, expect, it } from "vitest";
import { CARTOES_DE_ANTECEDENCIA, precisaProximaPagina } from "@/lib/labels/radar";

describe("a fila do Radar busca a próxima página", () => {
    it("o caso do relato: 10 carregados de 37, chegando no 8º", () => {
        // Base 0: `ativo = 7` é o oitavo cartão, três antes do fim dos dez carregados.
        expect(precisaProximaPagina(7, 10, true, false)).toBe(true);
    });

    it("no começo da fila não pede nada", () => {
        // Dez carregados e a pessoa no primeiro: pedir agora gastaria dados por nada.
        expect(precisaProximaPagina(0, 10, true, false)).toBe(false);
        expect(precisaProximaPagina(6, 10, true, false)).toBe(false);
    });

    it("sem cursor, não há o que buscar", () => {
        // Fim real da fila. É AQUI que o rodapé pode oferecer "gerar mais sugestões".
        expect(precisaProximaPagina(9, 10, false, false)).toBe(false);
    });

    it("não pede de novo enquanto a busca anterior não voltou", () => {
        // Sem isto, cada cartão deslizado nos últimos três dispararia a MESMA página.
        expect(precisaProximaPagina(9, 10, true, true)).toBe(false);
    });

    it("passou do ponto, ainda pede — chegar no último não cancela a busca", () => {
        // Deslize rápido pode pular a janela de antecedência; o pedido não pode ficar para trás.
        expect(precisaProximaPagina(9, 10, true, false)).toBe(true);
    });

    it("fila menor que a antecedência pede já, e isso é correto", () => {
        // Dois cartões carregados e cursor pendente: não há "três antes do fim", e esperar deixaria
        // a pessoa no rodapé. O refil do servidor também depende de alguém pedir.
        expect(precisaProximaPagina(0, 2, true, false)).toBe(true);
    });

    it("a antecedência é de três cartões, e mudar isso tem de doer", () => {
        // Trava contra o ajuste distraído: com 20 carregados o gatilho é `ativo >= 17`, ou seja o
        // 18º cartão — três antes do 20º. (Este número já me pegou escrevendo o teste.)
        expect(CARTOES_DE_ANTECEDENCIA).toBe(3);
        expect(precisaProximaPagina(16, 20, true, false)).toBe(false);
        expect(precisaProximaPagina(17, 20, true, false)).toBe(true);
    });
});
