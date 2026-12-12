// Os serviços da vitrine pública, agrupados por categoria — o CORAÇÃO da página `/port/:id`.
//
// Decisões que valem explicar:
//
//  · CATEGORIA VAZIA NÃO APARECE. O backend pode mandar a categoria com a lista vazia (a oficina
//    escondeu os serviços dela, um por um, em vez de esconder a categoria). Um título "Suspensão"
//    seguido de nada faz a vitrine parecer quebrada; some com o título.
//
//  · PREÇO. `mostraPrecos` é a decisão da oficina e esta tela não a contorna:
//      – desligado → NENHUM preço, e um recado único acima da lista dizendo onde o valor sai;
//      – ligado e `preco` preenchido → o valor;
//      – ligado e `preco` nulo → "Orçamento na oficina". Não é "sob consulta" escrito em cima de um
//        número que não existe: é o que de fato acontece com serviço cujo valor depende da peça e
//        do estado do carro.
//
//  · LISTA, não grade de cartões. Em 390 px a grade de cartões dá uma coluna de qualquer jeito, e
//    cada cartão gasta 16 px de borda e 12 px de sombra por serviço. Uma oficina com 30 serviços
//    viraria 30 telas de rolagem. A lista com divisor lê igual e ocupa um terço.
//
//  · Garantia e tempo entram DISCRETOS (linha de 12 px embaixo do nome, com ícone), porque são o
//    argumento de venda do serviço, não o seu título.
import { Clock, ShieldTick } from "@untitledui/icons";
import type { CategoriaDoPortfolio, ServicoDoPortfolio } from "@/lib/api/portfolio";

/** "R$ 320,00" — a vitrine mostra o valor cheio; "a partir de" seria promessa que a API não faz. */
export function precoDoServico(valor: number): string {
    return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** "45 min" / "1h30" — o tempo como o balcão fala. */
export function tempoDoServico(minutos: number): string {
    if (minutos < 60) return `${minutos} min`;
    const horas = Math.floor(minutos / 60);
    const resto = minutos % 60;
    return resto === 0 ? `${horas}h` : `${horas}h${String(resto).padStart(2, "0")}`;
}

/**
 * "Garantia de 90 dias ou 10.000 km" — e com só um dos dois, só o que existe.
 * Devolve `null` quando a oficina não declarou garantia: inventar "sem garantia" seria pior que calar.
 */
export function garantiaDoServico(dias: number | null, km: number | null): string | null {
    const partes: string[] = [];
    if (dias) partes.push(dias === 1 ? "1 dia" : `${dias.toLocaleString("pt-BR")} dias`);
    if (km) partes.push(`${km.toLocaleString("pt-BR")} km`);
    return partes.length > 0 ? `Garantia de ${partes.join(" ou ")}` : null;
}

/** Só as categorias que de fato têm serviço para mostrar. */
export function categoriasComServico(categorias: CategoriaDoPortfolio[]): CategoriaDoPortfolio[] {
    return categorias.filter((categoria) => categoria.servicos.length > 0);
}

export interface PublicCategoriasProps {
    categorias: CategoriaDoPortfolio[];
    mostraPrecos: boolean;
}

export function PublicCategorias({ categorias, mostraPrecos }: PublicCategoriasProps) {
    const visiveis = categoriasComServico(categorias);
    if (visiveis.length === 0) return null;

    return (
        <section aria-labelledby="portfolio-servicos" className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
                <h2 id="portfolio-servicos" className="text-lg font-semibold text-primary">
                    O que fazemos
                </h2>
                {!mostraPrecos && (
                    // O recado fica AQUI, uma vez, e não repetido em cada linha: trinta vezes
                    // "consulte" é ruído, e o cliente só precisa saber onde o número sai.
                    <p className="text-sm text-tertiary">Os valores são fechados na oficina, depois de olhar o veículo.</p>
                )}
            </div>

            {visiveis.map((categoria) => (
                <div key={categoria.nome} className="flex flex-col gap-1 rounded-xl bg-primary p-4 shadow-xs ring-1 ring-secondary ring-inset">
                    <h3 className="text-sm font-semibold break-words text-brand-secondary uppercase">{categoria.nome}</h3>
                    <ul className="flex flex-col divide-y divide-secondary">
                        {categoria.servicos.map((servico) => (
                            <PublicServico key={servico.id} servico={servico} mostraPrecos={mostraPrecos} />
                        ))}
                    </ul>
                </div>
            ))}
        </section>
    );
}

function PublicServico({ servico, mostraPrecos }: { servico: ServicoDoPortfolio; mostraPrecos: boolean }) {
    const garantia = garantiaDoServico(servico.garantiaDias, servico.garantiaKm);

    return (
        <li className="flex flex-col gap-1 py-3 first:pt-1 last:pb-1">
            {/* `items-baseline` + `gap-3`: o preço alinha com a primeira linha do nome mesmo quando o
                nome quebra em duas, que é o normal em 390 px. */}
            <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 flex-1 text-md font-medium break-words text-primary">{servico.nome}</p>
                {mostraPrecos &&
                    (servico.preco !== null ? (
                        <span className="shrink-0 text-md font-semibold text-primary tabular-nums">{precoDoServico(servico.preco)}</span>
                    ) : (
                        // Texto, não número: o valor deste serviço realmente não existe antes de ver o carro.
                        <span className="shrink-0 text-xs font-medium text-tertiary">Orçamento na oficina</span>
                    ))}
            </div>

            {servico.descricao && <p className="text-sm break-words text-tertiary">{servico.descricao}</p>}

            {(servico.tempoMinutos || garantia) && (
                // `flex-wrap`: com garantia de dias E de km o par não cabe numa linha de 390 px.
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-quaternary">
                    {servico.tempoMinutos ? (
                        <span className="inline-flex items-center gap-1">
                            <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                            {tempoDoServico(servico.tempoMinutos)}
                        </span>
                    ) : null}
                    {garantia && (
                        <span className="inline-flex items-center gap-1">
                            <ShieldTick className="size-3.5 shrink-0" aria-hidden="true" />
                            {garantia}
                        </span>
                    )}
                </p>
            )}
        </li>
    );
}
