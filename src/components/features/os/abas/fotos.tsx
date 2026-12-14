// Aba Fotos do detalhe (TELAS §3.6): `PhotoGrid` por etapa, com o olho "visível ao cliente".
// Upload vai direto para `POST /api/os/{id}/anexos` (a OS já existe aqui — diferente do wizard).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PhotoGrid, type PhotoGridItem } from "@/components/shared/photo-grid";
import { errorMessage } from "@/lib/api";
import { type AnexoOs, type OsDetalhe, osApi, osKeys } from "@/lib/api/os";
import type { AttachmentStage, PhotoSlot } from "@/lib/api/types";
import { useAuth } from "@/lib/auth";
import { ATTACHMENT_STAGE_LABELS, ATTACHMENT_STAGE_ORDER, CHECKIN_PHOTO_SLOTS } from "@/lib/labels/os";
import { notify } from "@/lib/notify";

/**
 * Do anexo que o servidor manda para o que a grade desenha. A grade tem shape próprio porque o
 * wizard de entrada também a usa, com fotos que ainda nem subiram — ela não pode depender do DTO.
 */
function paraGrade(anexo: AnexoOs): PhotoGridItem {
    return {
        id: anexo.id,
        url: anexo.url,
        slot: anexo.slot,
        stage: anexo.etapa,
        legenda: anexo.legenda,
        visivelCliente: anexo.visivelCliente,
        uploadStatus: anexo.situacaoUpload,
        // A natureza vem do SERVIDOR (`tipo`), não de adivinhar pela extensão do nome: é ele quem
        // classificou o arquivo ao receber, e é ele quem vai convertê-lo.
        video: anexo.tipo === "Video",
    };
}

export function AbaFotos({ detalhe, podeEditar }: { detalhe: OsDetalhe; podeEditar: boolean }) {
    const queryClient = useQueryClient();
    const { tenant } = useAuth();
    const osId = detalhe.os.id;

    const invalidar = () => queryClient.invalidateQueries({ queryKey: osKeys.detalhe(tenant?.id, osId) });

    const enviar = useMutation({
        mutationFn: ({ files, slot, stage }: { files: File[]; slot: PhotoSlot | null; stage: AttachmentStage }) =>
            Promise.all(files.map((arquivo) => osApi.enviarAnexo(osId, { arquivo, stage, slot }))),
        onSuccess: (anexos) => {
            invalidar();
            notify.success(anexos.length === 1 ? "Foto adicionada" : `${anexos.length} fotos adicionadas`);
        },
        onError: (e) => notify.error("Não deu para enviar a foto", errorMessage(e)),
    });

    const remover = useMutation({
        mutationFn: (anexoId: string) => osApi.removerAnexo(osId, anexoId),
        onSuccess: () => {
            invalidar();
            notify.success("Foto removida");
        },
        onError: (e) => notify.error("Não deu para remover", errorMessage(e)),
    });

    const atualizar = useMutation({
        mutationFn: ({ anexoId, body }: { anexoId: string; body: { legenda?: string | null; visivelCliente?: boolean } }) =>
            osApi.atualizarAnexo(osId, anexoId, body),
        onSuccess: () => invalidar(),
        onError: (e) => notify.error("Não deu para salvar", errorMessage(e)),
    });

    // Agrupa por etapa; etapa sem foto só aparece quando dá para adicionar.
    //
    // OS NOMES VÊM DO SERVIDOR, não do desejo: `tipo` e `etapa`, não `kind` e `stage`. Esta aba
    // ficou VAZIA desde que nasceu porque lia `anexo.kind`, campo que a resposta não tem — e
    // `undefined !== "Photo"` é sempre verdadeiro, então todo anexo era pulado. A página pública do
    // cliente mostrava as mesmas fotos, porque ela não filtra por tipo; foi essa diferença que
    // denunciou o defeito. Ver o comentário de `AnexoOs` em `lib/api/os.ts`.
    const porEtapa = new Map<AttachmentStage, PhotoGridItem[]>();
    for (const anexo of detalhe.anexos) {
        if (anexo.tipo !== "Photo" && anexo.tipo !== "Video") continue;
        const etapa = anexo.etapa ?? "Other";
        porEtapa.set(etapa, [...(porEtapa.get(etapa) ?? []), paraGrade(anexo)]);
    }

    return (
        <div className="flex flex-col gap-6">
            {ATTACHMENT_STAGE_ORDER.map((etapa) => {
                const anexos = porEtapa.get(etapa) ?? [];
                if (anexos.length === 0 && !podeEditar) return null;
                return (
                    <section key={etapa} className="flex flex-col gap-3">
                        <h3 className="text-md font-semibold text-primary">{ATTACHMENT_STAGE_LABELS[etapa]}</h3>
                        <PhotoGrid
                            attachments={anexos}
                            slots={etapa === "CheckIn" ? CHECKIN_PHOTO_SLOTS : []}
                            stage={etapa}
                            readOnly={!podeEditar}
                            onUpload={(files, slot) => enviar.mutate({ files, slot, stage: etapa })}
                            onDelete={(item) => remover.mutate(item.id)}
                            onCaptionChange={(item, legenda) => atualizar.mutate({ anexoId: item.id, body: { legenda } })}
                            onVisibilityChange={(item, visivel) => atualizar.mutate({ anexoId: item.id, body: { visivelCliente: visivel } })}
                            emptyLabel={`Sem fotos de ${ATTACHMENT_STAGE_LABELS[etapa].toLowerCase()}.`}
                        />
                    </section>
                );
            })}
            <p className="text-xs text-quaternary">O olho em cada foto decide se o cliente vê a imagem no link de acompanhamento.</p>
        </div>
    );
}
