// O LINK, no topo e grande. É o que a pessoa vem buscar aqui: ela monta a vitrine uma vez e depois
// só volta para copiar o endereço e colar no WhatsApp. Por isso "Copiar" e "Abrir" ficam antes de
// qualquer campo, e o valor fica à mostra ao lado do botão (quando `navigator.clipboard` falha em
// http, o jeito é selecionar na mão).
//
// O interruptor de publicado vive aqui, junto do link, porque é a mesma pergunta: "esse endereço
// abre?". Fora do ar a tela DIZ em palavras que o link não abre para ninguém — "Fora do ar" sozinho
// deixa a pessoa achando que é só um rótulo de rascunho e manda o link do mesmo jeito.
import { Eye, Link01, LinkExternal01 } from "@untitledui/icons";
import { Badge } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { Toggle } from "@/components/base/toggle/toggle";
import { CopyButton } from "@/components/shared/copy-button";
import type { PortfolioEditavel } from "@/lib/api/portfolio";
import { Aviso } from "./secao";

export interface LinkDaVitrineProps {
    dados: PortfolioEditavel;
    podeEditar: boolean;
    publicando: boolean;
    onPublicar: (publicado: boolean) => void;
}

export function LinkDaVitrine({ dados, podeEditar, publicando, onPublicar }: LinkDaVitrineProps) {
    return (
        <section className="flex flex-col gap-4 rounded-xl bg-primary p-4 shadow-xs ring-1 ring-secondary lg:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-md font-semibold text-primary">Link da vitrine</h2>
                        <Badge size="sm" color={dados.publicado ? "success" : "gray"}>
                            {dados.publicado ? "No ar" : "Fora do ar"}
                        </Badge>
                    </div>
                    <p className="text-sm text-tertiary">
                        Cole no WhatsApp, no Instagram ou no Google. O cliente vê os serviços que você deixou visíveis — e nada mais.
                    </p>
                </div>

                <Toggle
                    size="md"
                    aria-label="Publicar a vitrine"
                    label={dados.publicado ? "Publicada" : "Fora do ar"}
                    isSelected={dados.publicado}
                    isDisabled={!podeEditar || publicando}
                    onChange={onPublicar}
                />
            </div>

            <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 rounded-lg bg-secondary px-3 py-2.5">
                    <Link01 className="size-4 shrink-0 text-fg-quaternary" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate font-mono text-sm text-secondary">{dados.urlPublica}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                    <CopyButton texto={dados.urlPublica} rotulo="Copiar link" size="md" color="primary" />
                    <Button
                        size="md"
                        color="secondary"
                        className="min-h-11"
                        iconLeading={LinkExternal01}
                        href={dados.urlPublica}
                        target="_blank"
                        rel="noreferrer"
                    >
                        Abrir
                    </Button>
                </div>
            </div>

            {!dados.publicado && (
                <Aviso>
                    <span>
                        Fora do ar, este link não abre para ninguém: quem receber vê uma página de vitrine indisponível. Ligue “Publicada” quando quiser que ele
                        funcione.
                    </span>
                </Aviso>
            )}

            {dados.visualizacoes > 0 && (
                <p className="flex items-center gap-1.5 text-sm text-tertiary">
                    <Eye className="size-4 shrink-0 text-fg-quaternary" aria-hidden="true" />
                    {dados.visualizacoes === 1 ? "1 visualização" : `${dados.visualizacoes.toLocaleString("pt-BR")} visualizações`}
                    {dados.ultimaVisualizacaoEm && ` · última em ${new Date(dados.ultimaVisualizacaoEm).toLocaleDateString("pt-BR")}`}
                </p>
            )}
        </section>
    );
}
