// Rotas do módulo `orcamento` (PLANO §3). O integrador importa daqui em `main.tsx`:
//   MODULE_ROUTES.push(...orcamentoRoutes)              → dentro do <AppLayout />
//   MODULE_PUBLIC_ROUTES.push(...orcamentoPublicRoutes) → FORA do AppLayout (sem sessão)
//
// O módulo NÃO tem item de menu: o orçamento vive dentro da OS (não existe orçamento sem OS), então
// não há `orcamentoNavItems` — nada a mesclar em `nav-items.ts`.
//
// IMPORTA: o `registerOsTab` abaixo roda no IMPORT deste arquivo. É assim que a aba "Orçamento"
// aparece em `/os/:id` sem o módulo `os` conhecer este módulo (PLANO §3.23). Se o integrador
// esquecer de importar as rotas em `main.tsx`, a aba simplesmente não aparece — e nada quebra.
import { Navigate, type RouteObject, useParams } from "react-router";
import { RoleGate } from "@/components/shared/role-gate";
import { registerOsTab } from "@/lib/os-extensions";
import OrcamentoPage from "@/pages/orcamento/orcamento";
import { QuoteTab } from "@/pages/orcamento/quote-tab";
import PublicOsOrcamentoPage from "@/pages/public/os-orcamento";

/** Aba do detalhe da OS: Resumo 10 · **Orçamento 20** · Execução 30 (ordens de `os-extensions.ts`). */
registerOsTab({
    key: "orcamento",
    label: "Orçamento",
    element: <QuoteTab />,
    permission: "os.ver",
    order: 20,
});

/** Rotas internas (com sessão e AppLayout), já com o RoleGate da sua permissão. */
export const orcamentoRoutes: RouteObject[] = [
    {
        path: "/os/:id/orcamento",
        element: (
            <RoleGate permission="os.ver">
                <OrcamentoPage />
            </RoleGate>
        ),
    },
];

/**
 * O endereço CURTO do botão do WhatsApp, que só redireciona para a página de verdade.
 *
 * Existe por uma limitação da Meta: num botão de URL dinâmico a variável tem de ser o FIM do
 * endereço, então `https://…/p/os/{{1}}/orcamento` não é aceito — o template aprovado é
 * `https://…/p/orcamento/{{1}}`, com o token da OS no fim.
 *
 * Em 15/12/2026 essa rota não existia e o botão "Ver o orçamento" não levava a lugar nenhum. O
 * dono tocou nele, achou que tinha aprovado, e do lado da oficina o orçamento seguia "Enviado" —
 * sem erro, sem aviso, sem nada. É o pior tipo de defeito: os dois lados acham que deu certo.
 */
function OrcamentoPeloBotaoDoWhatsApp() {
    const { token } = useParams();
    return <Navigate to={`/p/os/${token}/orcamento`} replace />;
}

/**
 * Rotas públicas (TELAS §3.32): sem sessão, FORA do <AppLayout />. É o link que vai no WhatsApp do
 * cliente para ele aprovar item por item.
 */
export const orcamentoPublicRoutes: RouteObject[] = [
    { path: "/p/os/:token/orcamento", element: <PublicOsOrcamentoPage /> },
    { path: "/p/orcamento/:token", element: <OrcamentoPeloBotaoDoWhatsApp /> },
];
