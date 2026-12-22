// Capa da vitrine pública (`/port/:id`) — o cumprimento da oficina para quem acabou de tocar no
// link no WhatsApp.
//
// TRÊS VERSÕES do mesmo bloco, e a diferença é só o fundo:
//  · com `capaUrl`, a foto da oficina com um véu escuro por cima. O véu não é enfeite: foto de
//    fachada quase sempre tem céu no topo, e nome branco sobre céu claro não se lê. O véu é escuro
//    nos dois temas de propósito — ele é sombra sobre a foto, não cor de tema;
//  · sem foto, um GRADIENTE da marca com um brilho de canto e uma trama de pontos. Era um bloco de
//    cor chapada até 14/12/2026, e chapado numa página que abre em tela cheia de celular parece
//    "página não carregou" — o dono resumiu pedindo "detalhes a mais, um gradient";
//  · a trama e o brilho são `::before`/`::after` em `aria-hidden`, então leitor de tela não vê nada
//    disso e o peso é zero (nenhuma imagem baixada).
//
// A ALTURA É CURTA (160 px no celular, 224 px acima de `sm`) porque a capa é cumprimento e não
// conteúdo: quem abriu o link quer ver os serviços, e a primeira categoria precisa começar antes da
// dobra em 390×640. Capa de tela cheia faria a pessoa rolar para descobrir que há uma lista.
import type { PortfolioPublico } from "@/lib/api/portfolio";
import { cx } from "@/utils/cx";

export interface PublicCapaProps {
    dados: PortfolioPublico;
}

/**
 * As INICIAIS da oficina, para quando ela não subiu logo.
 *
 * Duas letras, das duas primeiras palavras que não são conectivo ("Auto Center Maré Pneus" → "AC",
 * "Oficina do Zé" → "OZ"). Sem isso, a capa sem logo fica com um nome solto e nenhuma âncora
 * visual — e um quadrado vazio seria pior que nada.
 *
 * <b>Não é a marca do Maré Auto de propósito.</b> Esta página é a vitrine DA OFICINA; pôr o símbolo
 * do sistema aqui faria uma oficina qualquer parecer se chamar Maré Auto. O símbolo do sistema tem
 * lugar próprio, no rodapé da página ("Feito com Maré Auto"). Oficina que quiser a própria marca no
 * topo sobe a logo em Configurações › Oficina, e ela entra aqui.
 */
export function iniciaisDaOficina(nome: string): string {
    const ignorar = new Set(["de", "do", "da", "dos", "das", "e", "&", "-"]);
    const palavras = nome
        .trim()
        .split(/\s+/)
        .filter((p) => p.length > 0 && !ignorar.has(p.toLowerCase()));

    const letras = (palavras.length > 0 ? palavras : [nome.trim() || "?"]).slice(0, 2).map((p) => p[0] ?? "");
    return letras.join("").toUpperCase() || "?";
}

export function PublicCapa({ dados }: PublicCapaProps) {
    const { oficina, filial, logoUrl, capaUrl, totalDeServicos } = dados;

    return (
        <header
            className={cx(
                "relative isolate flex min-h-40 flex-col justify-end overflow-hidden px-4 pt-10 pb-5 sm:min-h-56",
                // Sem foto, o gradiente da marca. Com foto, o véu já escurece e um fundo por baixo
                // não apareceria nunca.
                !capaUrl && "bg-linear-135 from-brand-700 via-brand-600 to-brand-800",
            )}
        >
            {capaUrl ? (
                <>
                    {/* `alt=""`: a foto é decoração da capa — quem usa leitor de tela quer o NOME da
                        oficina, que vem no <h1> logo abaixo, não "foto da fachada". */}
                    <img src={capaUrl} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
                    <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-black/80 via-black/45 to-black/20" />
                </>
            ) : (
                <>
                    {/* O BRILHO DE CANTO dá profundidade ao gradiente sem custar requisição: é um
                        radial branco a 12%, que some no escuro e não compete com o texto. */}
                    <div
                        aria-hidden="true"
                        className="absolute -top-24 -right-16 -z-10 size-64 rounded-full bg-white/12 blur-3xl"
                    />
                    {/* A TRAMA DE PONTOS, em 10% de branco. É o mesmo recurso da landing page: uma
                        textura que o olho registra e não lê, para o bloco não parecer área vazia. */}
                    <div
                        aria-hidden="true"
                        className="absolute inset-0 -z-10 opacity-[0.14]"
                        style={{
                            backgroundImage: "radial-gradient(currentColor 1px, transparent 1px)",
                            backgroundSize: "14px 14px",
                            color: "#fff",
                        }}
                    />
                </>
            )}

            <div className="mx-auto flex w-full max-w-xl items-center gap-3">
                {logoUrl ? (
                    // Fundo claro atrás da logo: logo de oficina costuma ser PNG escuro e sumiria
                    // tanto no véu quanto no gradiente.
                    <img src={logoUrl} alt="" className="size-14 shrink-0 rounded-xl bg-primary object-contain p-1.5 ring-1 ring-secondary ring-inset" />
                ) : (
                    <span
                        aria-hidden="true"
                        className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-white/15 text-lg font-semibold text-primary_on-brand ring-1 ring-white/30 ring-inset backdrop-blur-sm"
                    >
                        {iniciaisDaOficina(oficina)}
                    </span>
                )}
                {/* `min-w-0` + `break-words`: "Auto Center Maré Pneus e Suspensão" em 390 px tem de
                    quebrar, não empurrar a logo para fora da tela. */}
                <div className="flex min-w-0 flex-col gap-0.5">
                    <h1 className="text-xl font-semibold break-words text-primary_on-brand sm:text-display-xs">{oficina}</h1>
                    {/* A filial só vem preenchida quando a oficina tem mais de um endereço — e aí o
                        cliente PRECISA saber de qual unidade é esta vitrine. */}
                    {filial ? (
                        <p className="text-sm font-medium break-words text-secondary_on-brand">{filial}</p>
                    ) : (
                        totalDeServicos > 0 && (
                            // O NÚMERO JÁ VINHA NA RESPOSTA e não aparecia em lugar nenhum. Dito
                            // aqui, ele responde na primeira olhada a pergunta que trouxe a pessoa
                            // ("vocês fazem o que eu preciso?") antes mesmo de ela rolar a lista.
                            <p className="text-sm font-medium text-secondary_on-brand">
                                {totalDeServicos} {totalDeServicos === 1 ? "serviço na lista" : "serviços na lista"}
                            </p>
                        )
                    )}
                </div>
            </div>
        </header>
    );
}
