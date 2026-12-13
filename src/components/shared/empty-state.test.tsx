// ALVO DE TOQUE das ações do estado vazio.
//
// Medido em 390 px: o link secundário saía com 87,7×20 px — o "Abrir agenda" do vazio da agenda de
// hoje (`agenda-today.tsx:57`). O primário já levava `min-h-11`; o secundário é
// `color="link-color" size="md"`, sem fundo e sem padding vertical, e ficou de fora. É a única
// saída de telas como o "Limpar filtros" do `NoResults`, e 20 px não se acerta com o dedo.
//
// TESTE DE RENDER em Node, sem DOM (`renderToStaticMarkup`): a asserção RECORTA cada `<button>` e
// cada `<a>` do estado vazio. `toContain("min-h-11")` no HTML inteiro passava ANTES do conserto —
// o botão primário já tinha a classe, e era justamente o que não estava quebrado.
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { EmptyState, NoResults } from "./empty-state";

/** Cada alvo clicável do HTML, com as classes DELE. */
function alvos(html: string): Array<{ tag: string; classes: string[] }> {
    return [...html.matchAll(/<(button|a)\b[^>]*>/g)].map((m) => ({
        tag: m[1],
        classes: (m[0].match(/class="([^"]*)"/)?.[1] ?? "").split(/\s+/).filter(Boolean),
    }));
}

const temAltura = (alvo: { classes: string[] }) => alvo.classes.some((c) => /^min-h-(11|1[2-9]|[2-9]\d)$/.test(c) || /^h-(1[1-9]|[2-9]\d)$/.test(c));

describe("EmptyState · os dois botões têm 44 px, não só o primário", () => {
    it("primário e secundário, os dois com onClick", () => {
        const html = renderToStaticMarkup(
            <EmptyState
                title="Nada pendente agora"
                action={{ label: "Nova entrada", onClick: () => {} }}
                secondary={{ label: "Abrir agenda", onClick: () => {} }}
            />,
        );
        const encontrados = alvos(html);

        expect(encontrados).toHaveLength(2);
        expect(encontrados.filter((a) => !temAltura(a))).toEqual([]);
    });

    it("secundário como link (`href`) também", () => {
        const html = renderToStaticMarkup(
            <MemoryRouter>
                <EmptyState title="Nada pendente agora" secondary={{ label: "Abrir agenda", href: "/agenda" }} />
            </MemoryRouter>,
        );
        const encontrados = alvos(html);

        expect(encontrados).toHaveLength(1);
        expect(encontrados.filter((a) => !temAltura(a))).toEqual([]);
    });

    it('o "Limpar filtros" do NoResults é um secundário — e é a única saída da tela', () => {
        const html = renderToStaticMarkup(<NoResults onClear={() => {}} />);
        const encontrados = alvos(html);

        expect(html).toContain("Limpar filtros");
        expect(encontrados).toHaveLength(1);
        expect(encontrados.filter((a) => !temAltura(a))).toEqual([]);
    });
});
