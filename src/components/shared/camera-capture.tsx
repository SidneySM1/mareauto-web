// CameraCapture — botão único que abre a câmera traseira no celular (`capture="environment"`) e a
// galeria/arquivos no desktop. Comprime no cliente ANTES de subir (TELAS §3.5: ≤ 1600 px, ~0,4 MB),
// porque o sinal do pátio é ruim e a OS não espera o upload terminar.
// Alvo ≥ 56 px: é o botão que o mecânico aperta com a mão suja.
import { type ReactNode, useId, useRef, useState } from "react";
import { Camera01, Image03 } from "@untitledui/icons";
import { notify } from "@/lib/notify";
import { cx } from "@/utils/cx";

export interface CameraCaptureProps {
    /** Recebe os arquivos já comprimidos, na ordem em que foram escolhidos. */
    onCapture: (files: File[]) => void;
    multiple?: boolean;
    /** `environment` = câmera traseira (padrão); `false` deixa o sistema escolher (galeria no desktop). */
    capture?: "environment" | "user" | false;
    label?: ReactNode;
    /** Sem rótulo visível: só o ícone (usado dentro dos slots do PhotoGrid). */
    iconOnly?: boolean;
    isDisabled?: boolean;
    /** Lado maior em pixels depois da compressão. */
    maxSize?: number;
    /** Qualidade do JPEG (0–1). */
    quality?: number;
    /** Desliga a compressão (documentos, PDFs). */
    raw?: boolean;
    accept?: string;
    /**
     * Também aceita VÍDEO (aba Mídia da OS, desde 13/12/2026). Muda duas coisas:
     *
     * 1. o `accept` passa a listar os tipos de vídeo, inclusive `video/quicktime` — sem ele o
     *    iPhone não mostra os próprios vídeos no seletor, porque é em `.mov` que ele grava;
     * 2. DESLIGA o `capture`. Com `capture` o celular abre a câmera direto, em modo FOTO, e em
     *    vários aparelhos não há como trocar para vídeo dali — a pessoa ficaria presa num
     *    botão que promete vídeo e só tira foto. Sem ele o sistema oferece a escolha de sempre:
     *    galeria ou gravar na hora.
     */
    aceitaVideo?: boolean;
    className?: string;
}

/**
 * O que o seletor pede quando aceita vídeo.
 *
 * `video/*` sozinho seria o natural, e não serve: em parte dos Android ele deixa de fora arquivos
 * que o próprio aparelho gravou, por causa do tipo que o sistema atribui. Listar os concretos ao
 * lado resolve, e é a MESMA lista que o servidor aceita (`AttachmentService.TiposAceitos`).
 */
export const ACEITA_MIDIA = "image/*,video/*,video/mp4,video/quicktime,video/webm,video/3gpp";

/**
 * Teto de vídeo conferido ANTES de subir, em MB.
 *
 * Espelha o padrão de `Storage:MaxVideoUploadMb` no servidor, que continua sendo a autoridade: ele
 * recusa de novo, e com a mesma mensagem. A cópia existe para a recusa chegar NA HORA — descobrir
 * que o arquivo é grande demais depois de empurrar 300 MB pelo 4G do pátio é o tipo de espera que
 * faz a pessoa desistir do recurso.
 */
export const MAX_VIDEO_MB = 150;

/** O vídeo passa do teto? Pura para o teste poder afirmá-la sem navegador. */
export function videoGrandeDemais(file: { type: string; size: number }, maxMb = MAX_VIDEO_MB): boolean {
    return file.type.startsWith("video/") && file.size > maxMb * 1024 * 1024;
}

/**
 * Reduz a imagem para caber em `maxSize` no lado maior e devolve JPEG. Qualquer falha (HEIC que o
 * navegador não decodifica, canvas bloqueado) devolve o arquivo original: subir grande é melhor que
 * não subir.
 */
export async function compressImage(file: File, maxSize = 1600, quality = 0.72): Promise<File> {
    if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
    try {
        const bitmap = await createImageBitmap(file);
        const escala = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
        // Já é pequena e leve: não recodifica (evita perder qualidade sem ganhar nada).
        if (escala === 1 && file.size <= 400_000) {
            bitmap.close?.();
            return file;
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(bitmap.width * escala);
        canvas.height = Math.round(bitmap.height * escala);
        const ctx = canvas.getContext("2d");
        if (!ctx) return file;
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close?.();
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
        if (!blob || blob.size >= file.size) return file;
        const nome = file.name.replace(/\.[^.]+$/, "") || "foto";
        return new File([blob], `${nome}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
    } catch {
        return file;
    }
}

export function CameraCapture({
    onCapture,
    multiple = true,
    capture = "environment",
    label = "Tirar foto",
    iconOnly,
    isDisabled,
    maxSize = 1600,
    quality = 0.72,
    raw,
    accept,
    aceitaVideo,
    className,
}: CameraCaptureProps) {
    const aceito = accept ?? (aceitaVideo ? ACEITA_MIDIA : "image/*");
    // Ver `aceitaVideo`: com `capture` o celular abre a câmera em modo foto e prende a pessoa lá.
    const capturaEfetiva = aceitaVideo ? false : capture;
    const inputId = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    const [processando, setProcessando] = useState(false);

    async function escolher(lista: FileList | null) {
        if (!lista?.length) return;
        const arquivos = Array.from(lista);
        setProcessando(true);
        try {
            // O VÍDEO GRANDE É BARRADO AQUI, ANTES DE SUBIR. O servidor recusaria igual, mas só
            // depois de receber o arquivo inteiro — no 4G do pátio isso é minutos de espera para
            // ouvir "não". `compressImage` já devolve vídeo intacto (ela sai fora de tudo que não
            // é `image/`), então quem encolhe é o `VideoWorker`, depois, no servidor.
            const grandes = arquivos.filter((f) => videoGrandeDemais(f));
            if (grandes.length > 0) {
                notify.warning(
                    grandes.length === 1 ? "Vídeo grande demais" : `${grandes.length} vídeos grandes demais`,
                    `O limite é ${MAX_VIDEO_MB} MB por vídeo. Grave um trecho mais curto e tente de novo.`,
                );
            }

            const aceitos = arquivos.filter((f) => !videoGrandeDemais(f));
            if (aceitos.length === 0) return;

            const prontos = raw ? aceitos : await Promise.all(aceitos.map((f) => compressImage(f, maxSize, quality)));
            onCapture(prontos);
        } finally {
            setProcessando(false);
            // Limpa para a mesma foto poder ser escolhida de novo.
            if (inputRef.current) inputRef.current.value = "";
        }
    }

    return (
        <>
            <input
                ref={inputRef}
                id={inputId}
                type="file"
                accept={aceito}
                multiple={multiple}
                {...(capturaEfetiva ? { capture: capturaEfetiva } : {})}
                className="sr-only"
                disabled={isDisabled || processando}
                onChange={(e) => void escolher(e.target.files)}
            />
            <label
                htmlFor={inputId}
                className={cx(
                    "flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-brand text-sm font-semibold text-brand-secondary",
                    "min-h-14 px-4 transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus-ring hover:bg-brand-primary",
                    iconOnly && "min-h-14 w-full px-0",
                    (isDisabled || processando) && "pointer-events-none opacity-50",
                    className,
                )}
            >
                {capturaEfetiva === "environment" ? <Camera01 className="size-5 shrink-0" /> : <Image03 className="size-5 shrink-0" />}
                {!iconOnly && <span>{processando ? "Preparando…" : label}</span>}
            </label>
        </>
    );
}
