// `errorMessage` é o funil por onde TODO erro vira texto na tela: os 179 toasts de erro do
// sistema e o `ErrorState` de toda tela de listagem passam por aqui.
//
// O que este arquivo prende é uma promessa quebrada que durou até 12/12/2026: no `500` o servidor
// mandava `traceId` e a mensagem dizia "informe o código ao suporte", mas nenhuma tela desenhava
// o código. Quem abria chamado tinha "deu erro" para contar, e quem atendia não tinha o que
// procurar no log — enquanto o fio que liga as duas pontas vinha na resposta, intacto, e era
// jogado fora na última curva.
import { describe, expect, it } from "vitest";
import { ApiError, errorMessage } from "./client";

describe("errorMessage", () => {
    it("anexa o código do suporte quando a API manda traceId", () => {
        const erro = new ApiError(500, "Erro interno no servidor. Informe o código ao suporte.", {
            error: "Erro interno no servidor. Informe o código ao suporte.",
            code: "erro_interno",
            traceId: "0HNQOCL24RA58:00000001",
        });

        expect(erro.traceId).toBe("0HNQOCL24RA58:00000001");
        expect(errorMessage(erro)).toBe("Erro interno no servidor. Informe o código ao suporte. (código 0HNQOCL24RA58:00000001)");
    });

    it("não inventa parênteses vazio quando não há traceId", () => {
        const erro = new ApiError(409, "Outra pessoa acabou de criar este registro.", { code: "conflito_unicidade" });

        expect(erro.traceId).toBeUndefined();
        expect(errorMessage(erro)).toBe("Outra pessoa acabou de criar este registro.");
    });

    it("sem conexão fala de conexão, e não de código nenhum", () => {
        expect(errorMessage(new TypeError("Failed to fetch"))).toContain("Sem conexão com o servidor");
    });

    it("erro sem mensagem cai no texto padrão", () => {
        expect(errorMessage(new ApiError(500, "", { code: "erro_interno" }))).toBe("Algo deu errado. Tente de novo.");
    });
});
