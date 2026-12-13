// BARRA DE AÇÕES da /agenda (TELAS §3.12), nas duas larguras.
//
// POR QUE ESTE TESTE EXISTE: a barra tinha cinco botões numa fileira só, com `flex-wrap` e
// `ml-auto`. Em 390 px eles pediam mais largura do que a tela tem, então "Bloquear" e "Agendar"
// caíam para a linha de baixo e o `ml-auto` os colava na borda direita — duas fileiras com
// alinhamentos opostos, que é o tipo de coisa que ninguém escreve de propósito e todo mundo vê.
// Mais um botão largo ("Link de agendamento") sozinho embaixo do título, competindo com "Agendar".
//
// A suíte roda em Node, sem DOM, então aqui não se mede pixel: trava-se a ESTRUTURA que produz o
// layout (empilhar por `flex-col`, não por sobra de espaço) e QUAIS ações estão à vista.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { agendaKeys } from "@/lib/api/agenda";

vi.setConfig({ testTimeout: 20_000 });

const TENANT_ID = "11111111-1111-1111-1111-111111111111";

vi.mock("@/lib/auth", () => ({
    useAuth: () => ({
        tenant: { id: TENANT_ID, nome: "Maré Auto", timezone: "America/Sao_Paulo", logoUrl: null, telefone: null },
        user: { id: "u1", nome: "Dona Maré", papel: "Owner", avatarUrl: null, cor: "#0e7490" },
        role: "Owner",
        isAuthenticated: true,
        isLoading: false,
        can: () => true,
        canAny: () => true,
        hasRole: () => true,
        permissoes: [],
        permissionFlags: {},
        setPermissionFlags: () => {},
    }),
}));

vi.mock("@/lib/notify", () => ({
    notify: { success: () => {}, warning: () => {}, error: () => {} },
}));

// As mesmas contas de data da página, para a CHAVE de cache casar. Se ela não casar, o `useQuery`
// não acha o dado semeado, os chips não saem no HTML e a afirmação sobre eles passa medindo o vazio
// — a armadilha que `pages/clientes/telas.test.tsx` já documenta.
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const HOJE = iso(new Date());
const somarDias = (s: string, dias: number) => {
    const [a, m, d] = s.split("-").map(Number);
    const data = new Date(a || 2026, (m || 1) - 1, d || 1);
    data.setDate(data.getDate() + dias);
    return iso(data);
};
const domingoDa = (s: string) => {
    const [a, m, d] = s.split("-").map(Number);
    return somarDias(s, -new Date(a || 2026, (m || 1) - 1, d || 1).getDay());
};

/** Um dia vazio, que é o bastante para o chip daquele dia existir. */
function diaVazio(data: string) {
    return {
        data,
        diaSemana: 0,
        horario: { diaSemana: 0, diaSemanaRotulo: "Domingo", abre: "08:00", fecha: "18:00", almocoInicio: null, almocoFim: null, fechado: false },
        bloqueios: [],
        agendamentos: [],
    };
}

/** A barra de ferramentas é desenhada antes de o dado chegar; os chips precisam da semana. */
async function renderizar() {
    const { default: AgendaPage } = await import("@/pages/agenda/index");
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, enabled: false } } });

    const de = domingoDa(HOJE);
    const dias = Array.from({ length: 7 }, (_, i) => diaVazio(somarDias(de, i)));
    qc.setQueryData(agendaKeys.periodo(TENANT_ID, { de, ate: somarDias(de, 6), chips: true }), {
        de,
        ate: somarDias(de, 6),
        fuso: "America/Sao_Paulo",
        dias,
        baias: [],
        mecanicos: [],
    });

    return renderToStaticMarkup(
        <QueryClientProvider client={qc}>
            <MemoryRouter initialEntries={["/agenda"]}>
                <AgendaPage />
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

describe("/agenda · barra de ações", () => {
    it("navegar e agir são dois grupos, e em 390 px eles EMPILHAM de propósito", async () => {
        const html = await renderizar();

        // `flex-col sm:flex-row`: a quebra é a desejada. Com `flex-wrap` ela era a sobra — e sobra
        // depende do rótulo, do idioma e da fonte, então mudava sem ninguém mexer no código.
        expect(html).toContain("flex flex-col gap-2 sm:flex-row sm:items-center");
        // E o `ml-auto`, que empurrava as ações para a borda, só vale quando as duas estão na mesma
        // fileira. Empilhado, `sm:ml-auto` não faz nada: as ações ficam onde a leitura espera.
        expect(html).toContain("sm:ml-auto");
    });

    it("duas ações à vista — Bloquear e Agendar — e a de Configurações no menu", async () => {
        const html = await renderizar();

        expect(html).toContain("Bloquear");
        expect(html).toContain("Agendar");
        expect(html).toContain("Mais ações da agenda");

        // "Link de agendamento" leva para CONFIGURAÇÕES: não faz nada na agenda e não disputa espaço
        // com quem veio marcar um horário. O menu do react-aria só monta quando abre, então a prova
        // de que ele saiu da tela é o rótulo não estar neste HTML.
        expect(html).not.toContain("Link de agendamento");
    });

    it("Agendar é a única ação preenchida: a hierarquia fica na cor", async () => {
        const html = await renderizar();

        // A assinatura do `color="primary"` do botão. Uma vez — "Bloquear" é vazado, e as setas de
        // navegação também.
        expect(html.match(/bg-brand-solid text-primary_on-brand/g)).toHaveLength(1);
    });

    it("todo botão da barra tem 44 px de alvo, inclusive as setas, que são só ícone", async () => {
        const html = await renderizar();

        // `size="md"` rende 40 px de altura e as setas, sendo ícone puro, 40×40. O mínimo do projeto
        // é 44 (`docs/CONTEXTO.md:146`) — e a agenda é tela de balcão, usada em pé.
        expect(html.match(/min-h-11 min-w-11/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
        // Nenhum botão da barra sem mínimo: o "Hoje" também leva `min-h-11`.
        expect(html).toContain("min-h-11");
    });

    it("os chips de dia, que são a interação principal no celular, também têm 44 px", async () => {
        const html = await renderizar();

        // Primeiro a prova de que há chip para medir: sem isto a afirmação de baixo passaria
        // vazia, que é exatamente como uma trava apodrece.
        expect(html).toContain('aria-label="Dia da agenda"');
        // O `size="sm"` do `ChipGroup` rende `min-h-9` (36 px). Escolher o dia é o que se faz
        // primeiro na agenda de celular — não pode ser o alvo mais difícil da tela.
        expect(html).not.toContain("min-h-9");
    });
});
