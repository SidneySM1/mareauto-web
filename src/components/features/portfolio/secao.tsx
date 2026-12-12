// Peças de layout que as seções da vitrine repetem. Fica num arquivo só porque a barra de salvar tem
// uma regra fácil de perder: no celular ela é `sticky bottom-0` (TELAS §0) — a tela é longa e o botão
// primário não pode ficar abaixo da dobra depois de cinco campos.
import type { ReactNode } from "react";
import { Button } from "@/components/base/buttons/button";
import { cx } from "@/utils/cx";

export interface SecaoProps {
    titulo: string;
    descricao?: ReactNode;
    /** Conteúdo no topo direito (selo, contador, botão secundário). */
    acao?: ReactNode;
    children: ReactNode;
    className?: string;
}

export function Secao({ titulo, descricao, acao, children, className }: SecaoProps) {
    return (
        <section className={cx("flex flex-col gap-4 rounded-xl bg-primary p-4 shadow-xs ring-1 ring-secondary lg:p-5", className)}>
            <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <h2 className="text-md font-semibold text-primary">{titulo}</h2>
                    {descricao && <p className="mt-0.5 text-sm text-tertiary">{descricao}</p>}
                </div>
                {acao && <div className="shrink-0">{acao}</div>}
            </header>
            {children}
        </section>
    );
}

export interface BarraDeSalvarProps {
    sujo: boolean;
    salvando?: boolean;
    podeEditar: boolean;
    onSalvar: () => void;
    onDescartar?: () => void;
    /** Linha de aviso/erro acima dos botões. */
    aviso?: ReactNode;
}

export function BarraDeSalvar({ sujo, salvando, podeEditar, onSalvar, onDescartar, aviso }: BarraDeSalvarProps) {
    if (!podeEditar) {
        return (
            <p className="rounded-lg bg-secondary px-3 py-2.5 text-sm text-tertiary">
                Você pode ver a vitrine e copiar o link, mas não alterá-la. Peça ao dono ou ao gerente da oficina.
            </p>
        );
    }

    return (
        <div className="sticky bottom-0 z-10 -mx-4 flex flex-col gap-2 border-t border-secondary bg-primary px-4 py-3 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0">
            {aviso}
            <div className="flex items-center justify-end gap-3">
                {sujo && onDescartar && (
                    <Button size="md" color="link-gray" className="min-h-11" isDisabled={salvando} onClick={onDescartar}>
                        Descartar
                    </Button>
                )}
                <Button
                    size="md"
                    className="min-h-11 flex-1 sm:flex-none"
                    isDisabled={!sujo || salvando}
                    isLoading={salvando}
                    showTextWhileLoading
                    onClick={onSalvar}
                >
                    Salvar
                </Button>
            </div>
        </div>
    );
}

/** Aviso em caixa amarela, com ícone. Usado pelo slug e pelo "fora do ar". */
export function Aviso({ children, tom = "atencao" }: { children: ReactNode; tom?: "atencao" | "erro" }) {
    return (
        <p
            role="alert"
            className={cx(
                "flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm",
                tom === "erro" ? "bg-error-primary text-error-primary" : "bg-warning-primary text-warning-primary",
            )}
        >
            {children}
        </p>
    );
}
