// Quem está com o quê — e o filtro na MESMA peça (EXE-01, API §9 `cargas`).
//
// O que havia: uma linha de texto corrido ("Diego 0 · João 1 · Tiago 1") embaixo de um `Select` de
// mecânico. Dois problemas. O primeiro é que a linha não era clicável: para ver os carros do João
// você lia o nome ali e ia procurar o mesmo nome dentro do `Select` — duas peças para uma intenção.
// O segundo é que texto corrido não tem alvo de toque nenhum, e esta tela é tocada com luva.
//
// Agora a carga É o filtro: um chip por mecânico, com a cor de agenda da pessoa, o avatar e quantos
// carros estão com ela. Toca e filtra; toca em "Todos" e volta. A contagem vem do servidor para o
// pátio INTEIRO (`CargasAsync` ignora o filtro), então os chips não mudam quando um está escolhido —
// quem filtrou continua vendo a carga de todo mundo, que é a razão de olhar essa linha.
//
// A fila rola na horizontal no celular (`overflow-x-auto`, o mesmo recurso da `FilterBar`): com dez
// mecânicos, quebrar em três fileiras de 44 px empurraria os cards para fora da tela.
import { Avatar } from "@/components/base/avatar/avatar";
import { iniciaisDoNome } from "@/components/shared/customer-avatar";
import type { CargaDoMecanico } from "@/lib/api/execucao";
import { cx } from "@/utils/cx";

export interface CargaDeMecanicosProps {
    cargas: CargaDoMecanico[];
    /** `null` = todos os mecânicos. */
    mecanicoId: string | null;
    onChange: (mecanicoId: string | null) => void;
    className?: string;
}

export function CargaDeMecanicos({ cargas, mecanicoId, onChange, className }: CargaDeMecanicosProps) {
    if (cargas.length === 0) return null;

    const total = cargas.reduce((soma, c) => soma + c.abertas, 0);

    return (
        <div
            role="group"
            aria-label="Filtrar o pátio por mecânico"
            className={cx(
                "-mx-4 scrollbar-hide! flex max-w-[calc(100%+2rem)] items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:max-w-full sm:flex-wrap sm:px-0",
                className,
            )}
        >
            <Chip
                selecionado={!mecanicoId}
                onClick={() => onChange(null)}
                rotulo="Todos"
                contagem={total}
                descricao={`Todos os mecânicos · ${total} ${total === 1 ? "carro" : "carros"} no pátio`}
            />

            {cargas.map((carga) => (
                <Chip
                    key={carga.mecanicoId}
                    selecionado={mecanicoId === carga.mecanicoId}
                    onClick={() => onChange(carga.mecanicoId === mecanicoId ? null : carga.mecanicoId)}
                    rotulo={primeiroNome(carga.nome)}
                    contagem={carga.abertas}
                    cor={carga.cor}
                    iniciais={iniciaisDoNome(carga.nome)}
                    descricao={
                        `${carga.nome} · ${carga.abertas} ${carga.abertas === 1 ? "carro" : "carros"} no pátio` +
                        (carga.emExecucao > 0 ? `, ${carga.emExecucao} em execução` : "")
                    }
                />
            ))}
        </div>
    );
}

/** "Diego Nascimento" → "Diego": é assim que se chama alguém na oficina, e é o que cabe no chip. */
function primeiroNome(nome: string) {
    return nome.trim().split(/\s+/)[0] || nome;
}

function Chip({
    selecionado,
    onClick,
    rotulo,
    contagem,
    cor,
    iniciais,
    descricao,
}: {
    selecionado: boolean;
    onClick: () => void;
    rotulo: string;
    contagem: number;
    cor?: string | null;
    iniciais?: string;
    descricao: string;
}) {
    return (
        <button
            type="button"
            aria-pressed={selecionado}
            aria-label={descricao}
            title={descricao}
            onClick={onClick}
            // Mesma linguagem dos chips da `FilterBar` (pílula, 44 px no toque, 36 px no desktop):
            // duas filas de filtro empilhadas têm de parecer a mesma família de controle.
            className={cx(
                "flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full py-1 pr-2 pl-1.5 text-sm font-semibold whitespace-nowrap outline-focus-ring transition duration-100 ease-linear focus-visible:outline-2 focus-visible:outline-offset-2 lg:min-h-9",
                selecionado ? "bg-brand-solid text-white" : "bg-primary text-secondary ring-1 ring-primary ring-inset hover:bg-primary_hover",
            )}
        >
            {iniciais ? (
                // A cor é DADO (`AppUser.CalendarColor`), não cor de tema: vai em `style`, como na
                // agenda. Anel de `box-shadow` para não mexer no layout de quem não tem cor.
                <span className="inline-flex shrink-0 rounded-full" style={cor ? { boxShadow: `0 0 0 2px ${cor}` } : undefined}>
                    <Avatar size="xs" alt="" initials={iniciais} />
                </span>
            ) : null}
            {rotulo}
            <span className={cx("rounded-full px-1.5 text-xs tabular-nums", selecionado ? "bg-white/25" : "bg-secondary")}>{contagem}</span>
        </button>
    );
}
