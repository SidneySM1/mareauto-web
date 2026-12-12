// Rotas do módulo `portfolio` (PLANO §3). O integrador importa daqui em `main.tsx`.
//
// A rota pública fica SEPARADA porque entra FORA do `<AppLayout />`: `/port/:id` não tem sessão,
// nem sidebar, nem barra inferior — quem a abre é um cliente novo que recebeu o link no WhatsApp.
// Os `:id` que resolvem são o slug da vitrine, o id da filial ou o slug/id da oficina (a API aceita
// os três, ver `lib/api/portfolio.ts`).
//
import type { RouteObject } from "react-router";
import { Image03 } from "@untitledui/icons";
import type { NavItem } from "@/components/features/navigation/nav-items";
import { RoleGate } from "@/components/shared/role-gate";
import PortfolioPage from "@/pages/portfolio/index";
import PortfolioPublicoPage from "@/pages/public/portfolio";

/**
 * Rota pública da vitrine. Fora do `<AppLayout />` e sem `RoleGate`: não há papel a conferir, e a
 * própria chamada da API vai sem token (`noRefresh`), então um 401 aqui não dispara o fluxo de
 * renovação de sessão de ninguém.
 */
export const portfolioPublicRoutes: RouteObject[] = [{ path: "/port/:id", element: <PortfolioPublicoPage /> }];

/** Rotas internas (com sessão e AppLayout): a tela do criador da vitrine. */
export const portfolioRoutes: RouteObject[] = [
    {
        path: "/portfolio",
        element: (
            <RoleGate permission="portfolio.ver">
                <PortfolioPage />
            </RoleGate>
        ),
    },
];

/**
 * Grupo `comunicacao` e não `cadastros`: a vitrine é material que a oficina MANDA para o cliente,
 * como as Mensagens — não é cadastro de nada. "Vitrine" é como o dono chama a página; "portfólio"
 * fica na URL e no nome do módulo.
 */
export const portfolioNavItems: NavItem[] = [
    { key: "portfolio", label: "Vitrine", href: "/portfolio", icon: Image03, group: "comunicacao", permission: "portfolio.ver" },
];
