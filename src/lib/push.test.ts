// Decisões do push no navegador — a parte que não precisa de DOM.
//
// O Vitest aqui roda em Node SEM DOM: o cartão (`push-opt-in.tsx`) usa `Button` do react-aria, que
// não renderiza com `renderToStaticMarkup`. Por isso a regra mora em funções puras — `estadoDoPush`
// e `textoDoPush` — e é nelas que o teste encosta.
import { describe, expect, it } from "vitest";
import { textoDoPush } from "@/components/features/mensagens/push-opt-in";
import { type AmbienteDoPush, chaveParaBytes, dadosDaInscricao, estadoDoPush } from "@/lib/push";

function ambiente(extras: Partial<AmbienteDoPush> = {}): AmbienteDoPush {
    return {
        temPush: true,
        ehApple: false,
        instalado: false,
        permissao: "default",
        servidorPronto: true,
        inscrito: false,
        ...extras,
    };
}

describe("estadoDoPush", () => {
    it("Chrome no desktop, nada pedido ainda: dá para ligar", () => {
        expect(estadoDoPush(ambiente())).toBe("desligado");
    });

    it("permissão concedida e aparelho inscrito: ligado", () => {
        expect(estadoDoPush(ambiente({ permissao: "granted", inscrito: true }))).toBe("ligado");
    });

    it("navegador sem Push API não quebra a tela: devolve sem-suporte", () => {
        // `temPush` falso tem de vencer TUDO: num navegador sem `PushManager` nem
        // `Notification.permission` existe, e ler isso derrubaria a tela de Notificações inteira.
        expect(estadoDoPush(ambiente({ temPush: false, permissao: "granted", inscrito: true }))).toBe("sem-suporte");
    });

    it("iPhone em aba do Safari pede instalação ANTES de qualquer outra coisa", () => {
        // O caso que motivou esta função: no iOS fora do modo instalado, `requestPermission` resolve
        // com "denied" sem mostrar diálogo nenhum — o botão não faria absolutamente nada.
        expect(estadoDoPush(ambiente({ ehApple: true, instalado: false }))).toBe("precisa-instalar");
    });

    it("iPhone com o app na tela inicial segue o fluxo normal", () => {
        expect(estadoDoPush(ambiente({ ehApple: true, instalado: true }))).toBe("desligado");
    });

    it("permissão negada vence o servidor pronto: não adianta oferecer o botão", () => {
        expect(estadoDoPush(ambiente({ permissao: "denied" }))).toBe("bloqueado");
    });

    it("servidor sem VAPID: não pede permissão à toa", () => {
        // Pedir primeiro e falhar no POST depois gastaria a única chance de pedir a permissão.
        expect(estadoDoPush(ambiente({ servidorPronto: false }))).toBe("sem-servidor");
    });

    it("permissão revogada no cadeado com inscrição velha no navegador NÃO conta como ligado", () => {
        // O `PushManager` guarda a inscrição mesmo depois de a permissão ser revogada. Dizer "ligado"
        // aqui faria a tela garantir que está tudo certo enquanto nada chega.
        expect(estadoDoPush(ambiente({ permissao: "default", inscrito: true }))).toBe("desligado");
    });
});

describe("textoDoPush", () => {
    it("só oferece botão nos estados em que a pessoa pode fazer algo", () => {
        expect(textoDoPush("desligado").acao).toBeTruthy();
        expect(textoDoPush("ligado").acao).toBeTruthy();

        // Nestes quatro, um botão seria um botão que não funciona — pior que nenhum.
        expect(textoDoPush("precisa-instalar").acao).toBeNull();
        expect(textoDoPush("bloqueado").acao).toBeNull();
        expect(textoDoPush("sem-servidor").acao).toBeNull();
        expect(textoDoPush("sem-suporte").acao).toBeNull();
    });

    it("o texto do iPhone ensina o caminho, em vez de só dizer que não dá", () => {
        expect(textoDoPush("precisa-instalar").descricao).toContain("Tela de Início");
    });

    it("o texto de bloqueado aponta o cadeado, que é o único lugar onde se desfaz", () => {
        expect(textoDoPush("bloqueado").descricao).toContain("cadeado");
    });

    it("quando não dá, diz que o sininho continua funcionando", () => {
        // Sem isto a tela parece dizer "você não vai ser avisado", e não é verdade.
        expect(textoDoPush("sem-servidor").descricao).toContain("sininho");
        expect(textoDoPush("sem-suporte").descricao).toContain("sininho");
    });
});

describe("chaveParaBytes", () => {
    it("decodifica base64url sem padding", () => {
        // 65 bytes é o tamanho de uma chave VAPID; errar o padding faz o `subscribe` falhar com
        // "InvalidAccessError", que não diz nada sobre a causa.
        const chave = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";

        const bytes = chaveParaBytes(chave);

        expect(bytes.length).toBe(65);
        expect(bytes[0]).toBe(0x04);
    });

    it("traduz - e _ para + e /", () => {
        // É a diferença entre base64url e base64 comum, e `atob` só entende o comum.
        expect(Array.from(chaveParaBytes("-_8"))).toEqual([251, 255]);
    });
});

describe("dadosDaInscricao", () => {
    it("extrai endpoint e as duas chaves", () => {
        const dados = dadosDaInscricao({ endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "chave", auth: "segredo" } });

        expect(dados).toEqual({ endpoint: "https://fcm.googleapis.com/fcm/send/x", p256dh: "chave", auth: "segredo" });
    });

    it("inscrição sem chaves devolve null em vez de mandar lixo para a API", () => {
        // Navegador antigo devolve `keys` vazio; mandar isso viraria um 400 sem explicação na tela.
        expect(dadosDaInscricao({ endpoint: "https://fcm.googleapis.com/fcm/send/x" })).toBeNull();
        expect(dadosDaInscricao({ endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "chave" } })).toBeNull();
        expect(dadosDaInscricao({ keys: { p256dh: "chave", auth: "segredo" } })).toBeNull();
    });
});
