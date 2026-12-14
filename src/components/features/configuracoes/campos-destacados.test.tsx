// "CONFIRA OS CAMPOS DESTACADOS" TEM DE DESTACAR ALGUM CAMPO.
//
// Relato do dono em 13/12/2026, em /configuracoes: salvou com o CNPJ todo em zeros, levou
// "Confira os campos destacados" e — nas palavras dele — *"porém não destacou campo nenhum"*.
//
// O servidor estava certo o tempo todo. Medido contra a pilha local:
//
//     PUT /api/configuracoes/oficina   {"cnpj":"00000000000000"}
//     400 {"error":"Confira os campos destacados.","code":"validacao",
//          "fields":{"cnpj":"CNPJ inválido. Confira os 14 dígitos."}}
//
// O defeito era só da tela: das cinco abas de Configurações, a Oficina era a ÚNICA que não recebia
// o erro, então não tinha o que destacar. E o aviso prometia um destaque sem ter como saber se ele
// existia — mandar procurar o que não está lá é pior que um aviso genérico, porque a pessoa varre a
// tela inteira e conclui que o sistema travou.
//
// Esta suíte roda em Node sem DOM: o que se afirma é o HTML renderizado e as funções puras.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OficinaForm } from "@/components/features/configuracoes/oficina-form";
import { camposComErro, temCampoDestacado } from "@/lib/api/campos-com-erro";
import { ApiError } from "@/lib/api/client";
import type { ConfiguracoesCompletas } from "@/lib/api/configuracoes";
import { CFG_ROTULOS_DE_CAMPO } from "@/lib/labels/configuracoes";

/** O 400 que o servidor devolve de verdade para CNPJ só de zeros. */
const ERRO_DO_CNPJ = new ApiError(400, "Confira os campos destacados.", {
    error: "Confira os campos destacados.",
    code: "validacao",
    fields: { cnpj: "CNPJ inválido. Confira os 14 dígitos." },
});

describe("o mapa de campos recusados", () => {
    it("lê o `fields` do 400", () => {
        expect(camposComErro(ERRO_DO_CNPJ)).toEqual({ cnpj: "CNPJ inválido. Confira os 14 dígitos." });
        expect(temCampoDestacado(ERRO_DO_CNPJ)).toBe(true);
    });

    it("erro sem campo não inventa nenhum", () => {
        // 500, rede fora, timeout: não há campo culpado, e apontar um mandaria a pessoa corrigir o
        // que está certo.
        const semCampo = new ApiError(500, "Erro inesperado.", { error: "Erro inesperado.", code: "erro" });

        expect(camposComErro(semCampo)).toEqual({});
        expect(temCampoDestacado(semCampo)).toBe(false);
    });

    it("o que não é ApiError devolve mapa vazio sem estourar", () => {
        expect(camposComErro(new Error("rede fora"))).toEqual({});
        expect(camposComErro(null)).toEqual({});
        expect(camposComErro(undefined)).toEqual({});
    });
});

describe("os nomes que o aviso mostra", () => {
    it("fala o rótulo da tela, não o nome do campo da API", () => {
        // "cnpj, nomeFantasia" é nome de programador numa mensagem lida por quem cuida da oficina.
        expect(CFG_ROTULOS_DE_CAMPO.cnpj).toBe("CNPJ");
        expect(CFG_ROTULOS_DE_CAMPO.nomeFantasia).toBe("Nome fantasia");
        expect(CFG_ROTULOS_DE_CAMPO.telefone).toBe("WhatsApp da oficina");
    });

    it("todo campo que o formulário envia tem rótulo", () => {
        // Trava contra o campo novo que entra no corpo e sai no aviso com o nome cru.
        for (const campo of ["nome", "nomeFantasia", "cnpj", "telefone", "email", "logradouro", "numero", "complemento", "bairro", "cidade", "uf", "cep"]) {
            expect(CFG_ROTULOS_DE_CAMPO[campo], `falta rótulo para \`${campo}\``).toBeTruthy();
        }
    });
});

/** Configuração mínima para a aba Oficina renderizar. */
const DADOS = {
    oficina: {
        nome: "Maré Auto Demo",
        nomeFantasia: "Maré Auto Demo",
        cnpj: null,
        telefone: "5585999990000",
        email: null,
        logoUrl: null,
        timezone: "America/Sao_Paulo",
        slug: "demo",
        endereco: { logradouro: null, numero: null, complemento: null, bairro: null, cidade: null, uf: null, cep: null },
    },
} as unknown as ConfiguracoesCompletas;

/** O formulário tem um `useMutation` (envio do logo), então precisa do provedor mesmo sem rede. */
const comProvedor = (no: React.ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{no}</QueryClientProvider>);

const render = (erro?: unknown) => comProvedor(<OficinaForm dados={DADOS} podeEditar salvando={false} avisos={[]} erro={erro} onSalvar={() => {}} />);

describe("a aba Oficina destaca o campo que o servidor recusou", () => {
    it("o motivo do servidor aparece NA TELA, junto do campo", () => {
        // É isto que faltava: a explicação existia na resposta e morria no caminho.
        expect(render(ERRO_DO_CNPJ)).toContain("CNPJ inválido. Confira os 14 dígitos.");
    });

    it("sem erro, nenhuma mensagem de recusa aparece", () => {
        const html = render(undefined);

        expect(html).not.toContain("CNPJ inválido");
        // E as dicas normais continuam: o campo recusado empresta o lugar da dica, não o apaga.
        expect(html).toContain("Usado nas mensagens quando preenchido.");
    });

    it("erro de rede não pinta campo nenhum", () => {
        expect(render(new Error("Falha de rede"))).not.toContain("CNPJ inválido");
    });

    it("a dica do campo cede lugar ao motivo da recusa", () => {
        // Mostrar "Usado nas mensagens quando preenchido." embaixo de um campo recusado esconderia
        // justamente a informação que resolve.
        const html = comProvedor(
            <OficinaForm
                dados={DADOS}
                podeEditar
                salvando={false}
                avisos={[]}
                erro={new ApiError(400, "x", { error: "x", code: "validacao", fields: { nomeFantasia: "Nome fantasia longo demais." } })}
                onSalvar={() => {}}
            />,
        );

        expect(html).toContain("Nome fantasia longo demais.");
        expect(html).not.toContain("Usado nas mensagens quando preenchido.");
    });
});
