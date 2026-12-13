// Ações de uma linha de tabela, de um card ou do cabeçalho de uma tela, com UM padrão só.
//
// POR QUE ISTO VIROU COMPONENTE: cada tela inventou o seu. Em Garantias a mesma linha tinha três
// estilos de botão ao mesmo tempo (`link-gray` para abrir a OS, `secondary` para "Abrir retorno" e
// `link-destructive` para "Anular"); em Lembretes eram três botões iguais em peso, sendo que um
// deles cancela. O resultado é que o olho não consegue aprender a tabela: em cada linha ele tem de
// reler tudo para achar a ação principal, e a ação perigosa fica com o mesmo peso da inofensiva.
//
// A REGRA, e ela vale para toda tabela do sistema:
//   1. no máximo DUAS ações ficam na linha, do mesmo tamanho;
//   2. o resto vai para o menu de três pontos;
//   3. ação DESTRUTIVA vai SEMPRE para o menu, nunca na linha — a que apaga não pode estar a um
//      toque errado de distância da que só abre;
//   4. tudo alinhado à direita, com o mesmo espaçamento e alvo de 44 px.
//
// `principal` É A EXCEÇÃO À REGRA 1, e só existe fora de tabela. Numa tabela nenhuma linha é mais
// importante que a outra, então duas ações secundárias iguais é o certo. Num CARD ou num CABEÇALHO
// de tela existe a ação do momento — "Chegou" no agendamento de hoje, "Nova entrada" na ficha do
// cliente — e dar o mesmo peso a ela e à vizinha obriga o olho a ler as duas para escolher.
import type { FC } from "react";
import { Button } from "@/components/base/buttons/button";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { cx } from "@/utils/cx";

export interface RowAction {
    chave: string;
    rotulo: string;
    icone?: FC<{ className?: string }>;
    onAction?: () => void;
    href?: string;
    /** Vai para o menu e aparece em vermelho. Nunca fica na linha. */
    destrutiva?: boolean;
    isDisabled?: boolean;
    /** Só vale para ação que ficou na linha; no menu o estado de carregando não cabe. */
    isLoading?: boolean;
    /** Força esta ação para o menu mesmo havendo vaga na linha. */
    soNoMenu?: boolean;
    /**
     * A ação do momento: sai em `primary` quando fica na linha. UMA por conjunto, e só em card ou
     * cabeçalho de tela — ver o comentário do topo. No menu não muda nada: lá a ordem já diz.
     */
    principal?: boolean;
    /**
     * Abre em outra aba (`target="_blank"`). É para link que SAI do sistema — o `wa.me` da ficha do
     * cliente, por exemplo: sem isto, quem clica no WhatsApp no computador perde a ficha que estava
     * lendo, porque o `web.whatsapp.com` toma a aba.
     */
    novaAba?: boolean;
}

export interface RowActionsProps {
    acoes: RowAction[];
    /** Quantas cabem na linha antes de o resto ir para o menu. Padrão 2. */
    maxInline?: number;
    /** Rótulo acessível do menu — diga de QUAL linha ele é ("Mais ações da garantia de freio"). */
    menuLabel?: string;
    /**
     * `sm` na linha de tabela e no card (padrão). `md` no cabeçalho de uma tela, onde estes são os
     * botões DA tela e não de um item dela — `sm` ali faz a ação principal parecer secundária.
     * A altura mínima de 44 px não depende disto: vem do `min-h-11`, porque `sm` rende 36 px e `md`
     * rende 40, os dois abaixo do mínimo do projeto (`docs/CONTEXTO.md:146`).
     */
    size?: "sm" | "md";
    className?: string;
}

export function RowActions({ acoes, maxInline = 2, menuLabel = "Mais ações", size = "sm", className }: RowActionsProps) {
    const visiveis = acoes.filter((a) => !a.isDisabled || a.soNoMenu);
    const candidatasInline = visiveis.filter((a) => !a.destrutiva && !a.soNoMenu);
    const inline = candidatasInline.slice(0, maxInline);
    const noMenu = visiveis.filter((a) => !inline.includes(a));

    if (inline.length === 0 && noMenu.length === 0) return null;

    return (
        <div className={cx("flex shrink-0 items-center justify-end gap-1.5", className)}>
            {inline.map((a) => (
                <Button
                    key={a.chave}
                    size={size}
                    color={a.principal ? "primary" : "secondary"}
                    className="min-h-11"
                    iconLeading={a.icone}
                    href={a.href}
                    target={a.novaAba ? "_blank" : undefined}
                    rel={a.novaAba ? "noreferrer" : undefined}
                    isDisabled={a.isDisabled}
                    isLoading={a.isLoading}
                    onClick={a.onAction}
                >
                    {a.rotulo}
                </Button>
            ))}

            {noMenu.length > 0 && (
                <Dropdown.Root>
                    <Dropdown.DotsButton aria-label={menuLabel} className="flex size-11 items-center justify-center" />
                    <Dropdown.Popover className="w-min">
                        <Dropdown.Menu
                            onAction={(key) => {
                                const acao = noMenu.find((a) => a.chave === key);
                                acao?.onAction?.();
                            }}
                        >
                            {noMenu.map((a) => (
                                <Dropdown.Item
                                    key={a.chave}
                                    id={a.chave}
                                    // Sem ícone de reserva: o item do menu já tem rótulo, e um ícone
                                    // genérico repetido em toda linha só acrescenta ruído.
                                    icon={a.icone}
                                    label={a.rotulo}
                                    href={a.href}
                                    target={a.novaAba ? "_blank" : undefined}
                                    rel={a.novaAba ? "noreferrer" : undefined}
                                    isDisabled={a.isDisabled}
                                    // A destrutiva em vermelho dentro do menu: é o único lugar em que
                                    // ela aparece, então o aviso de cor tem de estar aqui. O rótulo do
                                    // item do Untitled UI já vem com `text-secondary` e com um
                                    // `group-hover:` próprio, então a cor precisa do modificador de
                                    // importância para valer nos dois estados.
                                    className={a.destrutiva ? "[&_span]:text-error-primary! [&_svg]:text-error-primary!" : undefined}
                                />
                            ))}
                        </Dropdown.Menu>
                    </Dropdown.Popover>
                </Dropdown.Root>
            )}
        </div>
    );
}
