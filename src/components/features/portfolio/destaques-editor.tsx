// Destaques: as frases curtas que a vitrine mostra em cima dos serviços ("20 anos de bairro",
// "orçamento na hora"). No máximo `MAXIMO_DE_DESTAQUES` — o limite é o da API, importado dela, para
// não haver dois números na base discordando no dia em que um mudar.
import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { MAXIMO_DE_DESTAQUES } from "@/lib/api/portfolio";
import { notify } from "@/lib/notify";

/** Frase mais longa que isso não é destaque, é parágrafo — e quebra o cartão na vitrine. */
const MAXIMO_DE_LETRAS = 60;

export interface DestaquesEditorProps {
    destaques: string[];
    podeEditar: boolean;
    travado?: boolean;
    onChange: (destaques: string[]) => void;
}

export function DestaquesEditor({ destaques, podeEditar, travado, onChange }: DestaquesEditorProps) {
    const [novo, setNovo] = useState("");
    const cheio = destaques.length >= MAXIMO_DE_DESTAQUES;
    const bloqueado = !podeEditar || !!travado;

    function acrescentar() {
        const frase = novo.trim();
        if (!frase) return;
        if (cheio) {
            notify.warning("Limite de destaques", `São no máximo ${MAXIMO_DE_DESTAQUES} — apague um para entrar outro.`);
            return;
        }
        if (destaques.some((d) => d.toLowerCase() === frase.toLowerCase())) {
            notify.warning("Esse destaque já está na lista", frase);
            setNovo("");
            return;
        }
        onChange([...destaques, frase]);
        setNovo("");
    }

    function mover(indice: number, passo: -1 | 1) {
        const destino = indice + passo;
        if (destino < 0 || destino >= destaques.length) return;
        const lista = [...destaques];
        [lista[indice], lista[destino]] = [lista[destino], lista[indice]];
        onChange(lista);
    }

    return (
        <div className="flex flex-col gap-3">
            {podeEditar && (
                // `linha-de-filtros` (CONTEXTO §5.4): campo e botão com a MESMA altura de 44 px.
                <div className="linha-de-filtros flex flex-col items-stretch gap-2 sm:flex-row sm:items-end">
                    <Input
                        label="Novo destaque"
                        value={novo}
                        onChange={setNovo}
                        maxLength={MAXIMO_DE_LETRAS}
                        placeholder="Ex.: orçamento no mesmo dia"
                        isDisabled={bloqueado || cheio}
                        className="flex-1"
                        onKeyDown={(evento) => {
                            if (evento.key === "Enter") {
                                evento.preventDefault();
                                acrescentar();
                            }
                        }}
                    />
                    <Button
                        size="md"
                        color="secondary"
                        className="min-h-11 shrink-0"
                        iconLeading={Plus}
                        isDisabled={bloqueado || cheio || !novo.trim()}
                        onClick={acrescentar}
                    >
                        Acrescentar
                    </Button>
                </div>
            )}

            {destaques.length === 0 ? (
                <p className="text-sm text-tertiary">Nenhum destaque. A vitrine funciona sem eles — entram só o texto de apresentação e os serviços.</p>
            ) : (
                <ul className="flex flex-col gap-2">
                    {destaques.map((destaque, indice) => (
                        <li
                            key={`${destaque}-${indice}`}
                            className="flex min-h-11 items-center gap-2 rounded-lg bg-secondary py-1 pr-1 pl-3 text-sm text-secondary ring-1 ring-secondary"
                        >
                            <span className="min-w-0 flex-1 truncate">{destaque}</span>
                            {podeEditar && (
                                <>
                                    <BotaoDeLinha
                                        rotulo={`Subir ${destaque}`}
                                        icone={ArrowUp}
                                        desabilitado={bloqueado || indice === 0}
                                        onClick={() => mover(indice, -1)}
                                    />
                                    <BotaoDeLinha
                                        rotulo={`Descer ${destaque}`}
                                        icone={ArrowDown}
                                        desabilitado={bloqueado || indice === destaques.length - 1}
                                        onClick={() => mover(indice, 1)}
                                    />
                                    <BotaoDeLinha
                                        rotulo={`Remover ${destaque}`}
                                        icone={X}
                                        desabilitado={bloqueado}
                                        onClick={() => onChange(destaques.filter((_, i) => i !== indice))}
                                    />
                                </>
                            )}
                        </li>
                    ))}
                </ul>
            )}

            <p className="text-xs text-quaternary">
                {destaques.length} de {MAXIMO_DE_DESTAQUES} destaques. A ordem aqui é a ordem na vitrine.
            </p>
        </div>
    );
}

function BotaoDeLinha({
    rotulo,
    icone: Icone,
    desabilitado,
    onClick,
}: {
    rotulo: string;
    icone: React.FC<{ className?: string }>;
    desabilitado?: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            aria-label={rotulo}
            disabled={desabilitado}
            onClick={onClick}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-fg-quaternary outline-focus-ring hover:text-fg-secondary focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-40"
        >
            <Icone className="size-4" aria-hidden="true" />
        </button>
    );
}
