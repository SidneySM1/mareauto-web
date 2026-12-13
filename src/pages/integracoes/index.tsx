// /integracoes — tela única de integrações (TELAS §3.28; INT-01). Só Dono e Gerente.
// Grade com os 11 cards (1 coluna < md, 2 ≥ md, 3 ≥ xl). Cada card: selo de estado com ponto de
// cor, última verificação, Configurar (slideout) e Testar. Segredo nunca é exibido — só o final4.
// Cards "em breve" ficam com o toggle travado.
import { useMemo, useState } from "react";
import {
    CpuChip01,
    CurrencyDollarCircle,
    FileCheck02,
    Image03,
    MessageChatCircle,
    RefreshCw01,
    SearchSm,
    Table,
    Share03,
    Zap,
} from "@untitledui/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/base/buttons/button";
import { ErrorState } from "@/components/shared/error-state";
import { SkeletonList } from "@/components/shared/skeleton-list";
import { IntegrationCard } from "@/components/features/integracoes/integration-card";
import { IntegrationSlideout } from "@/components/features/integracoes/integration-slideout";
import { errorMessage } from "@/lib/api";
import { type IntegracaoResumo, type IntegrationProvider, integracoesApi, integracoesKeys } from "@/lib/api/integracoes";
import { useAuth } from "@/lib/auth";
import { WhatsAppStatusDot } from "@/components/shared/whats-app-status-dot";
import { AVISO_CHIP_DEDICADO } from "@/lib/labels/integracoes";
import { notify } from "@/lib/notify";

/** Ícone por provedor — a tela toda fica reconhecível de relance. */
const ICONES: Record<IntegrationProvider, React.FC<{ className?: string }>> = {
    uazapi: MessageChatCircle,
    kyllm: CpuChip01,
    plate: SearchSm,
    fipe: Table,
    images: Image03,
    pix: CurrencyDollarCircle,
    webhooks: Share03,
    webpush: Zap,
    fiscal: FileCheck02,
};

export default function IntegracoesPage() {
    const { tenant, can } = useAuth();
    const tenantId = tenant?.id ?? null;
    const queryClient = useQueryClient();

    const podeEditar = can("integracoes.editar");
    const podeTestar = can("integracoes.testar");

    const [aberto, setAberto] = useState<IntegrationProvider | null>(null);
    const [testando, setTestando] = useState<IntegrationProvider | null>(null);

    const lista = useQuery({
        queryKey: integracoesKeys.lista(tenantId),
        queryFn: () => integracoesApi.listar(),
    });

    // Estado da sessão do WhatsApp em destaque no topo: é o que mais quebra no dia a dia.
    const statusWhats = useQuery({
        queryKey: integracoesKeys.statusWhatsApp(tenantId),
        queryFn: () => integracoesApi.statusWhatsApp(),
        enabled: lista.data?.some((i) => i.provider === "uazapi" && i.enabled) ?? false,
        staleTime: 60_000,
    });

    const testar = useMutation({
        mutationFn: (provider: IntegrationProvider) => integracoesApi.testar(provider),
        onMutate: (provider) => setTestando(provider),
        onSuccess: (r) => {
            if (r.ok) notify.success("Teste passou", r.detalhe ?? undefined);
            else notify.warning("Teste falhou", r.detalhe ?? undefined);
            queryClient.invalidateQueries({ queryKey: integracoesKeys.todas(tenantId) });
        },
        onError: (erro) => notify.warning("Não deu para testar", errorMessage(erro)),
        onSettled: () => setTestando(null),
    });

    const alternar = useMutation({
        mutationFn: ({ provider, enabled }: { provider: IntegrationProvider; enabled: boolean }) =>
            integracoesApi.salvar(provider, { enabled }),
        onSuccess: (resposta) => {
            notify.success(resposta.enabled ? `${resposta.rotulo} ligada` : `${resposta.rotulo} desligada`);
            queryClient.setQueryData(integracoesKeys.detalhe(tenantId, resposta.provider), resposta);
            queryClient.invalidateQueries({ queryKey: integracoesKeys.lista(tenantId) });
        },
        onError: (erro) => notify.warning("Não deu para mudar", errorMessage(erro)),
    });

    const comErro = useMemo(() => (lista.data ?? []).filter((i) => i.enabled && i.status === "Error"), [lista.data]);
    const uazapi = (lista.data ?? []).find((i) => i.provider === "uazapi");

    return (
        <div className="flex flex-col gap-6 px-4 py-6 lg:px-8">
            <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-display-xs font-semibold text-primary">Integrações</h1>
                    {/* O texto citava "armazenamento", que saiu desta tela em 13/12/2026. A segunda
                        frase é nova e existe para quem procurar e não achar: sem ela, a pessoa fica
                        caçando onde configurar a foto e o e-mail. E ela NÃO promete que o e-mail
                        está funcionando — isso depende de credencial no servidor, não desta tela. */}
                    <p className="text-md text-tertiary">
                        WhatsApp, IA, consulta de placa, FIPE, imagens, PIX e webhooks. Tudo opcional: o sistema funciona sem nenhuma
                        delas.
                    </p>
                    <p className="text-sm text-tertiary">
                        Onde os arquivos são guardados e por onde o e-mail sai são da plataforma, configurados no servidor — não aparecem
                        aqui.
                    </p>
                </div>
                <Button
                    size="md"
                    color="secondary"
                    iconLeading={RefreshCw01}
                    onClick={() => queryClient.invalidateQueries({ queryKey: integracoesKeys.todas(tenantId) })}
                    isLoading={lista.isFetching && !lista.isLoading}
                    className="min-h-11 shrink-0"
                >
                    Atualizar
                </Button>
            </header>

            {/* Aviso fixo (INTEGRACOES §1): o número da oficina é um ativo e pode ser bloqueado. */}
            <p className="rounded-lg bg-warning-primary px-4 py-3 text-sm text-warning-primary">{AVISO_CHIP_DEDICADO}</p>

            {comErro.length > 0 && (
                <section
                    className="flex flex-col gap-1 rounded-lg bg-error-primary px-4 py-3 text-sm text-error-primary"
                    aria-label="Integrações com erro"
                >
                    <strong className="font-semibold">
                        {comErro.length === 1 ? "1 integração com erro" : `${comErro.length} integrações com erro`}
                    </strong>
                    <ul className="flex flex-col gap-0.5">
                        {comErro.map((i) => (
                            <li key={i.provider}>
                                {i.rotulo}: {i.statusDetail ?? "verifique a configuração."}
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {uazapi?.enabled && statusWhats.data && (
                <section
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary px-4 py-3 ring-1 ring-secondary ring-inset"
                    aria-label="Sessão do WhatsApp"
                >
                    <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-medium tracking-wide text-tertiary uppercase">Sessão do WhatsApp</span>
                        <WhatsAppStatusDot estado={statusWhats.data.estado} showHint />
                    </div>
                    <span className="text-sm text-tertiary">
                        {statusWhats.data.numero ? `Número ${statusWhats.data.numero}` : "Nenhum número pareado"}
                    </span>
                </section>
            )}

            {lista.isLoading ? (
                <SkeletonList count={6} variant="card" card={{ lines: 3, buttons: 2 }} />
            ) : lista.isError ? (
                <ErrorState error={lista.error} onRetry={() => lista.refetch()} />
            ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {/* A META SAIU DESTA TELA em 13/12/2026, e por decisão de produto.
                        O WhatsApp oficial é da PLATAFORMA: um número só, com os templates
                        aprovados uma vez. Configurar pedia id de número, token de usuário de
                        sistema, app secret e verify token — ninguém numa oficina faz isso, e não
                        deve ter a opção de tentar. As credenciais vivem no ambiente do servidor.

                        A uazapi continua aqui pelo motivo oposto: a sessão e o grupo são de cada
                        oficina, e é ela quem fala com o grupo — a Cloud API não envia para grupo. */}
                    {(lista.data ?? []).map((resumo) => (
                            <IntegrationCard
                                key={resumo.provider}
                                resumo={resumo}
                                icon={ICONES[resumo.provider]}
                                podeEditar={podeEditar}
                                podeTestar={podeTestar}
                                onConfigurar={() => setAberto(resumo.provider)}
                                onTestar={podeTestar ? () => testar.mutate(resumo.provider) : undefined}
                                isTesting={testando === resumo.provider}
                                onToggle={podeEditar ? (ligado) => alternar.mutate({ provider: resumo.provider, enabled: ligado }) : undefined}
                                isToggling={alternar.isPending}
                            >
                                <ResumoDoCard resumo={resumo} estadoWhats={statusWhats.data?.estado} />
                            </IntegrationCard>
                    ))}
                </div>
            )}

            <IntegrationSlideout provider={aberto} onClose={() => setAberto(null)} podeEditar={podeEditar} podeTestar={podeTestar} />
        </div>
    );
}

/** Linha de resumo específica de alguns provedores, sem abrir o slideout. */
function ResumoDoCard({ resumo, estadoWhats }: { resumo: IntegracaoResumo; estadoWhats?: string }) {
    if (resumo.provider === "uazapi" && resumo.enabled) {
        return <WhatsAppStatusDot estado={estadoWhats ?? "unknown"} size="sm" />;
    }

    if (resumo.temSegredo) {
        return <p className="text-xs text-quaternary">Credenciais gravadas. O valor nunca é exibido de volta.</p>;
    }

    return null;
}
