// Retrato do carro na linha da lista (VEI-09).
//
// TESTE DE RENDER: a suíte roda em Node, sem DOM, então o componente sai por
// `renderToStaticMarkup` e o HTML é inspecionado.
//
// O que ele trava é a regra que o resto do sistema NÃO segue: aqui a foto do modelo não entra. Em
// todo lugar o `imagemUrl` do backend já cai na prévia da Wikipedia quando não há foto real, e numa
// lista isso engana — o olho lê "é este carro" e passa adiante. Sem foto real, silhueta.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { FotoDoCarro } from "@/lib/api/veiculos";
import { VehicleAvatar } from "./vehicle-avatar";

const render = (node: React.ReactNode) => renderToStaticMarkup(node);

function foto(id: string, angulo: string, rotulo: string): FotoDoCarro {
    return {
        id,
        // Foto de entrada: é esta que pode virar o retrato do carro. Vídeo nunca vira — a regra
        // está em `FotoDoVeiculo.Melhor`, no servidor.
        tipo: "Photo",
        etapa: "CheckIn",
        url: `/api/arquivos/tenants/x/os/${id}.jpg`,
        angulo,
        anguloRotulo: rotulo,
        osNumero: 1180,
        tiradaEm: "2026-11-12T13:00:00Z",
    };
}

describe("VehicleAvatar", () => {
    it("sem foto real mostra a SILHUETA, e nunca a foto do modelo", () => {
        const html = render(<VehicleAvatar fotoUrl={null} category="Car" brand="Honda" descricao="Honda Civic 2008" />);

        // A silhueta é uma MÁSCARA, não um `<svg>` embutido: o arquivo dá a forma e o CSS dá a cor
        // (`bg-current`), que é o que a faz seguir o tema. Trocar a máscara por `<img>` deixaria um
        // carro preto no tema escuro — por isso a afirmação é sobre a máscara, não sobre a imagem.
        expect(html).toContain("mask-image");
        expect(html).toContain("sedan.svg");
        expect(html).toContain("bg-current");
        // Nenhuma FOTO do carro (a `<img>` que sobra é a bandeira da marca, que é outra coisa), e
        // nada de rota de prévia do modelo entrando por baixo.
        expect(html).not.toContain("Foto do Honda Civic 2008");
        expect(html).not.toContain("/api/arquivos/");
        expect(html).not.toContain("/api/vehicles/preview/imagem");
    });

    it("com foto real mostra a foto, com alternativo que diz o carro", () => {
        const html = render(<VehicleAvatar fotoUrl="/api/arquivos/tenants/x/os/frente.jpg" category="Car" descricao="Honda Civic 2008" />);

        expect(html).toContain("/api/arquivos/tenants/x/os/frente.jpg");
        expect(html).toContain("Foto do Honda Civic 2008");
    });

    it("a bandeira da marca continua no avatar", () => {
        // Trocar o logo solto pela foto não podia custar a marca: de longe é por ela que a recepção
        // acha o carro na lista.
        const html = render(<VehicleAvatar fotoUrl={null} brand="Honda" logoUrl="/api/vehicles/brands/Honda/logo" />);
        expect(html).toContain("/api/vehicles/brands/Honda/logo");
    });

    it("sem OUTRAS fotos não embrulha num popover", () => {
        // Popover que abre vazio é pior que popover nenhum: ensina o usuário a não passar o mouse.
        const semFotos = render(<VehicleAvatar fotoUrl="/api/arquivos/x.jpg" />);
        const soAPrincipal = render(
            <VehicleAvatar fotoUrl={foto("a", "FrontLeft", "Dianteira esquerda").url} fotos={[foto("a", "FrontLeft", "Dianteira esquerda")]} />,
        );

        expect(semFotos).not.toContain("tabindex");
        expect(soAPrincipal).not.toContain("tabindex");
    });

    it("com outras fotos o avatar vira gatilho focável do popover", () => {
        // `Focusable` do react-aria é o que entrega hover E foco por teclado ao elemento.
        const html = render(
            <VehicleAvatar
                fotoUrl={foto("a", "FrontLeft", "Dianteira esquerda").url}
                fotos={[foto("a", "FrontLeft", "Dianteira esquerda"), foto("b", "RearRight", "Traseira direita")]}
                descricao="Honda Civic 2008"
            />,
        );

        expect(html).toContain("tabindex");
    });
});
