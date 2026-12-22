// TESTE DE RENDER do card do pátio e da fila de carga/filtro por mecânico.
//
// POR QUE ELE EXISTE: o card do pátio é o único lugar do sistema onde o mecânico decide, e ele monta
// componentes de fora (`VehiclePreview`, `PlateBadge`, `Avatar`, `Dropdown`) sob condições que não
// aparecem no cadastro: veículo sem foto, OS sem responsável, OS atrasada, tela em leitura. Qualquer
// `throw` em tempo de render (slot do react-aria faltando, `undefined.algo`) vira teste vermelho aqui
// em vez de tela branca na bancada.
//
// Como se renderiza sem jsdom: `renderToStaticMarkup` do `react-dom/server`. Não há navegador aqui,
// então os efeitos não rodam — o que este arquivo garante é que a ÁRVORE MONTA e que o conteúdo que
// decide (placa, modelo, responsável, atraso, botão primário) aparece no HTML.
import { StrictMode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { CargaDeMecanicos } from "@/components/features/execucao/carga-de-mecanicos";
import { PatioCard } from "@/components/features/execucao/patio-card";
import type { CargaDoMecanico, PatioCard as PatioCardDados } from "@/lib/api/execucao";
import type { VeiculoResumo } from "@/lib/api/types";

function render(elemento: React.ReactElement) {
    return renderToStaticMarkup(
        <StrictMode>
            <MemoryRouter initialEntries={["/patio"]}>{elemento}</MemoryRouter>
        </StrictMode>,
    );
}

// Fora do `card` porque dois testes precisam partir do veículo: o "sem foto nenhuma" e, agora que
// `veiculo` pode ser nulo no tipo, não dá para espalhar `...card.os.veiculo`.
const veiculo: VeiculoResumo = {
    id: "v-1",
    placa: "ABC1D23",
    placaFormatada: "ABC-1D23",
    formatoPlaca: "Mercosul",
    marca: "Honda",
    modelo: "Civic Sed. LXL 1.8 Flex",
    familia: "Civic",
    anoModelo: 2008,
    cor: "Prata",
    kmAtual: 146900,
    imagemUrl: "/api/vehicles/preview/imagem?brand=Honda&model=Civic&year=2008",
    logoUrl: "/api/vehicles/brands/Honda/logo",
    categoria: "Car",
};

const card: PatioCardDados = {
    os: {
        id: "os-1",
        numero: 1204,
        status: "InProgress",
        statusRotulo: "Em execução",
        origem: "WalkIn",
        cliente: {
            id: "c-1",
            nome: "Sidney Mota",
            telefone: "5585999990000",
            telefoneMascarado: "(85) 9****-0000",
            temWhatsApp: true,
            tipo: "Individual",
        },
        veiculo,
        mecanico: { id: "u-1", nome: "Diego Nascimento", papel: "Mechanic", avatarUrl: null, cor: "#7C3AED" },
        prazo: "2026-12-12T20:00:00Z",
        atrasada: false,
        clienteAguardando: false,
        total: 489.9,
        temOrcamentoPendente: false,
        atualizadoEm: "2026-12-12T12:00:00Z",
    },
    acaoPrimaria: "retomar",
    acaoPrimariaRotulo: "Retomar serviço",
    cronometro: { ativo: false, inicioEm: null, minutosAcumulados: 95 },
    itensResumo: { total: 5, concluidos: 3, bloqueados: 0 },
    pedidosPeca: { abertos: 1, bloqueantes: 0 },
    queixa: "Barulho na roda dianteira quando freia",
    kmAtual: 146900,
};

const acoes = {
    onAcao: () => {},
    onPedirPeca: () => {},
    onChecklist: () => {},
    onFotos: () => {},
    onAbrirOs: () => {},
};

describe("PatioCard", () => {
    it("monta com foto e mostra placa, modelo, cliente, queixa e a ação primária do servidor", () => {
        const html = render(<PatioCard card={card} {...acoes} telefone="5585999990000" />);

        expect(html).toContain("ABC-1D23");
        expect(html).toContain("Civic");
        expect(html).toContain("2008");
        expect(html).toContain("Prata");
        expect(html).toContain("Sidney Mota");
        expect(html).toContain("Barulho na roda dianteira");
        // O rótulo do botão é do SERVIDOR; a tela nunca inventa a próxima ação.
        expect(html).toContain("Retomar serviço");
        expect(html).toContain("/api/vehicles/preview/imagem");
    });

    // O botão de 56 px é decisão registrada (TELAS §3.3): mão com luva, celular na bancada. Este
    // teste existe para que "deixar mais bonito" nunca volte a encolher o alvo.
    it("mantém o botão primário e o menu em 56 px", () => {
        const html = render(<PatioCard card={card} {...acoes} />);

        expect(html).toContain("min-h-14");
        expect(html).toContain("size-14");
    });

    it("o menu de três pontos diz de QUAL OS ele é", () => {
        const html = render(<PatioCard card={card} {...acoes} />);
        expect(html).toContain("Mais ações da OS #1204");
    });

    // Veículo entrado pela placa, com o modelo ainda sem família resolvida: não há foto própria,
    // não há prévia de modelo (a rota precisa de marca + família) e não há bandeira. É o pior caso
    // do banner, e é o que tem de continuar identificando o carro pela placa.
    it("monta SEM foto nenhuma (cai na silhueta da categoria e não deixa retângulo vazio)", () => {
        const semFoto = {
            ...card,
            os: {
                ...card.os,
                veiculo: { ...veiculo, marca: "", familia: "", modelo: "Não identificado", imagemUrl: null, logoUrl: null },
            },
        };
        const html = render(<PatioCard card={semFoto} {...acoes} />);

        expect(html).toContain("ABC-1D23");
        expect(html).toContain("Não identificado");
        expect(html).toContain("Retomar serviço");
        // A silhueta é SVG com token de cor; sem URL, nenhum `<img>` de prévia é montado.
        expect(html).toContain("<svg");
        expect(html).not.toContain("/api/vehicles/preview/imagem");
    });

    // ── De quem é o carro ──────────────────────────────────────────────────
    //
    // O card não dizia. Quem olhava o pátio inteiro tinha de usar o filtro de mecânico para
    // descobrir de quem era cada carro — um toque e um recarregamento para uma informação que já
    // vinha no dado (`OsResumo.mecanico`).

    it("mostra o responsável pelo primeiro nome e com a cor de agenda dele", () => {
        const html = render(<PatioCard card={card} {...acoes} />);

        expect(html).toContain("Diego");
        // Nome completo não cabe dividindo a linha com a placa em 390 px.
        expect(html).not.toContain("Diego Nascimento</span>");
        // A cor é DADO, e vai em `style` — nunca em classe de tema.
        expect(html).toContain("#7C3AED");
    });

    it("sem responsável, diz que não tem — carro que ninguém pegou é informação", () => {
        const semMecanico = { ...card, os: { ...card.os, mecanico: null } };
        const html = render(<PatioCard card={semMecanico} {...acoes} />);

        expect(html).toContain("Sem responsável");
        expect(html).toContain("Retomar serviço");
    });

    it("mecânico sem cor cadastrada monta igual, só sem o anel", () => {
        const semCor = { ...card, os: { ...card.os, mecanico: { ...card.os.mecanico!, cor: null } } };
        const html = render(<PatioCard card={semCor} {...acoes} />);

        expect(html).toContain("Diego");
        expect(html).not.toContain("box-shadow");
    });

    // ── Atraso: uma tarja, não um chip ─────────────────────────────────────

    it("OS atrasada ganha a tarja de largura inteira e NÃO repete o prazo nos chips", () => {
        const html = render(<PatioCard card={{ ...card, os: { ...card.os, atrasada: true } }} {...acoes} />);

        expect(html).toContain("Atrasada");
        expect(html).toContain("venceu");
        expect(html).toContain("bg-error-primary");
        // O prazo calmo do canto direito sai: atraso e prazo são o mesmo fato.
        expect(html).not.toContain("ml-auto flex items-center gap-1 text-xs");
    });

    it("em dia, o prazo fica no canto e não existe tarja de atraso", () => {
        const html = render(<PatioCard card={card} {...acoes} />);

        expect(html).not.toContain("Atrasada");
        expect(html).toContain("ml-auto");
    });

    // ── Hierarquia ─────────────────────────────────────────────────────────

    it("as horas apontadas são um chip, e não uma linha própria", () => {
        const html = render(<PatioCard card={card} {...acoes} />);
        expect(html).toContain("apontados");
        expect(html).toContain("rounded-full");
    });

    it("recorta a foto pela parte de baixo do quadro (lataria e roda, não céu)", () => {
        const html = render(<PatioCard card={card} {...acoes} />);
        // Trava a decisão do banner: as fotos de catálogo deixam o carro na metade de baixo.
        // (`&` e `>` saem escapados no HTML.)
        expect(html).toContain("object-[50%_62%]");
        expect(html).toContain("[&amp;&gt;div]:rounded-none");
    });

    it("em leitura (recepção, gerente vendo o card de outra pessoa) não há ação nenhuma", () => {
        const html = render(<PatioCard card={card} {...acoes} readOnly />);

        expect(html).not.toContain("Retomar serviço");
        expect(html).not.toContain("Mais ações da OS");
        // Mas o card continua identificando o carro.
        expect(html).toContain("ABC-1D23");
        expect(html).toContain("Diego");
    });

    it("com cronômetro rodando mostra o cronômetro em vez do chip de horas", () => {
        const rodando = { ...card, cronometro: { ativo: true, inicioEm: "2026-12-12T12:00:00Z", minutosAcumulados: 95 } };
        const html = render(<PatioCard card={rodando} {...acoes} />);

        expect(html).toContain('role="timer"');
        expect(html).not.toContain("apontados");
    });

    it("sem queixa e sem itens o card não mostra blocos vazios", () => {
        const magro = {
            ...card,
            queixa: null,
            itensResumo: { total: 0, concluidos: 0, bloqueados: 0 },
            pedidosPeca: { abertos: 0, bloqueantes: 0 },
            cronometro: { ativo: false, inicioEm: null, minutosAcumulados: 0 },
        };
        const html = render(<PatioCard card={magro} {...acoes} />);

        expect(html).not.toContain("border-l-2");
        expect(html).not.toContain("itens");
        expect(html).toContain("Retomar serviço");
    });
});

const cargas: CargaDoMecanico[] = [
    { mecanicoId: "u-1", nome: "Diego Nascimento", cor: "#7C3AED", abertas: 2, emExecucao: 1 },
    { mecanicoId: "u-2", nome: "João Paulo", cor: null, abertas: 1, emExecucao: 0 },
    { mecanicoId: "u-3", nome: "Tiago", cor: "#0E7490", abertas: 0, emExecucao: 0 },
];

describe("CargaDeMecanicos", () => {
    it("é a carga E o filtro: um chip por mecânico, com a contagem do pátio inteiro", () => {
        const html = render(<CargaDeMecanicos cargas={cargas} mecanicoId={null} onChange={() => {}} />);

        expect(html).toContain("Todos");
        expect(html).toContain("Diego");
        expect(html).toContain("João");
        expect(html).toContain("Tiago");
        // Total = soma das abertas; o chip de quem não tem carro nenhum continua na fila.
        expect(html).toContain(">3<");
        expect(html).toContain(">0<");
    });

    it("o rótulo acessível conta a carga por extenso, inclusive o que está em execução", () => {
        const html = render(<CargaDeMecanicos cargas={cargas} mecanicoId={null} onChange={() => {}} />);

        expect(html).toContain("Diego Nascimento · 2 carros no pátio, 1 em execução");
        expect(html).toContain("João Paulo · 1 carro no pátio");
    });

    it("marca o escolhido com aria-pressed, e alvo de 44 px no toque", () => {
        const html = render(<CargaDeMecanicos cargas={cargas} mecanicoId="u-2" onChange={() => {}} />);

        expect(html).toContain('aria-pressed="true"');
        expect(html).toContain("min-h-11");
    });

    it("sem mecânico cadastrado não desenha fila nenhuma", () => {
        expect(render(<CargaDeMecanicos cargas={[]} mecanicoId={null} onChange={() => {}} />)).toBe("");
    });
});
