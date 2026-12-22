// Anexo de comprovante, compartilhado pelos dois lados do caixa.
//
// Nasceu privado em `components/features/financeiro/payment-form.tsx` (pedido do dono: "pagamento
// externo, para ficar registrado, com comprovante opcional") e mudou de casa quando a BAIXA de
// conta a pagar passou a precisar do mesmo controle. Duplicar significaria duas implementações do
// mesmo `authApi.upload` dentro do mesmo módulo, e a segunda envelheceria sozinha.
//
// Sobe na hora para `POST /api/arquivos` e guarda só a CHAVE, que vai no corpo do pagamento. Subir
// antes de registrar é o que deixa o anexo opcional DE VERDADE: se a pessoa desistir do anexo, o
// pagamento entra igual; se o upload falhar, o pagamento também entra — o aviso aparece e o papel
// pode ser anexado depois.
import { useState } from "react";
import { Paperclip } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { authApi } from "@/lib/api/auth";
import { errorMessage } from "@/lib/api/client";
import { notify } from "@/lib/notify";

interface ComprovanteInputProps {
    chave: string | null;
    onChave: (chave: string | null) => void;
    isDisabled?: boolean;
    /** Troca a linha de apoio: o que se anexa ao receber e ao pagar não é a mesma coisa. */
    descricao?: string;
}

export function ComprovanteInput({ chave, onChave, isDisabled, descricao }: ComprovanteInputProps) {
    const [enviando, setEnviando] = useState(false);

    async function escolher(arquivo: File | null) {
        if (!arquivo) return;
        setEnviando(true);
        try {
            const enviado = await authApi.upload(arquivo);
            onChave(enviado.id);
            notify.success("Comprovante anexado");
        } catch (e) {
            notify.warning("Não deu para anexar o comprovante", errorMessage(e));
        } finally {
            setEnviando(false);
        }
    }

    return (
        <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-secondary">Comprovante (opcional)</span>

            {chave ? (
                <div className="flex flex-wrap items-center gap-2 rounded-lg bg-secondary px-3 py-2">
                    <Paperclip className="size-4 shrink-0 text-fg-quaternary" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-sm text-secondary">Comprovante anexado</span>
                    <Button size="sm" color="link-destructive" className="min-h-11" onClick={() => onChave(null)} isDisabled={isDisabled}>
                        Remover
                    </Button>
                </div>
            ) : (
                <label className="flex min-h-11 w-max cursor-pointer items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-secondary ring-1 ring-secondary ring-inset hover:bg-primary_hover">
                    <Paperclip className="size-4 text-fg-quaternary" aria-hidden="true" />
                    {enviando ? "Enviando…" : "Anexar comprovante"}
                    <input
                        type="file"
                        accept="image/*,application/pdf"
                        className="sr-only"
                        disabled={isDisabled || enviando}
                        onChange={(e) => escolher(e.target.files?.[0] ?? null)}
                    />
                </label>
            )}

            <p className="text-xs text-quaternary">
                {descricao ?? "Foto do comprovante do PIX, do depósito ou do recibo da maquininha. Dá para registrar sem."}
            </p>
        </div>
    );
}
