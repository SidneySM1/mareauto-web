// Capa da vitrine pública (`/port/:id`) — o cumprimento da oficina para quem acabou de tocar no
// link no WhatsApp.
//
// DUAS VERSÕES do mesmo bloco, e a única diferença é o fundo:
//  · com `capaUrl`, a foto da oficina com um véu escuro por cima. O véu não é enfeite: foto de
//    fachada quase sempre tem céu no topo, e nome branco sobre céu claro não se lê. O véu é escuro
//    nos dois temas de propósito — ele é sombra sobre a foto, não cor de tema;
//  · sem `capaUrl`, o bloco da marca (`bg-brand-section`), que no claro é petróleo e no escuro é o
//    cinza do tema. É o par que casa com `text-primary_on-brand` nos dois.
//
// A ALTURA É CURTA (160 px no celular, 224 px acima de `sm`) porque a capa é cumprimento e não
// conteúdo: quem abriu o link quer ver os serviços, e a primeira categoria precisa começar antes da
// dobra em 390×640. Capa de tela cheia faria a pessoa rolar para descobrir que há uma lista.
import type { PortfolioPublico } from "@/lib/api/portfolio";
import { cx } from "@/utils/cx";

export interface PublicCapaProps {
    dados: PortfolioPublico;
}

export function PublicCapa({ dados }: PublicCapaProps) {
    const { oficina, filial, logoUrl, capaUrl } = dados;

    return (
        <header
            className={cx(
                "relative isolate flex min-h-40 flex-col justify-end overflow-hidden px-4 pt-10 pb-5 sm:min-h-56",
                // Sem foto, o fundo da marca. Com foto, o véu já escurece e um fundo por baixo não
                // apareceria nunca.
                !capaUrl && "bg-brand-section",
            )}
        >
            {capaUrl && (
                <>
                    {/* `alt=""`: a foto é decoração da capa — quem usa leitor de tela quer o NOME da
                        oficina, que vem no <h1> logo abaixo, não "foto da fachada". */}
                    <img src={capaUrl} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
                    <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-black/80 via-black/45 to-black/20" />
                </>
            )}

            <div className="mx-auto flex w-full max-w-xl items-center gap-3">
                {logoUrl && (
                    // Fundo claro atrás da logo: logo de oficina costuma ser PNG escuro e sumiria
                    // tanto no véu quanto no petróleo.
                    <img src={logoUrl} alt="" className="size-14 shrink-0 rounded-xl bg-primary object-contain p-1.5 ring-1 ring-secondary ring-inset" />
                )}
                {/* `min-w-0` + `break-words`: "Auto Center Maré Pneus e Suspensão" em 390 px tem de
                    quebrar, não empurrar a logo para fora da tela. */}
                <div className="flex min-w-0 flex-col gap-0.5">
                    <h1 className="text-xl font-semibold break-words text-primary_on-brand sm:text-display-xs">{oficina}</h1>
                    {/* A filial só vem preenchida quando a oficina tem mais de um endereço — e aí o
                        cliente PRECISA saber de qual unidade é esta vitrine. */}
                    {filial && <p className="text-sm font-medium break-words text-secondary_on-brand">{filial}</p>}
                </div>
            </div>
        </header>
    );
}
