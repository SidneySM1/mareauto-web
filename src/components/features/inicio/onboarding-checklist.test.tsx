// ALVO DE TOQUE do "dispensar" dos primeiros passos.
//
// Medido em 390 px: 28×28 px. `ButtonUtility size="xs"` é ícone `size-4` (16) com `p-1.5` (6+6) —
// 28 exatos, contra o mínimo de 44 px do projeto (`docs/CONTEXTO.md:146`). E este é o botão que
// FECHA o bloco: errar o toque não tem desfazer visível, o checklist some.
//
// TESTE DE RENDER em Node, sem DOM (`renderToStaticMarkup`): a asserção RECORTA o botão pelo
// `aria-label`. Olhar o HTML inteiro não serviria — o bloco tem sete links de item com `min-h-11`
// e qualquer `toContain` passaria com o "dispensar" continuando em 28 px.
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import type { BoasVindas } from "@/lib/api/relatorios";
import { OnboardingChecklist } from "./onboarding-checklist";

const boasVindas: BoasVindas = {
    itens: [
        { chave: "dados", rotulo: "Dados da oficina", feito: true, link: "/configuracoes" },
        { chave: "whatsapp", rotulo: "Conectar o WhatsApp", feito: false, link: "/integracoes" },
    ],
    feitos: 1,
    total: 2,
};

/** A tag do alvo com este `aria-label`, com as classes DELE. */
function classesDoAlvo(html: string, rotulo: string): string[] {
    const achado = [...html.matchAll(/<(?:button|a)\b[^>]*>/g)].map((m) => m[0]).find((tag) => tag.includes(`aria-label="${rotulo}"`));
    expect(achado, `nenhum alvo com aria-label="${rotulo}"`).toBeDefined();
    return (achado!.match(/class="([^"]*)"/)?.[1] ?? "").split(/\s+/).filter(Boolean);
}

describe("OnboardingChecklist · o dispensar tem 44 px", () => {
    it("o botão de fechar o bloco é alcançável com o dedo", () => {
        const html = renderToStaticMarkup(
            <MemoryRouter>
                <OnboardingChecklist boasVindas={boasVindas} usuarioId="u-1" />
            </MemoryRouter>,
        );
        const classes = classesDoAlvo(html, "Dispensar os primeiros passos");

        expect(classes).toContain("min-h-11");
        expect(classes).toContain("min-w-11");
    });
});
