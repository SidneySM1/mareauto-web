// O cartão que liga a notificação no navegador para quem trabalha na oficina.
//
// POR QUE MORA EM /notificacoes E NÃO EM /configuracoes: Configurações exige
// `configuracoes.editar`, que é Dono e Gerente. Quem mais precisa do apito é justamente quem não
// entra lá — o mecânico que está debaixo de um carro e a recepção que atende o balcão. A tela de
// Notificações todo mundo alcança pelo sininho ("Ver todas"), e é onde a pessoa já está quando
// pensa "queria ser avisado disto no celular".
//
// A PERMISSÃO SÓ É PEDIDA NO `onClick` DO BOTÃO. Nunca ao montar: ver o bloco no topo de
// `src/lib/push.ts` para o porquê inteiro (resumo: quem recebe um diálogo que não pediu bloqueia
// por reflexo, e bloquear é para sempre).
import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, BellOff01, BellRinging01, Share01 } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";
import { errorMessage } from "@/lib/api";
import { mensagensKeys, pushApi } from "@/lib/api/mensagens";
import { useAuth } from "@/lib/auth";
import { notify } from "@/lib/notify";
import { type EstadoDoPush, cancelarInscricao, estadoDoPush, inscricaoAtual, lerAmbiente, pedirPermissaoEInscrever } from "@/lib/push";

/** O que o cartão diz em cada estado. PURA, e é o que o teste cobre — o cartão em si não renderiza
 * no Vitest (roda em Node, sem DOM, e os botões do react-aria precisam de portal). */
export interface TextoDoPush {
    titulo: string;
    descricao: string;
    /** Rótulo do botão; `null` quando não há nada que a pessoa possa fazer aqui. */
    acao: string | null;
}

export function textoDoPush(estado: EstadoDoPush): TextoDoPush {
    switch (estado) {
        case "ligado":
            return {
                titulo: "Avisos neste aparelho estão ligados",
                descricao: "Você recebe um aviso quando um veículo fica pronto, um orçamento é aprovado, uma peça chega — mesmo com o Maré Auto fechado.",
                acao: "Desligar neste aparelho",
            };
        case "desligado":
            return {
                titulo: "Receber avisos neste aparelho",
                descricao:
                    "O mesmo que chega no sininho passa a apitar aqui, mesmo com o app fechado: veículo pronto, orçamento aprovado, peça que chegou. O navegador vai pedir sua autorização.",
                acao: "Ativar avisos",
            };
        case "precisa-instalar":
            // O caso que mais dá suporte: no iPhone, em aba do Safari, o botão simplesmente não
            // faria nada — o iOS resolve o pedido de permissão com "negado" SEM mostrar diálogo.
            // Dizer o passo a passo é melhor que um botão morto.
            return {
                titulo: "No iPhone e no iPad, instale primeiro",
                descricao:
                    'A Apple só permite aviso no celular com o app na tela inicial. Toque em Compartilhar e em "Adicionar à Tela de Início"; depois abra o Maré Auto por lá e volte aqui.',
                acao: null,
            };
        case "bloqueado":
            return {
                titulo: "Os avisos estão bloqueados neste navegador",
                descricao:
                    "Você negou a permissão alguma vez, e ela não pode ser pedida de novo por aqui. Toque no cadeado ao lado do endereço, libere as notificações e recarregue a página.",
                acao: null,
            };
        case "sem-servidor":
            return {
                titulo: "Avisos no navegador ainda não foram configurados",
                descricao: "Falta a chave de envio no servidor. Fale com quem cuida da instalação do Maré Auto; o sininho continua funcionando normalmente.",
                acao: null,
            };
        case "sem-suporte":
            return {
                titulo: "Este navegador não recebe avisos",
                descricao: "Abra o Maré Auto no Chrome, no Edge ou no Firefox para receber aviso com o app fechado. O sininho funciona aqui do mesmo jeito.",
                acao: null,
            };
    }
}

/** Ícone por estado — separado para o cartão ficar só com a montagem. */
function iconeDoPush(estado: EstadoDoPush) {
    if (estado === "ligado") return BellRinging01;
    if (estado === "precisa-instalar") return Share01;
    if (estado === "desligado") return BellOff01;
    return AlertCircle;
}

export function PushOptIn() {
    const { tenant } = useAuth();
    const tenantId = tenant?.id ?? null;
    const [inscrito, setInscrito] = useState(false);
    const [trabalhando, setTrabalhando] = useState(false);

    const chave = useQuery({
        queryKey: mensagensKeys.chaveDePush(tenantId),
        queryFn: () => pushApi.chave(),
        enabled: !!tenantId,
        // A chave VAPID é da instalação e não muda: perguntar de novo a cada montagem é desperdício.
        staleTime: Infinity,
    });

    useEffect(() => {
        let vivo = true;
        void inscricaoAtual().then((i) => {
            if (vivo) setInscrito(!!i);
        });
        return () => {
            vivo = false;
        };
    }, []);

    const chavePublica = chave.data?.chavePublica ?? null;
    const estado = estadoDoPush(lerAmbiente({ servidorPronto: !!chavePublica, inscrito }));
    const texto = textoDoPush(estado);
    const Icone = iconeDoPush(estado);

    const ativar = useCallback(async () => {
        if (!chavePublica) return;
        setTrabalhando(true);
        try {
            const dados = await pedirPermissaoEInscrever(chavePublica);
            if (!dados) {
                // Negou agora: NÃO insistir. O estado recalcula para "bloqueado" na próxima pintura e
                // a tela passa a explicar o cadeado.
                notify.warning("Avisos não autorizados", "Você pode liberar depois pelo cadeado ao lado do endereço.");
                setInscrito(false);
                return;
            }
            await pushApi.inscrever(dados);
            setInscrito(true);
            notify.success("Pronto", "Este aparelho vai apitar nos próximos avisos.");
        } catch (e) {
            notify.warning("Não deu para ativar", errorMessage(e));
        } finally {
            setTrabalhando(false);
        }
    }, [chavePublica]);

    const desligar = useCallback(async () => {
        setTrabalhando(true);
        try {
            const endpoint = await cancelarInscricao();
            // A API é avisada MESMO se o navegador já tinha descartado a inscrição: senão a linha
            // ficaria no banco recebendo push que ninguém vê.
            if (endpoint) await pushApi.remover(endpoint);
            setInscrito(false);
            notify.success("Avisos desligados neste aparelho");
        } catch (e) {
            notify.warning("Não deu para desligar", errorMessage(e));
        } finally {
            setTrabalhando(false);
        }
    }, []);

    // Enquanto a chave não chegou, não dá para dizer se é "desligado" ou "sem-servidor" — e um cartão
    // que troca de texto na frente da pessoa é pior que um cartão que aparece um instante depois.
    if (chave.isLoading) return null;

    return (
        <section aria-label="Avisos no navegador" className="flex items-start gap-3 rounded-xl bg-primary p-4 shadow-xs ring-1 ring-secondary ring-inset">
            <Icone className="mt-0.5 size-5 shrink-0 text-fg-quaternary" />

            <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="text-sm font-semibold text-primary">{texto.titulo}</p>
                    <p className="text-sm text-tertiary">{texto.descricao}</p>
                </div>

                {texto.acao && (
                    <Button
                        size="md"
                        color={estado === "ligado" ? "secondary" : "primary"}
                        className="shrink-0 self-start sm:self-auto"
                        isLoading={trabalhando}
                        onClick={() => void (estado === "ligado" ? desligar() : ativar())}
                    >
                        {texto.acao}
                    </Button>
                )}
            </div>
        </section>
    );
}
