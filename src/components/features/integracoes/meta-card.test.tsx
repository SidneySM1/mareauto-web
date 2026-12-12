// TESTE DE RENDER do card da Meta (WhatsApp Cloud API).
//
// POR QUE ELE EXISTE: na onda passada uma tela subiu EM BRANCO e nenhum teste pegou, porque os
// testes cobriam só rótulo e cliente de API. A causa foi um componente que LANÇA ao montar. Este
// card é cheio de react-aria (`Input`, `Toggle`, `Button`), então o render é o único teste que
// denuncia isso antes de alguém abrir o navegador.
//
// Como se renderiza sem jsdom: `renderToStaticMarkup` do `react-dom/server`. Não há navegador aqui,
// então os efeitos não rodam — por isso o estado "conectado" entra pelo cache do TanStack Query, do
// mesmo jeito que `pages/configuracoes/index.test.tsx` faz.
//
// O quinto caso é o que mais importa: NENHUM segredo pode aparecer no HTML. O backend só devolve
// `{configurado, final4}`, e o card não pode "ajudar" imprimindo valor nenhum.
import { StrictMode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { MetaCard } from "@/components/features/integracoes/meta-card";
import { type MetaDetalhe, integracoesKeys } from "@/lib/api/integracoes";

const TENANT_ID = "11111111-1111-1111-1111-111111111111";

// Valores que NÃO podem sair no HTML em nenhum caso.
const TOKEN_FALSO = "EAAG-token-permanente-do-sistema-9999";
const APP_SECRET_FALSO = "d41d8cd98f00b204e9800998ecf8427e";
const VERIFY_FALSO = "verify-token-super-secreto-7777";

// `useAuth` exige o AuthProvider (que mexe em localStorage) e `notify` importa o sonner, que quer
// `document`. Os dois são da fundação e não são o que este teste verifica.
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

function detalhe(sobrescreve: Partial<MetaDetalhe> = {}): MetaDetalhe {
    return {
        provider: "meta",
        rotulo: "WhatsApp Cloud API (Meta)",
        hint: "Canal oficial da Meta para falar com o cliente.",
        enabled: true,
        config: { phoneNumberId: "123456789012345", wabaId: "987654321098765", apiVersion: "v21.0" },
        segredos: {
            token: { configurado: true, final4: "9999" },
            appSecret: { configurado: true, final4: "427e" },
            webhookVerifyToken: { configurado: true, final4: "7777" },
        },
        status: "Ok",
        statusDetail: null,
        lastCheckedAt: "2026-12-12T12:00:00Z",
        extras: {
            numero: "5585999990000",
            nomeVerificado: "Maré Auto Centro Automotivo",
            qualidade: "GREEN",
            webhookUrl: "https://api.mareauto.site/api/webhooks/meta/mare-auto",
        },
        disponivel: true,
        teste: null,
        ...sobrescreve,
    };
}

/** Renderiza o card; `dados` entra no cache para o estado "conectado" aparecer sem efeitos. */
function render(dados?: MetaDetalhe) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    if (dados) client.setQueryData(integracoesKeys.detalheMeta(TENANT_ID), dados);

    return renderToStaticMarkup(
        <StrictMode>
            <QueryClientProvider client={client}>
                <MetaCard />
            </QueryClientProvider>
        </StrictMode>,
    );
}

describe("MetaCard", () => {
    it("monta sem dado nenhum e diz o que falta, em vez de ficar em branco", () => {
        const html = render();

        expect(html).toContain("WhatsApp Cloud API (Meta)");
        expect(html).toContain("Não configurada");
        expect(html).toContain("ID do número");
        // O recado da divisão de canais não depende de configuração: é o que explica a convivência.
        expect(html).toContain("não tem envio para grupo");
        expect(html.length).toBeGreaterThan(200);
    });

    it("conectado, mostra o número formatado e o nome que o cliente vê como remetente", () => {
        const html = render(detalhe());

        // Formatado, e não os dígitos crus: esta linha existe para a pessoa CONFERIR o número.
        expect(html).toContain("(85) 99999-0000");
        expect(html).toContain("Maré Auto Centro Automotivo");
        expect(html).toContain("Funcionando");
        expect(html).toContain("Qualidade alta");
    });

    it("qualidade RED aparece com destaque de erro, e não como uma linha qualquer", () => {
        const html = render(detalhe({ extras: { ...detalhe().extras, qualidade: "RED" } }));

        expect(html).toContain("Qualidade do número em vermelho");
        expect(html).toContain("bg-error-primary");
        expect(html).toContain("text-error-primary");
        // E o caso saudável NÃO pinta nada de vermelho.
        expect(render(detalhe())).not.toContain("Qualidade do número em vermelho");
    });

    it("mostra a URL do webhook para copiar e colar no painel da Meta", () => {
        const html = render(detalhe());

        expect(html).toContain("https://api.mareauto.site/api/webhooks/meta/mare-auto");
        expect(html).toContain("Copiar URL");
    });

    it("avisa que mensagem iniciada pela oficina exige template aprovado", () => {
        const html = render(detalhe());

        expect(html).toContain("template aprovado");
        expect(html).toContain("24 h");
    });

    it("NENHUM segredo sai no HTML — só o final de quatro dígitos", () => {
        // O detalhe do servidor nunca traz o valor; aqui o teste simula alguém que, por descuido,
        // devolvesse os segredos em `config`/`extras`: o card não pode imprimir isso.
        // `phoneNumberId` vazio deixa o formulário ABERTO, então os três campos de segredo (e os
        // `<input>` deles) entram no HTML — é onde um valor vazaria.
        const vazado = detalhe({
            config: { phoneNumberId: "", wabaId: "987654321098765", apiVersion: "v21.0", token: TOKEN_FALSO },
            extras: {
                ...detalhe().extras,
                token: TOKEN_FALSO,
                appSecret: APP_SECRET_FALSO,
                webhookVerifyToken: VERIFY_FALSO,
            },
        });
        const html = render(vazado);

        expect(html).toContain("Token permanente");
        expect(html).not.toContain(TOKEN_FALSO);
        expect(html).not.toContain(APP_SECRET_FALSO);
        expect(html).not.toContain(VERIFY_FALSO);
        // Campo de segredo nasce vazio e escondido: "deixar em branco" significa "mantenha".
        expect(html).toContain('type="password"');
        // O final4 é o único rastro permitido.
        expect(html).toContain("termina em 9999");

        // E com o card já configurado (formulário fechado) também não há rastro nenhum.
        const fechado = render(detalhe({ extras: { ...detalhe().extras, token: TOKEN_FALSO } }));
        expect(fechado).not.toContain(TOKEN_FALSO);
    });
});
