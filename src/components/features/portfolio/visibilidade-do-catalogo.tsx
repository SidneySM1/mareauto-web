// Visibilidade do catálogo — o coração da tela.
//
// A lista de serviços NÃO é digitada aqui: ela É o catálogo ativo da oficina. O que esta seção faz é
// ESCONDER o que não deve aparecer na vitrine (o serviço de contrato de frota, o reparo que só a
// matriz faz, a categoria que está desativada na prática). Quem cadastra serviço é o Catálogo; quem
// escolhe o que o cliente vê é aqui.
//
// A tela fala "visível" e a API guarda "oculto" — a inversão fica em `formulario.tsx`, em função
// pura e testada. Este componente só liga e desliga interruptores.
import { Eye, EyeOff } from "@untitledui/icons";
import { Toggle } from "@/components/base/toggle/toggle";
import type { CategoriaEditavel, ServicoEditavel } from "@/lib/api/portfolio";
import { formatMoney } from "@/utils/money";

export interface VisibilidadeDoCatalogoProps {
    categorias: readonly CategoriaEditavel[];
    servicos: readonly ServicoEditavel[];
    /** nome da categoria → VISÍVEL. */
    categoriasVisiveis: Record<string, boolean>;
    /** id do serviço → VISÍVEL. */
    servicosVisiveis: Record<string, boolean>;
    mostraPrecos: boolean;
    podeEditar: boolean;
    travado?: boolean;
    onCategoria: (nome: string, visivel: boolean) => void;
    onServico: (id: string, visivel: boolean) => void;
}

/** Sem categoria no cadastro, o serviço ainda tem de aparecer em algum lugar da tela. */
const SEM_CATEGORIA = "Sem categoria";

export function VisibilidadeDoCatalogo({
    categorias,
    servicos,
    categoriasVisiveis,
    servicosVisiveis,
    mostraPrecos,
    podeEditar,
    travado,
    onCategoria,
    onServico,
}: VisibilidadeDoCatalogoProps) {
    const bloqueado = !podeEditar || !!travado;

    // Ordem das categorias é a do servidor; serviço com categoria fora da lista cai num grupo final.
    const grupos = [
        ...categorias.map((categoria) => ({
            nome: categoria.nome,
            quantos: categoria.servicos,
            temInterruptor: true,
            itens: servicos.filter((s) => s.categoria === categoria.nome),
        })),
    ];
    const orfaos = servicos.filter((s) => !categorias.some((c) => c.nome === s.categoria));
    if (orfaos.length > 0) grupos.push({ nome: SEM_CATEGORIA, quantos: orfaos.length, temInterruptor: false, itens: orfaos });

    if (servicos.length === 0) {
        return (
            <p className="text-sm text-tertiary">
                O catálogo da oficina está vazio, então não há o que mostrar na vitrine. Cadastre os serviços em Catálogo — eles aparecem aqui sozinhos.
            </p>
        );
    }

    return (
        <div className="flex flex-col gap-4">
            {grupos.map((grupo) => {
                const categoriaVisivel = grupo.temInterruptor ? categoriasVisiveis[grupo.nome] !== false : true;

                return (
                    <div key={grupo.nome} className="flex flex-col gap-3 rounded-lg bg-secondary p-3 ring-1 ring-secondary">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex min-w-0 flex-col gap-0.5">
                                <p className="text-sm font-semibold text-primary">{grupo.nome}</p>
                                <p className="text-xs text-tertiary">{grupo.quantos === 1 ? "1 serviço" : `${grupo.quantos} serviços`}</p>
                            </div>
                            {grupo.temInterruptor && (
                                <Toggle
                                    size="sm"
                                    switchFirst
                                    aria-label={`Mostrar a categoria ${grupo.nome} na vitrine`}
                                    label={categoriaVisivel ? "Aparece" : "Escondida"}
                                    isSelected={categoriaVisivel}
                                    isDisabled={bloqueado}
                                    onChange={(valor) => onCategoria(grupo.nome, valor)}
                                />
                            )}
                        </div>

                        {!categoriaVisivel && (
                            <p className="flex items-center gap-1.5 text-xs text-tertiary">
                                <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
                                Categoria escondida: nada dela aparece na vitrine, nem os serviços ligados abaixo.
                            </p>
                        )}

                        <ul className="flex flex-col divide-y divide-secondary border-t border-secondary">
                            {grupo.itens.map((servico) => {
                                const visivel = servicosVisiveis[servico.id] !== false;
                                return (
                                    <li key={servico.id} className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2">
                                        <div className="flex min-w-0 flex-1 items-center gap-2">
                                            {visivel && categoriaVisivel ? (
                                                <Eye className="size-4 shrink-0 text-fg-quaternary" aria-hidden="true" />
                                            ) : (
                                                <EyeOff className="size-4 shrink-0 text-fg-quaternary" aria-hidden="true" />
                                            )}
                                            <span
                                                className={
                                                    visivel && categoriaVisivel
                                                        ? "min-w-0 truncate text-sm text-primary"
                                                        : "min-w-0 truncate text-sm text-quaternary"
                                                }
                                            >
                                                {servico.nome}
                                            </span>
                                            {mostraPrecos && <span className="shrink-0 text-xs text-tertiary">{formatMoney(servico.preco)}</span>}
                                        </div>
                                        <Toggle
                                            size="sm"
                                            aria-label={`Mostrar ${servico.nome} na vitrine`}
                                            isSelected={visivel}
                                            isDisabled={bloqueado || !categoriaVisivel}
                                            onChange={(valor) => onServico(servico.id, valor)}
                                        />
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                );
            })}
        </div>
    );
}
