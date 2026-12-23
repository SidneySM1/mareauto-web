// A PRÉVIA DOS VENCIMENTOS, e por que ela não pode divergir do backend.
//
// O formulário mostra os três próximos vencimentos antes de criar a conta fixa. Se esta aritmética
// discordar da do servidor, a prévia MENTE sobre o que vai ser criado — e o defeito só aparece
// semanas depois, quando o boleto chega num dia diferente do que a tela prometeu.
//
// O caso que decide tudo é o dia 31: calcular a partir da ocorrência anterior já ajustada produz
// 31/01 → 28/02 → 28/03, e daí em diante o aluguel é todo dia 28, para sempre. Nasce em janeiro e
// só aparece em março.
import { describe, expect, it } from "vitest";
import {
    ajustarFimDeSemana,
    caiNoFimDeSemana,
    CONTA_FIM_DE_SEMANA_LABELS,
    CONTA_ORIGEM_LABELS,
    CONTA_PERIODICIDADE_LABELS,
    CONTA_STATUS_COLORS,
    CONTA_STATUS_LABELS,
    diaQueNaoExisteEmTodoMes,
    proximasOcorrencias,
    rotuloDoSalarioNaEquipe,
    resumoDaContaFixa,
    rotuloDoDiaDoMes,
    somarDias,
} from "@/lib/labels/financeiro";
import type { PayableOrigin, PayableRecurrence, PayableStatus, PayableWeekendRule } from "@/lib/api/types";

describe("próximos vencimentos de uma conta fixa", () => {
    it("o aluguel do dia 31 cai no 28 em fevereiro e VOLTA ao 31 em março", () => {
        expect(proximasOcorrencias("2027-01-31", "Monthly", 5)).toEqual([
            "2027-01-31",
            "2027-02-28",
            "2027-03-31",
            "2027-04-30",
            "2027-05-31",
        ]);
    });

    it("em ano bissexto fevereiro recebe o dia 29", () => {
        expect(proximasOcorrencias("2028-01-31", "Monthly", 3)).toEqual(["2028-01-31", "2028-02-29", "2028-03-31"]);
    });

    it("semanal soma 7 dias e atravessa o mês", () => {
        expect(proximasOcorrencias("2027-02-25", "Weekly", 3)).toEqual(["2027-02-25", "2027-03-04", "2027-03-11"]);
    });

    it("quinzenal soma 14 dias", () => {
        expect(proximasOcorrencias("2027-02-25", "Biweekly", 2)).toEqual(["2027-02-25", "2027-03-11"]);
    });

    it("trimestral, semestral e anual pulam o número certo de meses", () => {
        expect(proximasOcorrencias("2027-01-10", "Quarterly", 3)).toEqual(["2027-01-10", "2027-04-10", "2027-07-10"]);
        expect(proximasOcorrencias("2027-01-10", "Semiannual", 2)).toEqual(["2027-01-10", "2027-07-10"]);
        expect(proximasOcorrencias("2027-01-10", "Annual", 2)).toEqual(["2027-01-10", "2028-01-10"]);
    });

    it("quantidade zero devolve lista vazia em vez de explodir", () => {
        expect(proximasOcorrencias("2027-01-10", "Monthly", 0)).toEqual([]);
    });

    it("o deslocamento de fim de semana NÃO arrasta a próxima ocorrência", () => {
        // 10/01/2027 é domingo. Com "adia para a segunda" a primeira vai para 11 — e a de
        // fevereiro continua no dia 10, não no 11. Se a data deslocada virasse a âncora, cada fim
        // de semana empurraria a série e em um ano o dia 10 estaria no 16.
        const datas = proximasOcorrencias("2027-01-10", "Monthly", 2, "NextBusinessDay");

        expect(datas[0]).toBe("2027-01-11");
        expect(datas[1]).toBe("2027-02-10");
    });
});

describe("fim de semana", () => {
    it("reconhece sábado e domingo sem cair na armadilha do fuso", () => {
        // `new Date("2027-01-30")` é meia-noite UTC e, em fuso negativo, devolve o dia ANTERIOR.
        expect(caiNoFimDeSemana("2027-01-30")).toBe(true); // sábado
        expect(caiNoFimDeSemana("2027-01-31")).toBe(true); // domingo
        expect(caiNoFimDeSemana("2027-01-29")).toBe(false); // sexta
    });

    it("antecipa para a sexta e adia para a segunda", () => {
        expect(ajustarFimDeSemana("2027-01-30", "PreviousBusinessDay")).toBe("2027-01-29");
        expect(ajustarFimDeSemana("2027-01-31", "PreviousBusinessDay")).toBe("2027-01-29");
        expect(ajustarFimDeSemana("2027-01-30", "NextBusinessDay")).toBe("2027-02-01");
        expect(ajustarFimDeSemana("2027-01-31", "NextBusinessDay")).toBe("2027-02-01");
    });

    it("manter a data é o padrão e não mexe em nada", () => {
        expect(ajustarFimDeSemana("2027-01-30", "KeepDay")).toBe("2027-01-30");
    });

    it("dia de semana não é tocado por nenhuma regra", () => {
        const regras: PayableWeekendRule[] = ["KeepDay", "PreviousBusinessDay", "NextBusinessDay"];
        for (const regra of regras) expect(ajustarFimDeSemana("2027-01-27", regra)).toBe("2027-01-27");
    });
});

describe("somarDias", () => {
    it("atravessa mês e ano sem passar por Date local", () => {
        expect(somarDias("2027-12-28", 7)).toBe("2028-01-04");
        expect(somarDias("2028-03-01", -1)).toBe("2028-02-29");
    });
});

describe("microcópia da recorrência", () => {
    it("a frase diz quando e em que dia", () => {
        expect(resumoDaContaFixa("Monthly", "2027-01-05")).toBe("Todo mês, dia 5.");
        expect(resumoDaContaFixa("Monthly", "2027-01-05", "PreviousBusinessDay")).toBe(
            "Todo mês, dia 5. Sábado ou domingo antecipa para a sexta.",
        );
    });

    it("na semanal não existe dia do mês para citar", () => {
        expect(resumoDaContaFixa("Weekly", "2027-01-05")).toBe("Toda semana.");
    });

    it("nunca promete dia útil, porque não há calendário de feriados", () => {
        const frases = [
            resumoDaContaFixa("Monthly", "2027-01-05", "PreviousBusinessDay"),
            resumoDaContaFixa("Monthly", "2027-01-05", "NextBusinessDay"),
            ...Object.values(CONTA_FIM_DE_SEMANA_LABELS),
        ];
        for (const frase of frases) expect(frase.toLowerCase()).not.toContain("dia útil");
    });

    it("rotuloDoDiaDoMes lê o dia da data", () => {
        expect(rotuloDoDiaDoMes("2027-01-05")).toBe("dia 5");
        expect(rotuloDoDiaDoMes("2027-01-31")).toBe("dia 31");
    });

    it("o aviso do dia 29 em diante aparece só nas periodicidades por mês", () => {
        expect(diaQueNaoExisteEmTodoMes("2027-01-31", "Monthly")).toBe(true);
        expect(diaQueNaoExisteEmTodoMes("2027-01-29", "Monthly")).toBe(true);
        expect(diaQueNaoExisteEmTodoMes("2027-01-28", "Monthly")).toBe(false);
        expect(diaQueNaoExisteEmTodoMes("2027-01-31", "Weekly")).toBe(false);
    });
});

describe("os Record cobrem todas as chaves do tipo", () => {
    // Sem isto, uma chave nova no backend vira a palavra "undefined" na tela — exatamente o
    // defeito que o teste de render do estoque existe para pegar, mas aqui pego mais barato.
    it("situação da conta", () => {
        const todas: PayableStatus[] = ["Pending", "Paid", "Overdue", "Cancelled"];
        for (const s of todas) {
            expect(CONTA_STATUS_LABELS[s]).toBeTruthy();
            expect(CONTA_STATUS_COLORS[s]).toBeTruthy();
        }
    });

    it("origem da conta", () => {
        const todas: PayableOrigin[] = ["Manual", "Recurrence", "PurchaseOrder", "Commission", "Payroll"];
        for (const o of todas) expect(CONTA_ORIGEM_LABELS[o]).toBeTruthy();
    });

    it("periodicidade", () => {
        const todas: PayableRecurrence[] = ["Weekly", "Biweekly", "Monthly", "Quarterly", "Semiannual", "Annual"];
        for (const p of todas) expect(CONTA_PERIODICIDADE_LABELS[p]).toBeTruthy();
    });
});

describe("o salário na linha da Equipe", () => {
    it("sem salário, convida a definir", () => {
        expect(rotuloDoSalarioNaEquipe(null, false)).toBe("Definir salário");
        expect(rotuloDoSalarioNaEquipe(0, false)).toBe("Definir salário");
    });

    it("com conta fixa, diz que volta todo mês", () => {
        expect(rotuloDoSalarioNaEquipe(2800, true)).toContain("todo mês");
        expect(rotuloDoSalarioNaEquipe(2800, true)).toContain("2.800,00");
    });

    it("SEM conta fixa, a linha avisa que aquele valor não vira nada", () => {
        // O estado do meio é o que importa, e foi o dono usando que o encontrou: antes a linha
        // mostrava só "R$ 2.800,00", que lê como pronto, e a conta nunca aparecia em A pagar.
        expect(rotuloDoSalarioNaEquipe(2800, false)).toContain("sem conta fixa");
        expect(rotuloDoSalarioNaEquipe(2800, false)).not.toContain("todo mês");
    });
});
