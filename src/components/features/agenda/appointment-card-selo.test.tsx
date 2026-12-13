// O SELO DE STATUS DO CARD DA AGENDA TRUNCA — como todo o resto do card.
//
// Medido na coluna da semana em 390 px: "Confirmado" saía CORTADO em 47,8 px, fatiado no meio da
// palavra pelo `overflow-hidden` do card, sem reticências e sem a borda arredondada do lado direito.
// A coluna tem ~85 px (`week-view.tsx:154`, `min-w-[640px]` dividido por sete) e a hora já come
// metade: nenhum selo de status cabe inteiro ali. Truncar é a política declarada deste arquivo
// (`appointment-card.tsx`, comentário do popover), e o selo era o único texto do card SEM ela.
//
// TESTE DE RENDER em Node, sem DOM (`renderToStaticMarkup`): a asserção RECORTA o selo e a hora.
// Olhar o HTML inteiro não serviria: `truncate` e `shrink-0` aparecem em quase toda linha do card,
// e era exatamente assim que o selo passava.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Agendamento } from "@/lib/api/agenda";
import { AppointmentCard } from "./appointment-card";

function agendamento(sobrepor: Partial<Agendamento> = {}): Agendamento {
    return {
        id: "a-1",
        data: "2026-12-15",
        inicio: "09:00",
        fim: "10:00",
        minutos: 60,
        status: "Confirmed",
        statusRotulo: "Confirmado",
        cliente: {
            id: "c-1",
            nome: "Sidney Mota",
            telefone: "5585999990000",
            telefoneMascarado: "(85) 9****-0000",
            temWhatsApp: true,
            cadastrado: true,
        },
        veiculo: null,
        servicos: [],
        mecanico: null,
        baia: null,
        osId: null,
        osNumero: null,
        osStatus: null,
        podeDarEntrada: true,
        motivo: "Revisão",
        origem: "Phone",
        origemRotulo: "Telefone",
        observacao: null,
        confirmadoEm: null,
        chegouEm: null,
        motivoCancelamento: null,
        rowVersion: null,
        pedidoPublico: false,
        veiculoInformado: null,
        prioridadeNivel: 0,
        ...sobrepor,
    };
}

/** O trecho `<span class="…">TEXTO</span>` e as classes do span que embrulha esse texto. */
function classesDoTexto(html: string, texto: string): string[] {
    const achado = html.match(new RegExp(`<span class="([^"]*)">${texto}<`));
    expect(achado, `não achei o <span> de "${texto}" no HTML`).not.toBeNull();
    return achado![1].split(/\s+/).filter(Boolean);
}

/** As classes do elemento PAI imediato de um texto — o selo, no caso do status. */
function classesDoSelo(html: string, texto: string): string[] {
    const achado = html.match(new RegExp(`<span class="([^"]*)"><span class="[^"]*">${texto}<`));
    expect(achado, `não achei o selo de "${texto}" no HTML`).not.toBeNull();
    return achado![1].split(/\s+/).filter(Boolean);
}

describe.each([true, false])("card da agenda · selo de status (compact=%s)", (compact) => {
    const html = () => renderToStaticMarkup(<AppointmentCard agendamento={agendamento()} compact={compact} />);

    it("o texto do selo trunca com reticências em vez de ser fatiado pelo pai", () => {
        const texto = classesDoTexto(html(), "Confirmado");

        expect(texto).toContain("truncate");
        expect(texto).toContain("min-w-0");
    });

    it("e o selo encolhe em vez de mandar o pai cortar — `shrink-0` era o defeito", () => {
        const selo = classesDoSelo(html(), "Confirmado");

        expect(selo).toContain("min-w-0");
        expect(selo).not.toContain("shrink-0");
    });

    it("a hora NUNCA é a cortada: ela identifica o card", () => {
        const achado = html().match(/<span class="([^"]*)"><svg[^>]*>.*?<\/svg>09:00<\/span>/s);

        expect(achado, "não achei a linha da hora").not.toBeNull();
        expect(achado![1].split(/\s+/)).toContain("shrink-0");
    });
});

describe("card da agenda · o status truncado não desaparece", () => {
    it("o nome acessível do card diz a situação, que no selo pode sair cortada", () => {
        const html = renderToStaticMarkup(<AppointmentCard agendamento={agendamento()} compact />);
        const rotulo = html.match(/aria-label="([^"]*)"/);

        expect(rotulo).not.toBeNull();
        expect(rotulo![1]).toContain("Confirmado");
    });
});
