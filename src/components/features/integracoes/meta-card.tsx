// Card da Meta (WhatsApp Cloud API oficial) na tela única de Integrações.
//
// POR QUE ELE É UM CARD INTEIRO, e não só um formulário no slideout como a uazapi: nesta onda o
// `integration-slideout.tsx` e o `lib/labels/integracoes.ts` são de outro dono (os mapas
// `Record<IntegrationProvider, …>` são exaustivos e quebrariam se "meta" entrasse na união), então o
// card traz a própria configuração, o próprio Salvar e o próprio Testar. A mecânica é a MESMA da
// uazapi: segredo write-only (campo vazio mantém o gravado, Apagar marca `limparSegredos`), PUT
// único com config + segredos, Testar no mesmo prefixo. Está anotado no relatório para o integrador
// mover isto para o slideout quando as ondas se juntarem.
//
// A convivência com a uazapi é o ponto que o card precisa deixar óbvio: a Cloud API NÃO envia para
// grupo, então o grupo da oficina e os avisos de equipe continuam na uazapi. Não é "uma ou outra".
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckVerified01, Copy01, MessageCheckCircle, PlayCircle, RefreshCw01, Settings01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { Toggle } from "@/components/base/toggle/toggle";
import { errorMessage } from "@/lib/api";
import {
    META_API_VERSION_PADRAO,
    type MetaConfig,
    type MetaDetalhe,
    type MetaQualidade,
    type MetaSegredo,
    integracoesApi,
    integracoesKeys,
    metaConfig,
    metaEstado,
} from "@/lib/api/integracoes";
import { useAuth } from "@/lib/auth";
import { segredoHint } from "@/lib/labels/integracoes";
import { notify } from "@/lib/notify";
import { copyText } from "@/utils/copy-text";
import { cx } from "@/utils/cx";
import { fromWhatsAppId } from "@/utils/phone";
import { IntegrationStatusBadge, verificadoEm } from "./integration-card";
import { SecretInput } from "./secret-input";

/** Rótulos do card. Ficam aqui (e não em `lib/labels/integracoes.ts`) porque aquele arquivo é de
 *  outro dono nesta onda; o integrador move junto com o provider para a união. */
const TITULO = "WhatsApp Cloud API (Meta)";

const RESUMO_DO_CARD = "Canal oficial da Meta para falar com o CLIENTE. Convive com a uazapi, que continua cuidando do grupo da oficina.";

const DIVISAO_COM_UAZAPI =
    "A Meta manda para o CLIENTE, sempre com template aprovado. O GRUPO da oficina e os avisos de equipe continuam na uazapi, porque a Cloud API não tem envio para grupo. As duas ficam ligadas ao mesmo tempo.";

const AVISO_DE_TEMPLATE =
    "Mensagem que a oficina INICIA só sai com template aprovado pela Meta, e aprovar template novo leva dias. Texto livre vale apenas nas 24 h seguintes a uma mensagem do cliente — fora disso o envio é recusado pela Meta, não é defeito do sistema.";

/** Ponto de cor + rótulo da qualidade do número (nunca só a cor). */
const QUALIDADE: Record<MetaQualidade, { rotulo: string; ponto: string; ajuda: string }> = {
    GREEN: {
        rotulo: "Qualidade alta",
        ponto: "bg-success-solid",
        ajuda: "O número está saudável. Siga assim: mande o que o cliente espera receber.",
    },
    YELLOW: {
        rotulo: "Qualidade média",
        ponto: "bg-warning-solid",
        ajuda: "Clientes começaram a bloquear ou denunciar. Pare os disparos de marketing e revise os textos antes que vire vermelho.",
    },
    RED: {
        rotulo: "Qualidade baixa",
        ponto: "bg-error-solid",
        ajuda: "A Meta vai reduzir o limite diário e pode bloquear o número. Pare o marketing agora e mande só o que o cliente pediu.",
    },
    UNKNOWN: {
        rotulo: "Qualidade não informada",
        ponto: "bg-fg-quaternary",
        ajuda: "A Meta ainda não devolveu a nota do número. Ela aparece depois dos primeiros envios.",
    },
};

/** Token de verificação sugerido — a pessoa não precisa inventar um. Só no clique, nunca no render. */
function tokenAleatorio() {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export interface MetaCardProps {
    podeEditar?: boolean;
    podeTestar?: boolean;
    className?: string;
}

export function MetaCard({ podeEditar = true, podeTestar = true, className }: MetaCardProps) {
    const { tenant } = useAuth();
    const tenantId = tenant?.id ?? null;
    const queryClient = useQueryClient();

    // `null` = ninguém mexeu ainda: card nunca configurado nasce com os campos ABERTOS (não faz
    // sentido esconder o formulário de quem ainda não configurou nada), card pronto nasce fechado.
    const [abertoManual, setAbertoManual] = useState<boolean | null>(null);
    // Rascunho só do que foi MEXIDO: o resto sai de `detalhe.config`. Sem `useEffect` de
    // sincronização, que é o que fazia o formulário nascer vazio quando o GET respondia depois.
    const [rascunho, setRascunho] = useState<Partial<MetaConfig>>({});
    const [segredos, setSegredos] = useState<Partial<Record<MetaSegredo, string>>>({});
    const [limpar, setLimpar] = useState<MetaSegredo[]>([]);

    const detalhe = useQuery({
        queryKey: integracoesKeys.detalheMeta(tenantId),
        queryFn: () => integracoesApi.obterMeta(),
    });

    const dados = detalhe.data ?? null;
    const salvo = metaConfig(dados?.config);
    const config: MetaConfig = { ...salvo, ...rascunho };
    const estado = metaEstado(dados);
    const configurado = salvo.phoneNumberId.trim().length > 0 && dados?.segredos?.token?.configurado === true;
    const aberto = abertoManual ?? !configurado;

    function limparRascunho() {
        setRascunho({});
        setSegredos({});
        setLimpar([]);
    }

    function aplicarResposta(resposta: MetaDetalhe) {
        queryClient.setQueryData(integracoesKeys.detalheMeta(tenantId), resposta);
        queryClient.invalidateQueries({ queryKey: integracoesKeys.lista(tenantId) });
    }

    const salvar = useMutation({
        mutationFn: () =>
            integracoesApi.salvarMeta({
                config: { ...config },
                // Só o que foi digitado agora entra no corpo: vazio significa "mantenha o gravado".
                segredos: Object.fromEntries(Object.entries(segredos).filter(([, v]) => (v ?? "").trim().length > 0)),
                limparSegredos: limpar.length > 0 ? limpar : undefined,
            }),
        onSuccess: (resposta) => {
            aplicarResposta(resposta);
            limparRascunho();
            if (resposta.teste && !resposta.teste.ok) notify.warning("Meta salva, mas o teste falhou", resposta.teste.detalhe ?? undefined);
            else notify.success("Meta salva", resposta.teste?.detalhe ?? undefined);
        },
        onError: (erro) => notify.warning("Não deu para salvar", errorMessage(erro)),
    });

    const alternar = useMutation({
        mutationFn: (enabled: boolean) => integracoesApi.salvarMeta({ enabled }),
        onSuccess: (resposta) => {
            aplicarResposta(resposta);
            notify.success(resposta.enabled ? "Meta ligada" : "Meta desligada");
        },
        onError: (erro) => notify.warning("Não deu para mudar", errorMessage(erro)),
    });

    const testar = useMutation({
        mutationFn: () => integracoesApi.testarMeta(),
        onSuccess: (r) => {
            if (r.ok) notify.success("Teste passou", r.detalhe ?? undefined);
            else notify.warning("Teste falhou", r.detalhe ?? undefined);
            queryClient.invalidateQueries({ queryKey: integracoesKeys.todas(tenantId) });
        },
        onError: (erro) => notify.warning("Não deu para testar", errorMessage(erro)),
    });

    const ocupado = salvar.isPending || alternar.isPending;
    const qualidade = QUALIDADE[estado.qualidade];
    const tokenDeVerificacao = segredos.webhookVerifyToken ?? "";

    /** "Gravado · termina em 9999" + a orientação do campo: o estado do segredo nunca se perde. */
    const hintDeSegredo = (campo: MetaSegredo, orientacao: string) => `${segredoHint(dados?.segredos?.[campo]?.final4)} ${orientacao}`;

    async function copiar(valor: string, oque: string) {
        try {
            await copyText(valor);
            notify.success(`${oque} copiado`);
        } catch {
            notify.warning("Não deu para copiar", "Selecione o texto e copie à mão.");
        }
    }

    return (
        <section
            className={cx("flex h-full flex-col gap-4 rounded-xl bg-primary p-4 ring-1 ring-secondary ring-inset sm:p-5", className)}
            aria-labelledby="integracao-meta"
        >
            <header className="flex items-start gap-3">
                <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-primary">
                    <MessageCheckCircle className="size-5 text-featured-icon-light-fg-brand" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <h2 id="integracao-meta" className="text-md font-semibold text-primary">
                        {dados?.rotulo ?? TITULO}
                    </h2>
                    <p className="text-sm text-tertiary">{dados?.hint ?? RESUMO_DO_CARD}</p>
                </div>
                <Toggle
                    size="sm"
                    aria-label="Ligar WhatsApp Cloud API (Meta)"
                    isSelected={dados?.enabled ?? false}
                    isDisabled={!podeEditar || ocupado || detalhe.isLoading || detalhe.isError}
                    onChange={(ligado) => alternar.mutate(ligado)}
                />
            </header>

            <div className="flex flex-wrap items-center gap-2">
                <IntegrationStatusBadge status={dados?.status ?? "Unknown"} />
                {verificadoEm(dados?.lastCheckedAt) && <span className="text-xs text-quaternary">{verificadoEm(dados?.lastCheckedAt)}</span>}
            </div>

            {dados?.statusDetail && (
                <p
                    className={cx(
                        "rounded-lg px-3 py-2 text-sm",
                        dados.status === "Error" ? "bg-error-primary text-error-primary" : "bg-secondary text-secondary",
                    )}
                >
                    {dados.statusDetail}
                </p>
            )}

            {detalhe.isError && (
                <p className="rounded-lg bg-secondary px-3 py-2 text-sm text-secondary">
                    Não deu para ler a configuração da Meta agora. {errorMessage(detalhe.error)}
                </p>
            )}

            {/* ── Estado do número ───────────────────────────────────────────── */}
            <section className="flex flex-col gap-2 rounded-lg bg-secondary p-3" aria-label="Número da Meta">
                {configurado ? (
                    <>
                        <p className="text-sm font-medium text-primary">
                            {estado.numero ? fromWhatsAppId(estado.numero) : "Número ainda não devolvido pela Meta"}
                        </p>
                        {/* O nome verificado é o que o cliente da oficina VÊ como remetente — por isso
                            está aqui e não escondido na configuração. */}
                        <p className="flex items-start gap-1.5 text-xs text-tertiary">
                            <CheckVerified01 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-fg-quaternary" />
                            <span>
                                {estado.nomeVerificado
                                    ? `Aparece para o cliente como “${estado.nomeVerificado}”`
                                    : "Nome verificado ainda não aprovado pela Meta."}
                            </span>
                        </p>
                        <p className="flex items-start gap-2 text-xs text-tertiary">
                            <span aria-hidden="true" className={cx("mt-1 size-2 shrink-0 rounded-full", qualidade.ponto)} />
                            <span>
                                <span className="font-medium text-secondary">{qualidade.rotulo}</span> · {qualidade.ajuda}
                            </span>
                        </p>
                    </>
                ) : (
                    <p className="text-sm text-secondary">Não configurada. Informe o ID do número, o ID da conta (WABA) e o token permanente do app da Meta.</p>
                )}
            </section>

            {/* Qualidade vermelha salta aos olhos: é o aviso que chega ANTES do bloqueio. */}
            {estado.qualidade === "RED" && (
                <p className="flex items-start gap-2 rounded-lg bg-error-primary px-3 py-2 text-sm font-semibold text-error-primary">
                    <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    <span>Qualidade do número em vermelho: a Meta já está prestes a limitar os envios. {QUALIDADE.RED.ajuda}</span>
                </p>
            )}

            {/* ── Os dois recados que evitam chamado de suporte ──────────────── */}
            <p className="rounded-lg bg-secondary px-3 py-2 text-xs text-secondary">{DIVISAO_COM_UAZAPI}</p>
            <p className="rounded-lg bg-warning-primary px-3 py-2 text-xs text-warning-primary">{AVISO_DE_TEMPLATE}</p>

            {/* ── Webhook: a pessoa copia e cola no painel da Meta ───────────── */}
            <section className="flex flex-col gap-2" aria-label="Webhook da Meta">
                <h3 className="text-sm font-medium text-secondary">URL do webhook (respostas do cliente)</h3>
                {estado.webhookUrl ? (
                    <>
                        <p className="rounded-lg bg-secondary px-3 py-2 font-mono text-xs break-all text-secondary">{estado.webhookUrl}</p>
                        <p className="text-xs text-tertiary">
                            Cole no painel da Meta em Webhooks, com o token de verificação abaixo, e assine o campo <code>messages</code>.
                        </p>
                    </>
                ) : (
                    <p className="text-xs text-tertiary">A URL aparece aqui depois de salvar a configuração.</p>
                )}
                <div className="flex flex-wrap gap-2">
                    {estado.webhookUrl && (
                        <Button size="sm" color="secondary" iconLeading={Copy01} onClick={() => copiar(estado.webhookUrl!, "URL")} className="min-h-11">
                            Copiar URL
                        </Button>
                    )}
                    {/* O valor vive no estado do componente; nenhum atributo do botão carrega o segredo. */}
                    {tokenDeVerificacao.trim().length > 0 && (
                        <Button
                            size="sm"
                            color="tertiary"
                            iconLeading={Copy01}
                            onClick={() => copiar(tokenDeVerificacao, "Token de verificação")}
                            className="min-h-11"
                        >
                            Copiar token de verificação
                        </Button>
                    )}
                </div>
                {tokenDeVerificacao.trim().length === 0 && (
                    <p className="text-xs text-quaternary">
                        {dados?.segredos?.webhookVerifyToken?.configurado
                            ? "Token de verificação gravado. O valor nunca volta do servidor: no painel da Meta use o MESMO que você salvou, ou gere outro na configuração e troque nos dois lados."
                            : "Nenhum token de verificação gravado ainda. Gere um na configuração abaixo."}
                    </p>
                )}
            </section>

            {/* ── Configuração ───────────────────────────────────────────────── */}
            {aberto && (
                <div className="flex flex-col gap-4 border-t border-secondary pt-4">
                    <Input
                        label="ID do número (phone number id)"
                        placeholder="123456789012345"
                        value={config.phoneNumberId}
                        onChange={(v) => setRascunho((a) => ({ ...a, phoneNumberId: v }))}
                        isDisabled={!podeEditar || ocupado}
                        hint="Número do WhatsApp Business no painel da Meta — é o id, não o telefone."
                        isRequired
                    />
                    <Input
                        label="ID da conta (WABA id)"
                        placeholder="987654321098765"
                        value={config.wabaId}
                        onChange={(v) => setRascunho((a) => ({ ...a, wabaId: v }))}
                        isDisabled={!podeEditar || ocupado}
                        hint="Conta do WhatsApp Business. É por ela que os templates são criados e consultados."
                        isRequired
                    />
                    <Input
                        label="Versão da API"
                        placeholder={META_API_VERSION_PADRAO}
                        value={config.apiVersion}
                        onChange={(v) => setRascunho((a) => ({ ...a, apiVersion: v }))}
                        isDisabled={!podeEditar || ocupado}
                        hint={`Padrão ${META_API_VERSION_PADRAO}. Só mude se a Meta pedir.`}
                    />

                    <SecretInput
                        label="Token permanente"
                        campo="token"
                        resumo={dados?.segredos?.token}
                        valor={segredos.token ?? ""}
                        marcadoParaLimpar={limpar.includes("token")}
                        onChange={(v) => setSegredos((a) => ({ ...a, token: v }))}
                        onLimpar={(marcar) => setLimpar((a) => (marcar ? [...new Set([...a, "token" as MetaSegredo])] : a.filter((c) => c !== "token")))}
                        hint={hintDeSegredo("token", "É o token do usuário de sistema do app, não o token temporário de 24 h do painel.")}
                        isDisabled={!podeEditar || ocupado}
                    />
                    <SecretInput
                        label="Chave secreta do app (app secret)"
                        campo="appSecret"
                        resumo={dados?.segredos?.appSecret}
                        valor={segredos.appSecret ?? ""}
                        marcadoParaLimpar={limpar.includes("appSecret")}
                        onChange={(v) => setSegredos((a) => ({ ...a, appSecret: v }))}
                        onLimpar={(marcar) =>
                            setLimpar((a) => (marcar ? [...new Set([...a, "appSecret" as MetaSegredo])] : a.filter((c) => c !== "appSecret")))
                        }
                        hint={hintDeSegredo("appSecret", "Serve para conferir a assinatura do webhook: sem ela, qualquer um poderia fingir ser a Meta.")}
                        isDisabled={!podeEditar || ocupado}
                    />
                    <div className="flex flex-col gap-1">
                        <SecretInput
                            label="Token de verificação do webhook"
                            campo="webhookVerifyToken"
                            resumo={dados?.segredos?.webhookVerifyToken}
                            valor={tokenDeVerificacao}
                            marcadoParaLimpar={limpar.includes("webhookVerifyToken")}
                            onChange={(v) => setSegredos((a) => ({ ...a, webhookVerifyToken: v }))}
                            onLimpar={(marcar) =>
                                setLimpar((a) =>
                                    marcar ? [...new Set([...a, "webhookVerifyToken" as MetaSegredo])] : a.filter((c) => c !== "webhookVerifyToken"),
                                )
                            }
                            hint={hintDeSegredo("webhookVerifyToken", "Você escolhe este valor e repete o MESMO no painel da Meta.")}
                            isDisabled={!podeEditar || ocupado}
                        />
                        <div>
                            <Button
                                size="sm"
                                color="link-color"
                                iconLeading={RefreshCw01}
                                onClick={() => setSegredos((a) => ({ ...a, webhookVerifyToken: tokenAleatorio() }))}
                                isDisabled={!podeEditar || ocupado || limpar.includes("webhookVerifyToken")}
                            >
                                Gerar um token para mim
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            <footer className="mt-auto flex flex-wrap gap-2 pt-1">
                <Button
                    size="sm"
                    color="secondary"
                    iconLeading={Settings01}
                    onClick={() => {
                        if (aberto) limparRascunho();
                        setAbertoManual(!aberto);
                    }}
                    isDisabled={!podeEditar || ocupado}
                    className="min-h-11"
                >
                    {aberto ? "Fechar" : "Configurar"}
                </Button>
                {aberto && (
                    <Button
                        size="sm"
                        color="primary"
                        onClick={() => salvar.mutate()}
                        isLoading={salvar.isPending}
                        isDisabled={!podeEditar || alternar.isPending}
                        className="min-h-11"
                    >
                        Salvar
                    </Button>
                )}
                <Button
                    size="sm"
                    color="tertiary"
                    iconLeading={PlayCircle}
                    onClick={() => testar.mutate()}
                    isLoading={testar.isPending}
                    isDisabled={!podeTestar || !dados?.enabled || ocupado}
                    className="min-h-11"
                >
                    Testar
                </Button>
            </footer>
        </section>
    );
}

export default MetaCard;
