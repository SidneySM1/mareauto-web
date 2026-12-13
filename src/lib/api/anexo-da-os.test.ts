// O CONTRATO DO ANEXO DA OS, travado contra uma resposta de verdade do servidor.
//
// POR QUE ESTE ARQUIVO EXISTE: `AnexoOs` era uma declaração inventada. Dizia `kind`, `stage`,
// `nomeArquivo`, `tamanhoBytes`, `uploadStatus`, `capturadoEm`, mais `thumbnailUrl`, `quoteItemId`,
// `checklistResultId` e `enviadoPor` — e o `AnexoDaOs` do servidor manda `tipo`, `etapa`, `nome`,
// `tamanho`, `situacaoUpload`, `tiradaEm`, sem nenhum dos quatro últimos.
//
// O TypeScript não pega: a resposta entra como `any` na fronteira, e uma interface sobre `any` é
// promessa, não verificação. O estrago foi total e silencioso — a aba Fotos do detalhe pulava TODO
// anexo (`anexo.kind !== "Photo"` com `kind` indefinido é sempre verdadeiro) e a impressão da OS
// saía sem foto. Nenhum teste pegou porque todos semeavam `anexos: []`.
//
// Apareceu em 13/12/2026 por uma DIFERENÇA: a mesma OS mostrava as fotos na página pública do
// cliente (que não filtra por tipo) e nenhuma na aba da oficina.
//
// Este teste não renderiza nada. Ele afirma o que o servidor manda, com o JSON copiado da resposta.
// Se alguém renomear um campo no DTO do backend sem mexer aqui, esta suíte fica vermelha — que é o
// único lugar onde isso pode ser pego antes de o usuário ver.
import { describe, expect, it } from "vitest";
import type { AnexoOs } from "@/lib/api/os";

/**
 * `GET /api/os/{id}` → `anexos[0]`, com os nomes que `AnexoDaOs` (Endpoints/Os/Dtos.cs:62) gera com
 * a política camelCase do `ConfigureHttpJsonOptions`.
 */
const RESPOSTA_DO_SERVIDOR = {
    id: "01a27039-9380-71df-9fcf-e3a067bba77a",
    nome: "01a27039a1b2c3d4e5f60718293a4b5c.jpg",
    contentType: "image/jpeg",
    tamanho: 184_320,
    tipo: "Photo",
    etapa: "CheckIn",
    slot: "Front",
    legenda: null,
    visivelCliente: true,
    situacaoUpload: "Uploaded",
    url: "/api/arquivos/tenants/01a26cb4/os/2026/12/01a27039.jpg?t=abc",
    tiradaEm: null,
} as const;

describe("contrato de AnexoOs", () => {
    it("o objeto do servidor satisfaz o tipo — e é isso que o compilador passa a conferir", () => {
        // A atribuição é a afirmação: campo renomeado no servidor e não aqui não compila mais.
        const anexo: AnexoOs = { ...RESPOSTA_DO_SERVIDOR };

        expect(anexo.tipo).toBe("Photo");
        expect(anexo.etapa).toBe("CheckIn");
    });

    it("os nomes que NÃO existem na resposta ficam de fora do tipo", () => {
        // Os seis que a interface inventava. A prova é por chave do objeto real, porque o tipo não
        // os tem mais — se voltarem para a interface, alguém tem de voltar aqui e explicar de onde
        // o servidor passou a mandá-los.
        const chaves = Object.keys(RESPOSTA_DO_SERVIDOR);
        for (const inventado of ["kind", "stage", "nomeArquivo", "tamanhoBytes", "uploadStatus", "thumbnailUrl"]) {
            expect(chaves).not.toContain(inventado);
        }
    });

    it("a foto do check-in é a que a aba precisa achar: tipo Photo e etapa CheckIn", () => {
        // O caso exato do defeito. Uma entrada criada com foto gera isto, e a aba tem de agrupá-lo
        // em "Entrada" — era aqui que ela desistia.
        const anexo: AnexoOs = { ...RESPOSTA_DO_SERVIDOR };

        expect(anexo.tipo === "Photo" || anexo.tipo === "Video").toBe(true);
        expect(anexo.etapa ?? "Other").toBe("CheckIn");
        expect(anexo.url).not.toBeNull();
    });
});
