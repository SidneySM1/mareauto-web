// Baixa de conta a pagar (FIN-05), usada por /financeiro/a-pagar.
//
// Molde do `quitar-sheet`, com UMA diferença que não é detalhe: aqui existe DATA DO PAGAMENTO.
// Recebimento é lançado no ato, no balcão, com o cliente na frente; conta a pagar é lançada no dia
// seguinte, com o extrato bancário aberto. Sem o campo, todo desembolso entraria na data em que
// alguém digitou, e a conciliação com o banco nunca fecharia.
//
// Juros e desconto entram no DESEMBOLSO e nunca no principal: `saldo = valor − pago` precisa
// continuar valendo, senão aparece um terceiro valor para discordar dos outros dois.
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Wallet02 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { BottomSheet } from "@/components/shared/bottom-sheet";
import { ChipGroup } from "@/components/shared/chip-group";
import { ComprovanteInput } from "@/components/shared/comprovante-input";
import { MoneyInput } from "@/components/shared/money-input";
import { errorMessage } from "@/lib/api";
import { contasAPagarApi } from "@/lib/api/financeiro-pagar";
import type { ContaAPagar } from "@/lib/api/financeiro-pagar";
import { financeiroKeys } from "@/lib/api/financeiro";
import { estoqueKeys } from "@/lib/api/estoque";
import type { PaymentMethod } from "@/lib/api/types";
import { useAuth } from "@/lib/auth";
import { PAGAMENTO_FORMAS, PAGAMENTO_FORMA_LABELS, dataDeVencimento, hojeMaisDias, pedeReferencia } from "@/lib/labels/financeiro";
import { notify } from "@/lib/notify";
import { formatMoney } from "@/utils/money";

export interface PagarSheetProps {
    conta: ContaAPagar | null;
    open: boolean;
    onClose: () => void;
}

export function PagarSheet({ conta, open, onClose }: PagarSheetProps) {
    const { tenant } = useAuth();
    const queryClient = useQueryClient();

    const [metodo, setMetodo] = useState<PaymentMethod>("Pix");
    const [valor, setValor] = useState<number | null>(null);
    const [pagoEm, setPagoEm] = useState(hojeMaisDias(0));
    const [juros, setJuros] = useState<number | null>(null);
    const [referencia, setReferencia] = useState("");
    const [comprovante, setComprovante] = useState<string | null>(null);

    // Abrir para OUTRA conta recomeça: o valor é sempre o saldo daquela conta.
    useEffect(() => {
        if (!open || !conta) return;
        setMetodo("Pix");
        setValor(conta.saldo > 0 ? conta.saldo : null);
        setPagoEm(hojeMaisDias(0));
        setJuros(null);
        setReferencia("");
        setComprovante(null);
    }, [open, conta]);

    const pagar = useMutation({
        mutationFn: () =>
            contasAPagarApi.pagar(conta!.id, {
                metodo,
                valor,
                pagoEm,
                juros,
                referencia: referencia.trim() || null,
                comprovanteChave: comprovante,
                rowVersion: conta!.rowVersion,
            }),
        onSuccess: (atualizada) => {
            queryClient.invalidateQueries({ queryKey: financeiroKeys.todas(tenant?.id) });

            // Só quando veio de um pedido de compra: o pedido mostra que a conta dele foi paga.
            // Nunca `osKeys` — pagar o aluguel não mexe em OS nenhuma.
            if (conta?.origem === "PurchaseOrder") {
                queryClient.invalidateQueries({ queryKey: estoqueKeys.todas(tenant?.id) });
            }

            notify.success(
                atualizada.saldo > 0 ? "Pagamento parcial registrado" : "Conta paga",
                atualizada.saldo > 0
                    ? `Ainda faltam ${formatMoney(atualizada.saldo)}.`
                    : `${atualizada.descricao} · ${formatMoney(atualizada.valor)}.`,
            );
            onClose();
        },
        onError: (e) => notify.warning("Não deu para registrar o pagamento", errorMessage(e)),
    });

    if (!conta) return null;

    const acimaDoSaldo = valor !== null && valor > conta.saldo;
    const valorInvalido = valor === null || valor <= 0 || acimaDoSaldo;
    const dataValida = /^\d{4}-\d{2}-\d{2}$/.test(pagoEm);
    const parcial = valor !== null && valor > 0 && valor < conta.saldo;

    // Positivo = pagou depois do vencimento. Compara string ISO, que ordena igual à data.
    const atraso = dataValida && pagoEm > conta.vencimento;
    const adiantado = dataValida && pagoEm < conta.vencimento;

    return (
        <BottomSheet
            open={open}
            onClose={onClose}
            title="Pagar conta"
            description={`${conta.descricao} · ${conta.favorecido ?? conta.categoriaRotulo} · vence ${dataDeVencimento(conta.vencimento)} · saldo ${formatMoney(conta.saldo)}`}
            isDismissable={!pagar.isPending}
            footer={
                <div className="flex flex-col gap-2 sm:flex-row-reverse">
                    <Button
                        size="lg"
                        className="min-h-12 sm:w-48"
                        iconLeading={Wallet02}
                        isDisabled={valorInvalido || !dataValida}
                        isLoading={pagar.isPending}
                        onClick={() => pagar.mutate()}
                    >
                        Registrar pagamento
                    </Button>
                    <Button size="lg" color="secondary" className="min-h-12 sm:w-32" onClick={onClose} isDisabled={pagar.isPending}>
                        Voltar
                    </Button>
                </div>
            }
        >
            <div className="flex flex-col gap-4">
                <ChipGroup
                    aria-label="Como foi pago"
                    options={PAGAMENTO_FORMAS.map((forma) => ({ id: forma, label: PAGAMENTO_FORMA_LABELS[forma] }))}
                    value={metodo}
                    allowEmpty={false}
                    onChange={(v) => setMetodo((v as PaymentMethod) ?? "Pix")}
                />

                <MoneyInput
                    label="Valor pago"
                    value={valor}
                    onChange={setValor}
                    isRequired
                    isInvalid={acimaDoSaldo}
                    isDisabled={pagar.isPending}
                    hint={
                        acimaDoSaldo
                            ? "Maior que o saldo desta conta. Se pagou juros ou multa, lance a diferença no campo abaixo."
                            : parcial
                              ? "Aceita menos que o saldo: a conta continua aberta pela diferença."
                              : undefined
                    }
                />

                <Input
                    type="date"
                    label="Data do pagamento"
                    value={pagoEm}
                    onChange={setPagoEm}
                    isDisabled={pagar.isPending}
                    hint={atraso ? "Pago depois do vencimento." : adiantado ? "Pago antes de vencer." : undefined}
                />

                <MoneyInput
                    label="Juros e multa (opcional)"
                    value={juros}
                    onChange={setJuros}
                    isDisabled={pagar.isPending}
                    hint="Entra no que saiu do caixa, sem mexer no valor combinado da conta."
                />

                {pedeReferencia(metodo) && (
                    <Input
                        label="Referência"
                        value={referencia}
                        onChange={setReferencia}
                        placeholder="Opcional — autenticação, NSU, número do cheque"
                        isDisabled={pagar.isPending}
                    />
                )}

                <ComprovanteInput
                    chave={comprovante}
                    onChave={setComprovante}
                    isDisabled={pagar.isPending}
                    descricao="Foto do comprovante do PIX, do boleto pago ou do recibo. Dá para registrar sem."
                />
            </div>
        </BottomSheet>
    );
}
