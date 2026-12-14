// A ABA "FOTOS" VIROU "MÍDIA" — e o vídeo que ela passou a aceitar.
//
// Pedido do dono em 13/12/2026: "troque a tab por mídia e permita vídeos; os vídeos também ficam à
// mostra nos dados do carro".
//
// Duas coisas aqui erram em silêncio, e é por isso que elas viraram função pura em vez de ficarem
// dentro da tela:
//
//   1. o APELIDO da aba. Endereço desconhecido cai no Resumo sem erro nenhum, então um link antigo
//      (`?aba=fotos`) levaria a pessoa para a tela errada e ela concluiria que as fotos sumiram;
//   2. o TETO de vídeo conferido antes de subir. Sem ele, descobre-se que o arquivo é grande demais
//      depois de empurrar centenas de MB pelo 4G do pátio.
import { describe, expect, it } from "vitest";
import { ACEITA_MIDIA, MAX_VIDEO_MB, videoGrandeDemais } from "@/components/shared/camera-capture";
import { abaPedida } from "@/lib/labels/os";

/** As abas que a OS mostra hoje; `useOsTabs` pode acrescentar mais em tempo de execução. */
const ABAS = ["resumo", "orcamento", "midia", "historico", "mensagens"];

describe("qual aba a URL está pedindo", () => {
    it("o link ANTIGO de fotos continua chegando na Mídia", () => {
        // Esta é a razão de a função existir. O endereço está em conversa de WhatsApp e em aba
        // salva de quem usa o sistema todo dia.
        expect(abaPedida("fotos", ABAS)).toBe("midia");
    });

    it("o link novo funciona igual", () => {
        expect(abaPedida("midia", ABAS)).toBe("midia");
    });

    it("sem `?aba=`, abre o Resumo", () => {
        expect(abaPedida(null, ABAS)).toBe("resumo");
        expect(abaPedida("", ABAS)).toBe("resumo");
    });

    it("aba que não existe cai no Resumo em vez de quebrar a tela", () => {
        // Link torto, módulo desligado, URL digitada à mão. Cair no Resumo é o comportamento certo;
        // o que não podia era o APELIDO cair junto.
        expect(abaPedida("inexistente", ABAS)).toBe("resumo");
    });

    it("apelido para uma aba que o módulo não registrou também cai no Resumo", () => {
        // Se um dia a aba de mídia for removida ou ficar atrás de permissão, o apelido não pode
        // devolver uma chave que ninguém vai renderizar.
        expect(abaPedida("fotos", ["resumo", "historico"])).toBe("resumo");
    });
});

describe("o teto de vídeo antes de subir", () => {
    const video = (mb: number) => ({ type: "video/mp4", size: mb * 1024 * 1024 });

    it("vídeo curto passa", () => {
        expect(videoGrandeDemais(video(8))).toBe(false);
    });

    it("vídeo acima do teto é barrado aqui, não lá no servidor", () => {
        expect(videoGrandeDemais(video(MAX_VIDEO_MB + 1))).toBe(true);
    });

    it("exatamente no teto passa — o limite é 'maior que', não 'a partir de'", () => {
        // Importa porque a mensagem diz "o limite é 150 MB": recusar 150 contradiria o próprio texto.
        expect(videoGrandeDemais(video(MAX_VIDEO_MB))).toBe(false);
    });

    it("foto gigante NÃO é barrada por esta regra", () => {
        // Foto passa pela compressão do navegador antes de subir e tem teto próprio no servidor.
        // Barrar aqui recusaria uma foto que o `compressImage` ia resolver sozinho.
        expect(videoGrandeDemais({ type: "image/jpeg", size: 400 * 1024 * 1024 })).toBe(false);
    });

    it("o teto é consultável e o servidor manda nele", () => {
        // A cópia existe só para a recusa chegar na hora; `Storage:MaxVideoUploadMb` continua sendo
        // a autoridade e recusa de novo, com a mesma mensagem.
        expect(MAX_VIDEO_MB).toBe(150);
    });
});

describe("o que o seletor de arquivo pede", () => {
    it("aceita o .mov do iPhone — sem isso ele não mostra os próprios vídeos", () => {
        // ARMADILHA REAL: no ajuste "Alta Eficiência", padrão da Apple há anos, o iPhone grava
        // `.mov`/HEVC. Um `accept` só com mp4 deixa a galeria dele aparentemente vazia de vídeos.
        expect(ACEITA_MIDIA).toContain("video/quicktime");
    });

    it("continua aceitando foto: a aba é de mídia, não trocou de assunto", () => {
        expect(ACEITA_MIDIA).toContain("image/*");
    });

    it("lista os tipos concretos além do curinga", () => {
        // `video/*` sozinho deixa de fora, em parte dos Android, arquivos que o próprio aparelho
        // gravou — por causa do tipo que o sistema atribui a eles.
        expect(ACEITA_MIDIA).toContain("video/*");
        expect(ACEITA_MIDIA).toContain("video/mp4");
    });
});
