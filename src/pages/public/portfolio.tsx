// `/port/:id` · A VITRINE PÚBLICA da oficina (TELAS §3.33; API §26).
//
// Esta é a página que o dono cola no WhatsApp para um cliente que nunca foi lá. Quem abre não tem
// login, está no celular, em 4G, e provavelmente dentro do navegador embutido do WhatsApp. Isso
// manda em tudo aqui:
//
//  · ORDEM pela pergunta que a pessoa faz, nessa sequência: quem são vocês (capa + nome) → por que
//    vocês (headline, sobre, destaques) → VOCÊS FAZEM O QUE EU PRECISO? (serviços por categoria, o
//    coração da página) → onde fica e quando abre → falar com vocês.
//  · O BOTÃO DE WHATSAPP É FIXO no rodapé, com a mensagem já escrita. A conversão desta página é
//    uma conversa começada; se o botão morasse só no fim, metade das pessoas nunca o veria. Ele só
//    existe quando a API mandou `whatsapp` — botão que abre o `wa.me` de um número vazio é pior que
//    nenhum botão.
//  · 390 px é o alvo. Coluna única com `max-w-xl` (que acima de `sm` centraliza em vez de esticar a
//    linha de texto para 1200 px), `break-words` em tudo que vem do banco e `flex-wrap` em toda
//    linha de chips. Nada aqui rola na horizontal.
//  · `retry: false`: slug errado não melhora tentando de novo, e quem abriu ficaria olhando o giro.
//  · Nada depende de hover: a página inteira é texto visível e links de 44 px.
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageSmileCircle } from "@untitledui/icons";
import { useParams } from "react-router";
import { Button } from "@/components/base/buttons/button";
import { PublicCapa } from "@/components/features/portfolio/public-capa";
import { PublicCategorias, categoriasComServico } from "@/components/features/portfolio/public-categorias";
import { PublicContato } from "@/components/features/portfolio/public-contato";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { SkeletonCard } from "@/components/shared/skeleton-card";
import type { PortfolioPublico } from "@/lib/api/portfolio";
import { portfolioKeys, portfolioPublicoApi } from "@/lib/api/portfolio";
import { aplicarMetadados } from "@/lib/metadados";

/**
 * O que vai na ABA do navegador: o nome da oficina (com a filial quando houver), nunca só
 * "Maré Auto". Quem recebe o link costuma abrir três vitrines de três oficinas antes de decidir, e
 * o título da aba é o único rótulo que distingue uma da outra.
 *
 * Separado da página para ter teste: a suíte roda em Node sem DOM, então o efeito que ESCREVE o
 * título não roda — mas o que ele escreveria dá para conferir.
 */
export function tituloDaAba(dados: PortfolioPublico): string {
    return dados.filial ? `${dados.oficina} · ${dados.filial}` : dados.oficina;
}

/** A mensagem que já vai escrita na conversa — a pessoa só aperta enviar. */
export function mensagemDeWhatsApp(oficina: string): string {
    return `Olá! Vi o portfólio da ${oficina} e queria um orçamento.`;
}

export default function PortfolioPublicoPage() {
    const { id = "" } = useParams();

    const consulta = useQuery({
        queryKey: portfolioKeys.publico(id),
        queryFn: () => portfolioPublicoApi.ver(id),
        enabled: !!id,
        retry: false,
    });

    const dados = consulta.data ?? null;

    useEffect(() => {
        // `publica` NÃO é passado de propósito: diferente de `/p/*`, esta página não mostra dado de
        // cliente nenhum — é o catálogo que a oficina QUER divulgar. O `noindex` global do
        // `index.html` e o `X-Robots-Tag` do nginx continuam valendo para o app todo; no dia em que
        // a vitrine for servida para indexar, a mudança é lá e não aqui.
        return aplicarMetadados({
            titulo: dados ? tituloDaAba(dados) : null,
            descricao: dados?.headline ?? dados?.sobre ?? null,
        });
    }, [dados]);

    // A ORDEM destes dois: erro só quando NÃO há o que mostrar. Com a vitrine já na tela, uma
    // revalidação que falha (o 4G caiu no meio da rolagem) não pode apagar a lista de serviços e
    // pôr um aviso no lugar — a página continua de pé com o que já tinha.
    if (!dados && consulta.isError) {
        return (
            <Casca>
                {/* Texto de gente: "o link pode ter mudado" é o que de fato aconteceu quando a
                    oficina despublicou a vitrine ou trocou o slug. */}
                <ErrorState
                    title="Esta vitrine não está disponível"
                    description="O link pode ter mudado ou a oficina tirou a página do ar. Peça um novo para ela."
                    error={consulta.error}
                    onRetry={() => void consulta.refetch()}
                    isRetrying={consulta.isFetching}
                    className="rounded-xl bg-primary shadow-xs ring-1 ring-secondary ring-inset"
                />
            </Casca>
        );
    }

    if (!dados) {
        return (
            <Casca>
                <SkeletonCard lines={2} />
                <SkeletonCard lines={5} />
                <SkeletonCard lines={3} />
            </Casca>
        );
    }

    const comServico = categoriasComServico(dados.categorias);
    const linkDoWhatsApp = dados.whatsapp ? `https://wa.me/${dados.whatsapp}?text=${encodeURIComponent(mensagemDeWhatsApp(dados.oficina))}` : null;

    return (
        // `pb-28` quando há a barra fixa: sem isso o último bloco fica embaixo dela e a pessoa acha
        // que a página acabou antes do telefone.
        <main className={linkDoWhatsApp ? "min-h-dvh bg-secondary pb-28" : "min-h-dvh bg-secondary pb-8"}>
            <PublicCapa dados={dados} />

            <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-5">
                {(dados.headline || dados.sobre) && (
                    <section className="flex flex-col gap-2">
                        {dados.headline && <h2 className="text-display-xs font-semibold break-words text-primary">{dados.headline}</h2>}
                        {/* `whitespace-pre-line`: o "sobre" é escrito em parágrafos no painel. */}
                        {dados.sobre && <p className="text-md break-words whitespace-pre-line text-secondary">{dados.sobre}</p>}
                    </section>
                )}

                {dados.destaques.length > 0 && (
                    // Chips, não cartões: são frases de três ou quatro palavras ("Peças com nota",
                    // "Garantia de 90 dias"). Em cartão, cada uma viraria um bloco de 80 px de
                    // altura e as seis empurrariam os serviços duas telas para baixo. `flex-wrap`
                    // é o que faz isso caber em 390 px.
                    <ul aria-label="Destaques da oficina" className="flex flex-wrap gap-2">
                        {dados.destaques.map((destaque) => (
                            <li
                                key={destaque}
                                className="rounded-full bg-brand-primary px-3 py-1.5 text-sm font-medium break-words text-brand-secondary ring-1 ring-brand ring-inset"
                            >
                                {destaque}
                            </li>
                        ))}
                    </ul>
                )}

                {comServico.length > 0 ? (
                    <PublicCategorias categorias={dados.categorias} mostraPrecos={dados.mostraPrecos} />
                ) : (
                    // Vitrine publicada sem serviço visível acontece (a oficina escondeu tudo, ou
                    // ainda está montando o catálogo). A saída é a conversa, não um branco.
                    <EmptyState
                        title="Lista de serviços em atualização"
                        description={`A ${dados.oficina} ainda não publicou os serviços aqui. Chame no WhatsApp e ela passa o orçamento.`}
                        illustration={false}
                        compact
                        className="rounded-xl bg-primary shadow-xs ring-1 ring-secondary ring-inset"
                    />
                )}

                <PublicContato endereco={dados.endereco} horarios={dados.horarios} telefone={dados.telefone} />

                {/* O SÍMBOLO DO SISTEMA MORA AQUI, e não na capa (pedido do dono em 14/12/2026).
                    A capa é da OFICINA: pôr a marca do Maré Auto lá faria uma oficina qualquer
                    parecer se chamar Maré Auto. No rodapé ele diz a verdade — quem fez a vitrine —,
                    que é o mesmo lugar onde Linktree, Calendly e afins põem o deles.

                    `rel="noopener"` e alvo novo: a pessoa está no meio de escolher uma oficina; a
                    vitrine dela não pode ser substituída por um site de produto. */}
                <footer className="flex justify-center pt-1 pb-2">
                    <a
                        href="https://mareauto.site"
                        target="_blank"
                        rel="noreferrer noopener"
                        className="flex min-h-11 items-center gap-2 rounded-full px-3 text-xs text-tertiary outline-focus-ring transition hover:text-secondary focus-visible:outline-2"
                    >
                        <img src="/brand/logo.svg" alt="" className="h-4 w-auto opacity-70" />
                        <span>Vitrine feita com Maré Auto</span>
                    </a>
                </footer>
            </div>

            {linkDoWhatsApp && (
                <div className="fixed inset-x-0 bottom-0 z-20 border-t border-secondary bg-primary px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                    <div className="mx-auto w-full max-w-xl">
                        <Button size="xl" href={linkDoWhatsApp} target="_blank" rel="noreferrer" iconLeading={MessageSmileCircle} className="min-h-12 w-full">
                            Pedir orçamento no WhatsApp
                        </Button>
                    </div>
                </div>
            )}
        </main>
    );
}

/** Casca dos estados sem dado (carregando e erro): a mesma largura e o mesmo fundo da página cheia. */
function Casca({ children }: { children: React.ReactNode }) {
    return (
        <main className="min-h-dvh bg-secondary px-4 py-6">
            <div className="mx-auto flex w-full max-w-xl flex-col gap-4">{children}</div>
        </main>
    );
}
