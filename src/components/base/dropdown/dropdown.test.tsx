// ALVO DE TOQUE do botão de três pontos.
//
// TESTE DE RENDER em Node, sem DOM (`renderToStaticMarkup`): recorta o `<button>` do HTML e olha as
// classes DELE. Asserção sobre o HTML inteiro não serviria — `min-h-11` aparece em dezenas de
// lugares de qualquer tela e passaria com o botão continuando com 20 px.
//
// O defeito, medido na pilha Docker local em 390×844: o `DotsButton` saía com 20×20 px — o tamanho
// cru do ícone `size-5`, sem padding e sem mínimo — em `/os`, `/os/{id}` e na aba de orçamento, 5
// ocorrências. O mínimo do projeto é 44 px (`docs/CONTEXTO.md:146`). Dos nove chamadores do
// componente, só três davam tamanho; o alvo passou a ser do COMPONENTE.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Dropdown } from "./dropdown";

/** As classes do `<button>` — o elemento medido, não a página. */
function classesDoBotao(html: string): string[] {
    const achado = html.match(/<button[^>]*class="([^"]*)"/);
    expect(achado, `nenhum <button> no HTML: ${html}`).not.toBeNull();
    return achado![1].split(/\s+/);
}

describe("Dropdown.DotsButton · 44 px vem do componente", () => {
    it("sem o chamador dizer nada, o alvo já tem 44 px", () => {
        const classes = classesDoBotao(renderToStaticMarkup(<Dropdown.DotsButton />));

        expect(classes).toContain("min-h-11");
        expect(classes).toContain("min-w-11");
        // `inline-flex` e não `flex`: `display: flex` torna o botão bloco e num `<td>` ele esticaria
        // para a largura inteira da célula.
        expect(classes).toContain("inline-flex");
        expect(classes).toContain("items-center");
        expect(classes).toContain("justify-center");
    });

    it("quem já dava tamanho continua mandando — o mínimo não vira soma", () => {
        // O pátio (`patio-card.tsx`) pede 56 px; o mínimo do componente não pode brigar com isso nem
        // empilhar outro quadrado em cima (seria 88 px).
        const patio = classesDoBotao(
            renderToStaticMarkup(<Dropdown.DotsButton className="flex size-14 shrink-0 items-center justify-center rounded-xl" />),
        );

        expect(patio).toContain("size-14");
        expect(patio).not.toContain("size-11");
        expect(patio.filter((c) => /^size-\d+$/.test(c))).toEqual(["size-14"]);

        // O deck do Radar pede altura por `min-h-14`; o mínimo do componente é da MESMA propriedade,
        // então o `tailwind-merge` resolve e sobra um só.
        const radar = classesDoBotao(renderToStaticMarkup(<Dropdown.DotsButton className="flex shrink-0 items-center justify-center rounded-lg px-3 min-h-14" />));

        expect(radar.filter((c) => /^min-h-\d+$/.test(c))).toEqual(["min-h-14"]);
    });
});
