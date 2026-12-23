// Salário de uma pessoa da equipe (FIN-05).
//
// NÃO É FOLHA DE PAGAMENTO, e a tela diz isso em voz alta. O sistema repete o valor que alguém
// definiu; não calcula nada. Hora extra, falta, adiantamento e encargo dependem do ponto e do
// contador — e um salário que o sistema calcula errado é pior que salário nenhum, porque alguém
// paga o chute.
//
// Por que a gaveta existe em vez de um campo solto na linha: salário é dado sensível e é o único
// da tela de equipe que outra pessoa não deve ler por cima do ombro numa lista aberta.
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Repeat01, Save01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Toggle } from "@/components/base/toggle/toggle";
import { BottomSheet } from "@/components/shared/bottom-sheet";
import { MoneyInput } from "@/components/shared/money-input";
import { errorMessage } from "@/lib/api";
import { equipeApi } from "@/lib/api/equipe";
import type { Membro } from "@/lib/api/equipe";
import { financeiroKeys } from "@/lib/api/financeiro";
import { useAuth } from "@/lib/auth";
import { dataDeVencimento } from "@/lib/labels/financeiro";
import { notify } from "@/lib/notify";

export interface SalarioSheetProps {
    membro: Membro | null;
    open: boolean;
    onClose: () => void;
}

export function SalarioSheet({ membro, open, onClose }: SalarioSheetProps) {
    const { tenant } = useAuth();
    const queryClient = useQueryClient();

    const [valor, setValor] = useState<number | null>(null);
    const [dia, setDia] = useState("5");
    const [gerarContaFixa, setGerarContaFixa] = useState(true);

    useEffect(() => {
        if (!open || !membro) return;
        setValor(membro.salarioMensal);
        setDia(String(membro.diaDoPagamento ?? 5));
        // Já tem conta fixa: o padrão passa a ser NÃO criar outra — e, como a criação é
        // idempotente, nem haveria outra. O desligado aqui é honestidade, não proteção.
        setGerarContaFixa(!membro.temContaFixaDeSalario);
    }, [open, membro]);

    const salvar = useMutation<string | null, unknown, void>({
        mutationFn: async () => {
            const diaNumero = Number(dia);
            await equipeApi.atualizar(membro!.id, {
                salarioMensal: valor ?? 0,
                diaDoPagamento: Number.isFinite(diaNumero) ? diaNumero : null,
            });

            if (!gerarContaFixa || !valor) return null;

            const conta = await equipeApi.gerarContaFixaDeSalario(membro!.id, { valor, diaDoPagamento: diaNumero });
            return conta.primeiroVencimento;
        },
        onSuccess: (proximo) => {
            // Prefixo do módulo inteiro, como a tela de equipe já faz: lista, membro e perfil.
            queryClient.invalidateQueries({ queryKey: ["equipe", tenant?.id ?? null] });
            queryClient.invalidateQueries({ queryKey: financeiroKeys.todas(tenant?.id) });
            notify.success(
                proximo ? "Salário salvo e conta fixa criada" : "Salário salvo",
                proximo ? `A primeira vence em ${dataDeVencimento(proximo)}.` : undefined,
            );
            onClose();
        },
        onError: (e) => notify.warning("Não deu para salvar o salário", errorMessage(e)),
    });

    if (!membro) return null;

    const diaNumero = Number(dia);
    const diaInvalido = !Number.isFinite(diaNumero) || diaNumero < 1 || diaNumero > 31;
    const valorInvalido = valor !== null && valor < 0;

    return (
        <BottomSheet
            open={open}
            onClose={onClose}
            title="Salário"
            description={`${membro.nome} · ${membro.papelRotuloCompleto}`}
            isDismissable={!salvar.isPending}
            footer={
                <div className="flex flex-col gap-2 sm:flex-row-reverse">
                    <Button
                        size="lg"
                        className="min-h-12 sm:w-40"
                        iconLeading={gerarContaFixa && valor ? Repeat01 : Save01}
                        isDisabled={diaInvalido || valorInvalido}
                        isLoading={salvar.isPending}
                        onClick={() => salvar.mutate()}
                    >
                        Salvar
                    </Button>
                    <Button size="lg" color="secondary" className="min-h-12 sm:w-32" onClick={onClose} isDisabled={salvar.isPending}>
                        Voltar
                    </Button>
                </div>
            }
        >
            <div className="flex flex-col gap-4">
                <p className="rounded-lg bg-secondary px-3 py-2 text-xs text-secondary">
                    O sistema <strong className="font-semibold">repete este valor</strong> todo mês. Ele não calcula folha: hora extra, falta e
                    encargo dependem do ponto e do contador. Mudou o salário, mude aqui — vale para a frente.
                </p>

                <MoneyInput
                    label="Salário ou pró-labore mensal"
                    value={valor}
                    onChange={setValor}
                    isDisabled={salvar.isPending}
                    hint="Deixe zerado para limpar."
                />

                <Input
                    type="number"
                    label="Dia do pagamento"
                    value={dia}
                    onChange={setDia}
                    isInvalid={diaInvalido}
                    hint={diaInvalido ? "Use um dia entre 1 e 31." : "Em mês curto, cai no último dia e volta no seguinte."}
                    isDisabled={salvar.isPending}
                />

                <label className="flex items-start gap-3">
                    <Toggle
                        size="sm"
                        isSelected={gerarContaFixa}
                        isDisabled={salvar.isPending || !valor}
                        onChange={setGerarContaFixa}
                        aria-label="Criar a conta fixa deste salário"
                    />
                    <span className="flex flex-col gap-0.5">
                        <span className="text-sm font-medium text-secondary">Criar a conta fixa</span>
                        <span className="text-xs text-quaternary">
                            {membro.temContaFixaDeSalario
                                ? "Esta pessoa já tem conta fixa de salário. Criar de novo não duplica — atualiza a que existe."
                                : "O salário aparece todo mês em A pagar, sem ninguém lançar. Desligado, o valor fica só registrado aqui e NÃO vira conta."}
                        </span>
                    </span>
                </label>
            </div>
        </BottomSheet>
    );
}
