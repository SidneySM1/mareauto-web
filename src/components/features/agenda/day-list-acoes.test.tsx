// AÇÕES DO CARD da lista do dia (TELAS §3.12, 390 px): duas na linha, o resto no menu.
//
// POR QUE ESTE TESTE EXISTE: até 13/12/2026 o card trazia CINCO botões soltos numa fileira com
// `flex-wrap`, em quatro cores diferentes, e um deles era "Cancelar" — encerrar o horário e avisar o
// cliente ficava colado em "Chegou", que recebe o carro. Em 390 px a fileira embrulhava, então nem a
// posição era estável: o que estava à direita de "Chegou" dependia do tamanho do nome do cliente.
//
// Nenhum teste pegou porque nenhum olhava a GEOMETRIA das ações — o mesmo meta-padrão de `4111bf0`.
// Este olha o que dá para olhar sem DOM: QUAIS ações saem na linha e quais não saem.
//
// O MENU NÃO APARECE NESTE HTML, e é de propósito: `Dropdown.Popover` do react-aria só monta o
// conteúdo quando abre, e aqui não há DOM para abrir nada. Então a prova de que uma ação foi para o
// menu é dupla: o rótulo dela NÃO está no HTML e o botão de três pontos ESTÁ. É justamente por isso
// que o teste pega a regressão que importa — se alguém devolver "Cancelar" para a linha, o rótulo
// reaparece no HTML e esta suíte fica vermelha.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Agendamento, DiaDaAgenda } from "@/lib/api/agenda";
import { DayList } from "./day-list";

const html = (node: React.ReactNode) => renderToStaticMarkup(node);

function agendamento(parcial: Partial<Agendamento> = {}): Agendamento {
    return {
        id: "a-1",
        data: "2026-12-15",
        inicio: "09:00",
        fim: "10:00",
        minutos: 60,
        status: "Scheduled",
        statusRotulo: "A confirmar",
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
        ...parcial,
    };
}

function dia(agendamentos: Agendamento[]): DiaDaAgenda {
    return {
        data: "2026-12-15",
        diaSemana: 2,
        horario: { diaSemana: 2, diaSemanaRotulo: "Terça", abre: "08:00", fecha: "18:00", almocoInicio: null, almocoFim: null, fechado: false },
        bloqueios: [],
        agendamentos,
    };
}

/** Todas as cinco ações disponíveis, como a página passa para quem pode tudo. */
const TODAS = {
    chegou: () => {},
    confirmar: () => {},
    naoCompareceu: () => {},
    remarcar: () => {},
    cancelar: () => {},
};

describe("ações do card da lista do dia", () => {
    it("só DUAS ações ficam na linha, e o resto vai para o menu", () => {
        const saida = html(<DayList dia={dia([agendamento()])} onSelecionar={() => {}} acoes={TODAS} />);

        // Chegou é a ação do momento (o cliente está na porta) e Confirmar é a do agendamento ainda
        // por confirmar: são as duas que a recepção usa com o telefone na mão.
        expect(saida).toContain("Chegou");
        expect(saida).toContain("Confirmar");

        // As outras três não estão na linha. "Remarcar" sai porque a linha já está cheia;
        // "Não compareceu" e "Cancelar" sairiam de qualquer jeito.
        expect(saida).not.toContain("Remarcar");
        expect(saida).not.toContain("Não compareceu");
        expect(saida).not.toContain("Cancelar");

        // E existe menu, com nome que diz de QUAL agendamento ele é.
        expect(saida).toContain("Mais ações do agendamento de Sidney Mota");
    });

    it("a hierarquia fica na COR: uma ação preenchida e uma vazada, nunca quatro cores", () => {
        const saida = html(<DayList dia={dia([agendamento()])} onSelecionar={() => {}} acoes={TODAS} />);

        // O `color="primary"` do botão aparece UMA vez: é o Chegou. Duas ações preenchidas na mesma
        // linha não é hierarquia, é empate. A assinatura dele é o PAR `bg-brand-solid
        // text-primary_on-brand` — contar só "bg-brand-solid" pegaria também o `hover:` e o
        // `data-loading:` do mesmo botão, e o teste diria 3 onde há 1.
        expect(saida.match(/bg-brand-solid text-primary_on-brand/g)).toHaveLength(1);
        // Nenhuma ação em forma de LINK no meio dos botões: era o `link-destructive` do Cancelar
        // (`p-0!` e texto sublinhado) que fazia a fileira parecer três coisas diferentes — e, de
        // quebra, dava ao item mais perigoso o menor alvo de toque da linha.
        expect(saida).not.toContain("text-error-primary");
        expect(saida).not.toContain("p-0!");
        // E nem a de peso `tertiary`, que era a de "Não compareceu": botão sem contorno ao lado de
        // botão com contorno lê como desabilitado.
        expect(saida).not.toContain("hover:text-tertiary_hover");
    });

    it("todo alvo de toque da linha tem 44 px, que é o mínimo do projeto", () => {
        const saida = html(<DayList dia={dia([agendamento()])} onSelecionar={() => {}} acoes={TODAS} />);

        // `size="sm"` cru rende 36 px. O `min-h-11` vem do `RowActions`, não de quem chama — foi
        // por depender de quem chama que os quatro primeiros botões saíam pequenos durante meses,
        // com um comentário logo acima prometendo "Alvos ≥ 44 px".
        expect(saida).toContain("min-h-11");
        expect(saida).toContain("size-11");
    });

    it("sem permissão de dar entrada, quem sobe para a linha é Confirmar — a linha não fica vazia", () => {
        const saida = html(<DayList dia={dia([agendamento()])} onSelecionar={() => {}} acoes={{ confirmar: () => {}, cancelar: () => {} }} />);

        expect(saida).toContain("Confirmar");
        expect(saida).not.toContain("Chegou");
        expect(saida).not.toContain("Cancelar");
    });

    it("agendamento já encerrado não mostra ação nenhuma, só o que aconteceu", () => {
        const saida = html(
            <DayList dia={dia([agendamento({ status: "Arrived", statusRotulo: "Recebido", osNumero: 94 })])} onSelecionar={() => {}} acoes={TODAS} />,
        );

        expect(saida).toContain("Cliente recebido na OS #94.");
        expect(saida).not.toContain("Chegou");
        expect(saida).not.toContain("Mais ações do agendamento");
    });

    it("o giro é só do botão em que a pessoa tocou, não do dia inteiro", () => {
        const dois = dia([agendamento({ id: "a-1" }), agendamento({ id: "a-2", cliente: { ...agendamento().cliente, nome: "Maria Luz" } })]);

        const saida = html(<DayList dia={dois} onSelecionar={() => {}} acoes={TODAS} emAcao={{ id: "a-1", acao: "chegou" }} />);

        // `data-loading` marca o botão que está carregando. UM, não dois: era isso que o antigo
        // `salvando: boolean` fazia errado — desabilitava os cinco botões de todos os cards e a
        // tela parecia ter travado.
        expect(saida.match(/data-loading="true"/g)).toHaveLength(1);
    });
});
