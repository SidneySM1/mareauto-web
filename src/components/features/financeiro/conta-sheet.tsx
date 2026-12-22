// Lançar e editar conta a pagar (FIN-05) — avulsa ou fixa.
//
// A PALAVRA "RECORRÊNCIA" NÃO APARECE em lugar nenhum da tela. Quem lança a conta de luz não pensa
// em recorrência: pensa em "todo mês". A pergunta é "Com que frequência?", e a resposta "Uma vez"
// é o padrão — o caminho curto continua curto.
//
// FAVORECIDO É TEXTO LIVRE, e não um seletor de fornecedor: a oficina paga a Enel, o contador e o
// seguro, e nenhum deles é fornecedor de peça. Exigir cadastro para lançar a conta de luz é a
// fricção que faz a tela ser abandonada. O vínculo real só vem preenchido nas contas automáticas.
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Save01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Select } from "@/components/base/select/select";
import { BottomSheet } from "@/components/shared/bottom-sheet";
import { ChipGroup } from "@/components/shared/chip-group";
import { MoneyInput } from "@/components/shared/money-input";
import { errorMessage } from "@/lib/api";
import { camposComErro, temCampoDestacado } from "@/lib/api/campos-com-erro";
import { financeiroKeys } from "@/lib/api/financeiro";
import { contasAPagarApi } from "@/lib/api/financeiro-pagar";
import type { ContaAPagar } from "@/lib/api/financeiro-pagar";
import type { PayableRecurrence, PayableWeekendRule } from "@/lib/api/types";
import { useAuth } from "@/lib/auth";
import {
    CONTA_FIM_DE_SEMANA_LABELS,
    CONTA_PERIODICIDADES,
    CONTA_PERIODICIDADE_LABELS,
    MAX_VEZES_DA_CONTA_FIXA,
    OCORRENCIAS_NA_PREVIA,
    caiNoFimDeSemana,
    dataDeVencimento,
    diaQueNaoExisteEmTodoMes,
    hojeMaisDias,
    proximasOcorrencias,
} from "@/lib/labels/financeiro";
import { notify } from "@/lib/notify";
import { formatMoney } from "@/utils/money";

export interface ContaSheetProps {
    /** `null` = lançar uma conta nova. */
    conta: ContaAPagar | null;
    open: boolean;
    onClose: () => void;
}

type Limite = "sem_fim" | "vezes" | "data";

export function ContaSheet({ conta, open, onClose }: ContaSheetProps) {
    const { tenant } = useAuth();
    const queryClient = useQueryClient();
    const editando = conta !== null;

    const [descricao, setDescricao] = useState("");
    const [favorecido, setFavorecido] = useState("");
    const [valor, setValor] = useState<number | null>(null);
    const [vencimento, setVencimento] = useState(hojeMaisDias(0));
    const [categoriaId, setCategoriaId] = useState("");
    const [periodicidade, setPeriodicidade] = useState<"Once" | PayableRecurrence>("Once");
    const [limite, setLimite] = useState<Limite>("sem_fim");
    const [vezes, setVezes] = useState("12");
    const [terminaEm, setTerminaEm] = useState("");
    const [fimDeSemana, setFimDeSemana] = useState<PayableWeekendRule>("KeepDay");
    const [observacao, setObservacao] = useState("");
    const [erro, setErro] = useState<unknown>(null);
    const [corrigidos, setCorrigidos] = useState<Set<string>>(new Set());

    // As categorias vêm da API: são entidade por oficina, que renomeia e acrescenta.
    const categorias = useQuery({
        queryKey: financeiroKeys.categoriasDeDespesa(tenant?.id),
        queryFn: () => contasAPagarApi.categorias(),
        enabled: open,
        staleTime: 5 * 60_000,
    });

    const ativas = useMemo(() => (categorias.data ?? []).filter((c) => c.ativa), [categorias.data]);

    useEffect(() => {
        if (!open) return;
        setDescricao(conta?.descricao ?? "");
        setFavorecido(conta?.favorecido ?? "");
        setValor(conta?.valor ?? null);
        setVencimento(conta?.vencimento ?? hojeMaisDias(0));
        setCategoriaId(conta?.categoriaId ?? "");
        setPeriodicidade("Once");
        setLimite("sem_fim");
        setVezes("12");
        setTerminaEm("");
        setFimDeSemana("KeepDay");
        setObservacao(conta?.observacao ?? "");
        setErro(null);
        setCorrigidos(new Set());
    }, [open, conta]);

    // A categoria padrão só entra depois que a lista chega, e nunca sobrescreve a da conta editada.
    useEffect(() => {
        if (!open || categoriaId || ativas.length === 0) return;
        setCategoriaId(ativas[0].id);
    }, [open, categoriaId, ativas]);

    useEffect(() => setCorrigidos(new Set()), [erro]);

    const recorrente = periodicidade !== "Once";

    const previa = useMemo(() => {
        if (!recorrente || !/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) return [];
        return proximasOcorrencias(vencimento, periodicidade, OCORRENCIAS_NA_PREVIA, fimDeSemana);
    }, [recorrente, vencimento, periodicidade, fimDeSemana]);

    // O seletor de fim de semana só aparece quando alguma das próximas de fato cai em sábado ou
    // domingo: perguntar sempre seria mais um campo para quem não tem o problema.
    const temFimDeSemana = useMemo(() => {
        if (!recorrente || !/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) return false;
        return proximasOcorrencias(vencimento, periodicidade, OCORRENCIAS_NA_PREVIA, "KeepDay").some(caiNoFimDeSemana);
    }, [recorrente, vencimento, periodicidade]);

    // O retorno é `void`: as duas rotas devolvem coisas diferentes (uma conta, ou a regra com as
    // contas que nasceram dela) e a gaveta não usa nenhum dos dois — ela invalida e fecha.
    const salvar = useMutation<void, unknown, void>({
        mutationFn: async () => {
            if (recorrente) {
                await contasAPagarApi.criarFixa({
                    categoriaId,
                    descricao: descricao.trim(),
                    valor: valor ?? 0,
                    periodicidade,
                    inicio: vencimento,
                    diaDoMes: Number(vencimento.slice(8, 10)),
                    regraFimDeSemana: fimDeSemana,
                    fim: limite === "data" && terminaEm ? terminaEm : null,
                    ocorrencias: limite === "vezes" ? Number(vezes) : null,
                    favorecido: favorecido.trim() || null,
                    observacao: observacao.trim() || null,
                });
                return;
            }

            const dados = {
                categoriaId,
                descricao: descricao.trim(),
                vencimento,
                valor: valor ?? 0,
                favorecido: favorecido.trim() || null,
                observacao: observacao.trim() || null,
                rowVersion: conta?.rowVersion ?? null,
            };
            if (editando) await contasAPagarApi.atualizar(conta!.id, dados);
            else await contasAPagarApi.criar(dados);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: financeiroKeys.todas(tenant?.id) });
            notify.success(
                recorrente ? "Conta fixa criada" : editando ? "Conta atualizada" : "Conta lançada",
                recorrente ? "A próxima é criada sozinha conforme o mês vira." : undefined,
            );
            onClose();
        },
        onError: (e) => {
            setErro(e);
            if (temCampoDestacado(e)) notify.warning("Confira os campos destacados");
            else notify.warning("Não deu para salvar a conta", errorMessage(e));
        },
    });

    const erros = camposComErro(erro);
    const erroDoCampo = (campo: string) => (corrigidos.has(campo) ? undefined : erros[campo]);
    const limparCampo = (campo: string) => setCorrigidos((atual) => new Set(atual).add(campo));

    const descricaoInvalida = descricao.trim().length < 2;
    const valorInvalido = valor === null || valor <= 0;
    const vencimentoValido = /^\d{4}-\d{2}-\d{2}$/.test(vencimento);
    const vezesNumero = Number(vezes);
    const vezesInvalidas = recorrente && limite === "vezes" && !(vezesNumero >= 2 && vezesNumero <= MAX_VEZES_DA_CONTA_FIXA);
    const podeSalvar = !descricaoInvalida && !valorInvalido && vencimentoValido && !vezesInvalidas && !!categoriaId;

    // Editar uma conta que o sistema criou: valor e favorecido vêm da origem e divergir seria pior
    // que não poder mexer.
    const daOrigem = editando && conta!.origem !== "Manual";

    return (
        <BottomSheet
            open={open}
            onClose={onClose}
            size="tall"
            title={editando ? "Editar conta" : "Nova conta"}
            description={editando ? undefined : "O que a oficina paga: aluguel, energia, fornecedor, imposto."}
            isDismissable={!salvar.isPending}
            footer={
                <div className="flex flex-col gap-2 sm:flex-row-reverse">
                    <Button
                        size="lg"
                        className="min-h-12 sm:w-48"
                        iconLeading={editando ? Save01 : Plus}
                        isDisabled={!podeSalvar}
                        isLoading={salvar.isPending}
                        onClick={() => salvar.mutate()}
                    >
                        {editando ? "Salvar" : recorrente ? "Criar conta fixa" : "Lançar conta"}
                    </Button>
                    <Button size="lg" color="secondary" className="min-h-12 sm:w-32" onClick={onClose} isDisabled={salvar.isPending}>
                        Voltar
                    </Button>
                </div>
            }
        >
            <div className="flex flex-col gap-4">
                {daOrigem && (
                    <p className="rounded-lg bg-warning-primary px-3 py-2 text-sm text-warning-primary">
                        Esta conta veio de {conta!.origemDescricao ?? conta!.origemRotulo.toLowerCase()}. Valor e favorecido vêm de lá — aqui dá
                        para ajustar vencimento, categoria e observação.
                    </p>
                )}

                <Input
                    label="Conta"
                    value={descricao}
                    onChange={(v) => {
                        setDescricao(v);
                        limparCampo("descricao");
                    }}
                    placeholder="Ex.: Aluguel da oficina"
                    isRequired
                    isInvalid={!!erroDoCampo("descricao")}
                    hint={erroDoCampo("descricao")}
                    isDisabled={salvar.isPending}
                />

                <Input
                    label="Para quem"
                    value={favorecido}
                    onChange={(v) => {
                        setFavorecido(v);
                        limparCampo("favorecido");
                    }}
                    placeholder="Ex.: Imobiliária Centro, Enel, contador"
                    isInvalid={!!erroDoCampo("favorecido")}
                    hint={erroDoCampo("favorecido")}
                    isDisabled={salvar.isPending || daOrigem}
                />

                <MoneyInput label="Valor" value={valor} onChange={setValor} isRequired isDisabled={salvar.isPending || daOrigem} />

                <Input
                    type="date"
                    label="Vencimento"
                    value={vencimento}
                    onChange={setVencimento}
                    isRequired
                    isInvalid={!vencimentoValido}
                    isDisabled={salvar.isPending}
                />

                <Select
                    label="Categoria"
                    options={ativas.map((c) => ({ id: c.id, label: c.nome, supportingText: c.naturezaRotulo }))}
                    value={categoriaId}
                    onChange={(v) => setCategoriaId(String(v ?? ""))}
                    placeholder={categorias.isPending ? "Carregando…" : "Escolha a categoria"}
                    isRequired
                    isDisabled={salvar.isPending}
                />

                {/* ── Frequência ────────────────────────────────────────────────────────────── */}
                {!editando && (
                    <div className="flex flex-col gap-2">
                        <span className="text-sm font-medium text-secondary">Com que frequência?</span>
                        <ChipGroup
                            aria-label="Com que frequência"
                            options={[
                                { id: "Once", label: "Uma vez" },
                                ...CONTA_PERIODICIDADES.map((p) => ({ id: p, label: CONTA_PERIODICIDADE_LABELS[p] })),
                            ]}
                            value={periodicidade}
                            allowEmpty={false}
                            onChange={(v) => setPeriodicidade((v as "Once" | PayableRecurrence) ?? "Once")}
                        />
                        {recorrente && (
                            <p className="text-xs text-quaternary">
                                A próxima conta é criada sozinha conforme o mês vira. Você não precisa lançar de novo.
                            </p>
                        )}
                    </div>
                )}

                {recorrente && diaQueNaoExisteEmTodoMes(vencimento, periodicidade) && (
                    <p className="rounded-lg bg-secondary px-3 py-2 text-xs text-secondary">
                        Dia {Number(vencimento.slice(8, 10))} não existe em todo mês. Nos meses curtos a conta cai no último dia — 28, 29 ou 30 —
                        e <strong className="font-semibold">volta para o dia {Number(vencimento.slice(8, 10))}</strong> no mês seguinte.
                    </p>
                )}

                {recorrente && temFimDeSemana && (
                    <div className="flex flex-col gap-2">
                        <span className="text-sm font-medium text-secondary">Quando cair em sábado ou domingo</span>
                        <ChipGroup
                            aria-label="Quando cair em sábado ou domingo"
                            options={(["KeepDay", "PreviousBusinessDay", "NextBusinessDay"] as PayableWeekendRule[]).map((r) => ({
                                id: r,
                                label: CONTA_FIM_DE_SEMANA_LABELS[r],
                            }))}
                            value={fimDeSemana}
                            allowEmpty={false}
                            onChange={(v) => setFimDeSemana((v as PayableWeekendRule) ?? "KeepDay")}
                        />
                        <p className="text-xs text-quaternary">Boleto que vence no sábado pode ser pago na segunda sem multa.</p>
                    </div>
                )}

                {recorrente && (
                    <div className="flex flex-col gap-2">
                        <span className="text-sm font-medium text-secondary">Até quando?</span>
                        <ChipGroup
                            aria-label="Até quando"
                            options={[
                                { id: "sem_fim", label: "Sem data para acabar" },
                                { id: "vezes", label: "Por um número de vezes" },
                                { id: "data", label: "Até uma data" },
                            ]}
                            value={limite}
                            allowEmpty={false}
                            onChange={(v) => setLimite((v as Limite) ?? "sem_fim")}
                        />

                        {limite === "vezes" && (
                            <Input
                                type="number"
                                label="Quantas vezes"
                                value={vezes}
                                onChange={setVezes}
                                isInvalid={vezesInvalidas}
                                hint={`Entre 2 e ${MAX_VEZES_DA_CONTA_FIXA}.`}
                                isDisabled={salvar.isPending}
                            />
                        )}

                        {limite === "data" && (
                            <Input
                                type="date"
                                label="Última cobrança"
                                value={terminaEm}
                                onChange={setTerminaEm}
                                isDisabled={salvar.isPending}
                            />
                        )}
                    </div>
                )}

                {previa.length > 0 && (
                    <section className="flex flex-col gap-2 rounded-xl bg-secondary p-3">
                        <span className="text-xs font-semibold tracking-wide text-quaternary uppercase">Próximos vencimentos</span>
                        <ul className="flex flex-col gap-1">
                            {previa.map((data) => (
                                <li key={data} className="flex items-center justify-between gap-2 text-sm">
                                    <span className="text-secondary tabular-nums">{dataDeVencimento(data)}</span>
                                    <span className="font-medium text-primary tabular-nums">{formatMoney(valor ?? 0)}</span>
                                </li>
                            ))}
                        </ul>
                        <p className="text-xs text-quaternary">Só a primeira é criada agora. As seguintes aparecem conforme o mês vira.</p>
                    </section>
                )}

                <Input
                    label="Observação"
                    value={observacao}
                    onChange={setObservacao}
                    placeholder="Opcional"
                    isDisabled={salvar.isPending}
                />
            </div>
        </BottomSheet>
    );
}
