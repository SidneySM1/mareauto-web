// /portfolio — a tela do CRIADOR da vitrine (com login). A página pública (`/port/{slug}`) é outra.
//
// O que esta tela É, e o que ela não é: a lista de serviços NÃO é digitada aqui. Ela é o catálogo
// ativo da oficina, servido pela API. A tela existe para três coisas, nesta ordem de importância:
//
//   1. PEGAR O LINK — é o que a pessoa volta aqui para fazer, então o link fica no topo, com
//      "Copiar" e "Abrir", antes de qualquer campo;
//   2. ESCONDER o que não deve aparecer (categoria inteira ou serviço avulso);
//   3. escrever o texto de apresentação (chamada, sobre, horários, destaques).
//
// Multifilial: `portfolioApi.lista()` traz uma vitrine por filial. Com UMA vitrine não existe
// seletor nenhum — a tela vai direto para ela.
//
// A inversão visível→oculto (`categoriasOcultas`/`servicosOcultos`) está em
// `components/features/portfolio/formulario.tsx`, em função pura e testada: errar o sentido publica
// o que a oficina mandou esconder, e a tela não denuncia.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Eye } from "@untitledui/icons";
import { Input } from "@/components/base/input/input";
import { Toggle } from "@/components/base/toggle/toggle";
import { DestaquesEditor } from "@/components/features/portfolio/destaques-editor";
import {
    type FormularioDaVitrine,
    servicosVisiveis as contarServicosVisiveis,
    doServidor,
    estaSujo,
    paraSalvar,
    slugMudou,
} from "@/components/features/portfolio/formulario";
import { LinkDaVitrine } from "@/components/features/portfolio/link-da-vitrine";
import { Aviso, BarraDeSalvar, Secao } from "@/components/features/portfolio/secao";
import { SeletorDeVitrine, nomeDaVitrine } from "@/components/features/portfolio/seletor-de-vitrine";
import { VisibilidadeDoCatalogo } from "@/components/features/portfolio/visibilidade-do-catalogo";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PhoneInput } from "@/components/shared/phone-input";
import { SkeletonCard } from "@/components/shared/skeleton-card";
import { ApiError, errorMessage } from "@/lib/api";
import { type PortfolioEditavel, type SalvarPortfolio, portfolioApi, portfolioKeys } from "@/lib/api/portfolio";
import { useAuth } from "@/lib/auth";
import { notify } from "@/lib/notify";
import { isPermissionKey } from "@/lib/permissions";

/** Permissão de escrita da vitrine (a rota já exige `portfolio.ver`). */
const PERMISSAO_EDITAR = "portfolio.editar";

const MAXIMO_SOBRE = 600;
const MAXIMO_HORARIOS = 200;

export default function PortfolioPage() {
    const { tenant, can } = useAuth();
    const tenantId = tenant?.id ?? null;
    const queryClient = useQueryClient();

    // Enquanto a linha de `portfolio.editar` não existir na matriz de permissões (permissions.ts é
    // do integrador), `can` devolveria false para TODO MUNDO e a tela nasceria só-leitura. Até lá
    // quem guarda a porta é a rota; depois, a matriz manda.
    const podeEditar = isPermissionKey(PERMISSAO_EDITAR) ? can(PERMISSAO_EDITAR) : true;

    const lista = useQuery({
        queryKey: portfolioKeys.lista(tenantId),
        queryFn: () => portfolioApi.lista(),
        enabled: !!tenantId,
    });

    const vitrines = lista.data ?? [];
    const [escolhidaId, setEscolhidaId] = useState<string | null>(null);

    // A vitrine em edição: a escolhida, ou a primeira da lista.
    const vitrineId = escolhidaId && vitrines.some((v) => v.id === escolhidaId) ? escolhidaId : (vitrines[0]?.id ?? null);

    const detalhe = useQuery({
        queryKey: portfolioKeys.detalhe(tenantId, vitrineId ?? ""),
        queryFn: () => portfolioApi.detalhe(vitrineId!),
        enabled: !!tenantId && !!vitrineId,
    });

    const dados = detalhe.data;

    // O formulário é DERIVADO do servidor, não copiado por efeito: sem rascunho, o que se vê é o que
    // a API devolveu. `useEffect` aqui já custou uma tela em branco no primeiro render (e no teste de
    // render, que não roda efeitos). O rascunho é marcado com o id da vitrine, então trocar de
    // unidade descarta o rascunho da anterior sozinho.
    const [rascunho, setRascunho] = useState<{ vitrineId: string; form: FormularioDaVitrine } | null>(null);
    const form: FormularioDaVitrine | null = dados ? (rascunho?.vitrineId === dados.id ? rascunho.form : doServidor(dados)) : null;

    /**
     * Resposta do servidor vira cache (detalhe) e invalida a lista — o seletor mostra o estado novo.
     * O rascunho sai de cena: depois de salvar, quem manda é o que a API devolveu.
     */
    function aplicar(resposta: PortfolioEditavel) {
        setRascunho(null);
        queryClient.setQueryData(portfolioKeys.detalhe(tenantId, resposta.id), resposta);
        void queryClient.invalidateQueries({ queryKey: portfolioKeys.lista(tenantId) });
    }

    const salvar = useMutation({
        mutationFn: (corpo: SalvarPortfolio) => portfolioApi.salvar(dados!.id, corpo),
        onSuccess: (resposta) => {
            aplicar(resposta);
            notify.success("Vitrine salva", resposta.publicado ? undefined : "Ela continua fora do ar — o link só abre quando você publicar.");
        },
        onError: (erro) => notify.error("Não deu para salvar", errorMessage(erro, "Confira os campos e tente de novo.")),
    });

    const publicar = useMutation({
        mutationFn: (publicado: boolean) => portfolioApi.publicar(dados!.id, publicado),
        onSuccess: (resposta) => {
            aplicar(resposta);
            notify.success(
                resposta.publicado ? "Vitrine no ar" : "Vitrine fora do ar",
                resposta.publicado ? "O link já abre para quem você mandar." : "O link parou de abrir para todo mundo.",
            );
        },
        onError: (erro) => notify.error("Não deu para mudar a publicação", errorMessage(erro)),
    });

    const sujo = !!form && !!dados && estaSujo(form, dados);
    const travado = !podeEditar || salvar.isPending;
    const erroDeCampo = salvar.error instanceof ApiError ? salvar.error.fields : undefined;

    // Sem `useMemo`: o `form` é derivado e muda de identidade a cada render, então memorizar não
    // economizaria nada — e a contagem é um `filter` em dezenas de itens.
    const quantosAparecem = form && dados ? contarServicosVisiveis(dados, form) : 0;

    function mudar<C extends keyof FormularioDaVitrine>(campo: C, valor: FormularioDaVitrine[C]) {
        if (!dados || !form) return;
        setRascunho({ vitrineId: dados.id, form: { ...form, [campo]: valor } });
    }

    return (
        <div className="flex flex-col gap-6 px-4 py-6 lg:px-8">
            <header className="flex flex-col gap-1">
                <h1 className="text-display-xs font-semibold text-primary">Vitrine</h1>
                <p className="text-md text-tertiary">
                    A página que você manda no WhatsApp quando alguém pergunta o que a oficina faz. Os serviços são os do seu catálogo — aqui você escolhe o que
                    aparece.
                </p>
            </header>

            {(lista.isPending || (!!vitrineId && detalhe.isPending)) && (
                <div className="flex flex-col gap-4">
                    <SkeletonCard lines={2} buttons={2} />
                    <SkeletonCard lines={4} />
                </div>
            )}

            {lista.isError && <ErrorState error={lista.error} onRetry={() => lista.refetch()} isRetrying={lista.isFetching} />}

            {lista.isSuccess && vitrines.length === 0 && (
                <EmptyState
                    icon={Eye}
                    title="Nenhuma vitrine ainda"
                    description="A vitrine nasce junto com a oficina. Se ela não apareceu aqui, fale com o suporte — não há nada para configurar nesta tela até então."
                />
            )}

            {/* Com UMA vitrine não há seletor: a tela vai direto para ela. */}
            {vitrines.length > 1 && vitrineId && <SeletorDeVitrine vitrines={vitrines} selecionadaId={vitrineId} onSelecionar={(id) => setEscolhidaId(id)} />}

            {detalhe.isError && <ErrorState error={detalhe.error} onRetry={() => detalhe.refetch()} isRetrying={detalhe.isFetching} />}

            {dados && form && (
                <>
                    <LinkDaVitrine dados={dados} podeEditar={podeEditar} publicando={publicar.isPending} onPublicar={(v) => publicar.mutate(v)} />

                    <Secao titulo="Apresentação" descricao="O texto que o cliente lê antes dos serviços. Escreva como você falaria no balcão.">
                        <Input
                            label="Chamada"
                            hint="Uma linha, a primeira coisa que aparece na página."
                            value={form.headline}
                            onChange={(v) => mudar("headline", v)}
                            maxLength={120}
                            placeholder="Mecânica geral e revisão com garantia escrita"
                            isDisabled={travado}
                            isInvalid={!!erroDeCampo?.headline}
                        />
                        {erroDeCampo?.headline && <p className="text-sm text-error-primary">{erroDeCampo.headline}</p>}

                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="portfolio-sobre" className="text-sm font-medium text-secondary">
                                Sobre a oficina
                            </label>
                            <textarea
                                id="portfolio-sobre"
                                rows={4}
                                maxLength={MAXIMO_SOBRE}
                                disabled={travado}
                                value={form.sobre}
                                onChange={(evento) => mudar("sobre", evento.target.value.slice(0, MAXIMO_SOBRE))}
                                placeholder="Quem atende, há quanto tempo, no que a oficina é boa."
                                className="disabled:bg-disabled_subtle block field-sizing-content max-h-64 w-full resize-none rounded-lg bg-primary px-3 py-2.5 text-md text-primary shadow-xs ring-1 ring-primary outline-hidden ring-inset placeholder:text-placeholder focus:ring-2 focus:ring-brand"
                            />
                            <p className="text-xs text-quaternary">
                                {form.sobre.length}/{MAXIMO_SOBRE}
                            </p>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="flex flex-col gap-1.5">
                                <label htmlFor="portfolio-horarios" className="text-sm font-medium text-secondary">
                                    Horários
                                </label>
                                <textarea
                                    id="portfolio-horarios"
                                    rows={3}
                                    maxLength={MAXIMO_HORARIOS}
                                    disabled={travado}
                                    value={form.horarios}
                                    onChange={(evento) => mudar("horarios", evento.target.value.slice(0, MAXIMO_HORARIOS))}
                                    placeholder="Seg a sex, 8h às 18h · Sáb, 8h às 12h"
                                    className="disabled:bg-disabled_subtle block field-sizing-content max-h-40 w-full resize-none rounded-lg bg-primary px-3 py-2.5 text-md text-primary shadow-xs ring-1 ring-primary outline-hidden ring-inset placeholder:text-placeholder focus:ring-2 focus:ring-brand"
                                />
                                <p className="text-xs text-quaternary">Em texto livre, como você diria no telefone.</p>
                            </div>

                            <PhoneInput
                                label="WhatsApp da vitrine"
                                hint="É o número do botão de WhatsApp da página. Pode ser outro, se o atendimento é separado."
                                value={form.whatsapp}
                                isDisabled={travado}
                                error={erroDeCampo?.whatsapp}
                                onChange={(e164, cru) => mudar("whatsapp", cru.trim() === "" ? null : e164)}
                            />
                        </div>
                    </Secao>

                    <Secao
                        titulo="Destaques"
                        descricao="Frases curtas, acima dos serviços. Servem para o que o preço não diz: garantia, tempo de casa, retirada e entrega."
                    >
                        <DestaquesEditor
                            destaques={form.destaques}
                            podeEditar={podeEditar}
                            travado={salvar.isPending}
                            onChange={(d) => mudar("destaques", d)}
                        />
                    </Secao>

                    <Secao
                        titulo="O que aparece na vitrine"
                        descricao="Os serviços são os do seu catálogo — não se cadastra serviço aqui. Desligue o que não quer mostrar."
                        acao={
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-sm text-secondary ring-1 ring-secondary">
                                <Eye className="size-4 text-fg-quaternary" aria-hidden="true" />
                                {quantosAparecem} de {dados.servicos.length} aparecendo
                            </span>
                        }
                    >
                        <Toggle
                            size="md"
                            label="Mostrar os preços"
                            hint="Vem desligado de propósito: preço de catálogo publicado sem contexto vira promessa — o cliente chega cobrando o valor da tela, antes de alguém abrir o capô. Ligue se os seus preços de tabela valem como estão."
                            isSelected={form.mostraPrecos}
                            isDisabled={travado}
                            onChange={(v) => mudar("mostraPrecos", v)}
                        />

                        <VisibilidadeDoCatalogo
                            categorias={dados.categorias}
                            servicos={dados.servicos}
                            categoriasVisiveis={form.categoriasVisiveis}
                            servicosVisiveis={form.servicosVisiveis}
                            mostraPrecos={form.mostraPrecos}
                            podeEditar={podeEditar}
                            travado={salvar.isPending}
                            onCategoria={(nome, visivel) => mudar("categoriasVisiveis", { ...form.categoriasVisiveis, [nome]: visivel })}
                            onServico={(id, visivel) => mudar("servicosVisiveis", { ...form.servicosVisiveis, [id]: visivel })}
                        />
                    </Secao>

                    <Secao titulo="Endereço do link" descricao="O fim do link da vitrine. Mexer nisto é a única coisa desta tela que estraga algo já feito.">
                        {/* O aviso vem ANTES do campo de propósito: depois de digitar, a pessoa já
                            decidiu. É informação de que ela precisa para decidir, não para se
                            arrepender. */}
                        <Aviso>
                            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                            <span>
                                Trocar o endereço QUEBRA todo link já enviado: as mensagens de WhatsApp, o print no Instagram e o QR Code impresso passam a
                                abrir uma página que não existe. Só troque se o endereço de hoje estiver errado.
                            </span>
                        </Aviso>

                        <Input
                            label="Endereço"
                            hint={`Hoje a vitrine abre em ${dados.urlPublica}`}
                            value={form.slug}
                            onChange={(v) => mudar("slug", v.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
                            maxLength={60}
                            isDisabled={travado}
                            isInvalid={!!erroDeCampo?.slug}
                            className="max-w-md"
                        />
                        {erroDeCampo?.slug && <p className="text-sm text-error-primary">{erroDeCampo.slug}</p>}

                        {slugMudou(form, dados) && (
                            <Aviso tom="erro">
                                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                                <span>
                                    Ao salvar, o endereço <span className="font-mono">{dados.slug}</span> deixa de funcionar e a vitrine passa a ser{" "}
                                    <span className="font-mono">{form.slug.trim()}</span>. Quem já tem o link antigo vai precisar do novo.
                                </span>
                            </Aviso>
                        )}
                    </Secao>

                    <BarraDeSalvar
                        sujo={sujo}
                        salvando={salvar.isPending}
                        podeEditar={podeEditar}
                        onSalvar={() => salvar.mutate(paraSalvar(form, dados))}
                        onDescartar={() => setRascunho(null)}
                        aviso={vitrines.length > 1 ? <p className="text-xs text-quaternary">Salvando a vitrine de {nomeDaVitrine(dados)}.</p> : undefined}
                    />
                </>
            )}
        </div>
    );
}
