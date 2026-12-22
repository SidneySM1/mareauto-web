// A conta que ninguém digitou precisa se explicar.
//
// Uma dívida em nome da oficina não pode aparecer na lista sem dizer de onde veio — e o caminho de
// volta à origem tem de estar a um toque, senão a pessoa fica olhando um valor que não reconhece.
//
// UM SINAL SÓ, não dois. Cogitei Badge "Automática" + link e descartei: duas marcas na mesma célula
// competem e a tabela fica barulhenta. O ícone diz "não fui eu que digitei"; o link é como se
// chega na origem.
//
// NÃO usa `IconeMagico`: aquele é o selo do Radar e da IA, com degradê de varinha. Aqui não há IA
// nenhuma — é automação determinística, e reusar o selo prometeria o que a conta não é.
import { Zap } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import type { ContaAPagar } from "@/lib/api/financeiro-pagar";

export function SeloDeOrigem({ conta }: { conta: ContaAPagar }) {
    if (conta.origem === "Manual") return null;

    return (
        <span className="flex min-w-0 flex-wrap items-center gap-x-1 text-xs text-quaternary">
            <Zap className="size-3.5 shrink-0 text-fg-quaternary" aria-hidden="true" />
            <span className="shrink-0">Lançada pelo sistema</span>

            {conta.origemDescricao &&
                (conta.origemLink ? (
                    <>
                        <span aria-hidden="true">·</span>
                        <Button size="sm" color="link-color" className="min-h-11" href={conta.origemLink}>
                            {conta.origemDescricao}
                        </Button>
                    </>
                ) : (
                    <span className="min-w-0 truncate">· {conta.origemDescricao}</span>
                ))}
        </span>
    );
}
