// Onde fica, quando abre e para quem ligar — o rodapé útil da vitrine pública `/port/:id`.
//
// É o bloco que a pessoa procura DEPOIS de se decidir pelo serviço, então ele vem por último e sem
// disputar atenção com a lista. Três regras:
//
//  · O TELEFONE É LINK `tel:` com 44 px de alvo. A página é lida no celular: um número escrito que
//    não disca obriga a pessoa a decorá-lo e sair do navegador.
//  · O endereço é texto, não link de mapa. A API manda linha, cidade, estado e CEP soltos — montar
//    uma busca no Google Maps com isso acerta às vezes e manda a pessoa para a rua errada no resto.
//    O WhatsApp fixo no rodapé resolve "como chego" melhor que um mapa adivinhado.
//  · Nada aqui depende de hover: é tudo texto visível.
import { Clock, MarkerPin01, Phone } from "@untitledui/icons";
import type { EnderecoPublico } from "@/lib/api/portfolio";
import { formatPhone, isValidPhone, telLink } from "@/utils/phone";

/** "Rua das Marés, 120 · Niterói, RJ · 24020-000" — só as partes que vieram. */
export function enderecoEmLinha(endereco: EnderecoPublico): string {
    const cidadeEstado = [endereco.cidade, endereco.estado].filter(Boolean).join(", ");
    return [endereco.linha, cidadeEstado, endereco.cep].filter((parte) => !!parte && parte.trim() !== "").join(" · ");
}

export interface PublicContatoProps {
    endereco: EnderecoPublico | null;
    horarios: string | null;
    telefone: string | null;
}

export function PublicContato({ endereco, horarios, telefone }: PublicContatoProps) {
    const linha = endereco ? enderecoEmLinha(endereco) : "";
    if (!linha && !horarios && !telefone) return null;

    return (
        <section aria-labelledby="portfolio-contato" className="flex flex-col gap-3 rounded-xl bg-primary p-4 shadow-xs ring-1 ring-secondary ring-inset">
            <h2 id="portfolio-contato" className="text-sm font-semibold text-brand-secondary uppercase">
                A oficina
            </h2>

            {linha && (
                <p className="flex items-start gap-2.5 text-sm text-secondary">
                    <MarkerPin01 className="mt-0.5 size-4 shrink-0 text-fg-quaternary" aria-hidden="true" />
                    <span className="min-w-0 break-words">{linha}</span>
                </p>
            )}

            {horarios && (
                <p className="flex items-start gap-2.5 text-sm text-secondary">
                    <Clock className="mt-0.5 size-4 shrink-0 text-fg-quaternary" aria-hidden="true" />
                    {/* `whitespace-pre-line`: a oficina escreve os horários em várias linhas
                        ("Seg a Sex 8h–18h\nSáb 8h–12h") e achatar isso num parágrafo só confunde. */}
                    <span className="min-w-0 break-words whitespace-pre-line">{horarios}</span>
                </p>
            )}

            {telefone && (
                // `telLink` devolve `null` para número que não passa na validação de DDD: nesse caso
                // o número aparece como texto, porque discar um telefone torto só dá erro na
                // operadora. Formatado só quando é um número brasileiro de verdade — a máscara
                // aplicada em cima de qualquer coisa inventaria um "(55) 1199-9..." que não existe.
                <ContatoTelefone telefone={telefone} />
            )}
        </section>
    );
}

function ContatoTelefone({ telefone }: { telefone: string }) {
    const legivel = isValidPhone(telefone) ? formatPhone(telefone) : telefone;
    const href = telLink(telefone);

    const conteudo = (
        <>
            <Phone className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-all">{legivel}</span>
        </>
    );

    if (!href) {
        return <p className="flex items-start gap-2.5 text-sm text-secondary">{conteudo}</p>;
    }

    return (
        <a
            href={href}
            className="-my-1 inline-flex min-h-11 items-center gap-2.5 text-sm font-semibold text-brand-secondary outline-focus-ring focus-visible:outline-2"
        >
            {conteudo}
        </a>
    );
}
