// Seletor de vitrine, só quando a oficina é multifilial: `portfolioApi.lista()` devolve uma vitrine
// por filial, e cada uma tem slug, link e visibilidade próprios.
//
// Com UMA vitrine este componente não é nem montado (quem decide é a página). Mostrar um seletor de
// um item só é ruído — e pior: faz a oficina de endereço único achar que há outra vitrine escondida
// em algum lugar.
import { ChipGroup } from "@/components/shared/chip-group";
import type { PortfolioNaLista } from "@/lib/api/portfolio";

export interface SeletorDeVitrineProps {
    vitrines: readonly PortfolioNaLista[];
    selecionadaId: string;
    onSelecionar: (id: string) => void;
}

/** Nome da vitrine na interface: a filial, ou o slug quando a filial não tem nome. */
export function nomeDaVitrine(vitrine: Pick<PortfolioNaLista, "filialNome" | "slug">): string {
    return vitrine.filialNome?.trim() || vitrine.slug;
}

export function SeletorDeVitrine({ vitrines, selecionadaId, onSelecionar }: SeletorDeVitrineProps) {
    const selecionada = vitrines.find((v) => v.id === selecionadaId);

    return (
        <section className="flex flex-col gap-3 rounded-xl bg-primary p-4 shadow-xs ring-1 ring-secondary lg:p-5">
            <div className="flex flex-col gap-1">
                <h2 className="text-md font-semibold text-primary">Vitrine de qual unidade?</h2>
                <p className="text-sm text-tertiary">
                    Cada unidade tem a vitrine, o link e o catálogo visível dela. O que você muda aqui vale só para a unidade escolhida.
                </p>
            </div>

            <ChipGroup
                aria-label="Unidade da vitrine que está sendo editada"
                allowEmpty={false}
                value={selecionadaId}
                onChange={(id) => id && onSelecionar(id)}
                options={vitrines.map((v) => ({
                    id: v.id,
                    label: `${nomeDaVitrine(v)} · ${v.publicado ? "no ar" : "fora do ar"}`,
                }))}
            />

            {selecionada && (
                <p className="text-sm text-secondary">
                    Editando a vitrine de <span className="font-semibold text-primary">{nomeDaVitrine(selecionada)}</span> ·{" "}
                    {selecionada.servicos === 1 ? "1 serviço no catálogo" : `${selecionada.servicos} serviços no catálogo`}
                </p>
            )}
        </section>
    );
}
