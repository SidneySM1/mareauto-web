// O estado do formulário da vitrine e — o que mais importa neste módulo — a INVERSÃO.
//
// A tela fala em "visível" (é o que o dono pensa: "esse serviço aparece ou não aparece?"). A API
// guarda o oposto: `categoriasOcultas` e `servicosOcultos`. Trocar o sentido por engano publica
// exatamente o que a oficina mandou esconder, e ninguém descobre pela tela — descobre pelo cliente.
// Por isso a conversão vive AQUI, em funções puras, num arquivo só, com teste próprio; nenhum
// componente monta esses arrays na mão.
import { type CategoriaEditavel, MAXIMO_DE_DESTAQUES, type PortfolioEditavel, type SalvarPortfolio, type ServicoEditavel } from "@/lib/api/portfolio";

export interface FormularioDaVitrine {
    slug: string;
    headline: string;
    sobre: string;
    horarios: string;
    /** E.164 sem "+", ou null (a máscara é do `PhoneInput`). */
    whatsapp: string | null;
    mostraPrecos: boolean;
    destaques: string[];
    /** nome da categoria → VISÍVEL. */
    categoriasVisiveis: Record<string, boolean>;
    /** id do serviço → VISÍVEL. */
    servicosVisiveis: Record<string, boolean>;
}

/** Texto vazio volta como `null`: a API distingue "sem headline" de "headline em branco". */
function ouNulo(texto: string): string | null {
    const limpo = texto.trim();
    return limpo === "" ? null : limpo;
}

export function doServidor(dados: PortfolioEditavel): FormularioDaVitrine {
    return {
        slug: dados.slug,
        headline: dados.headline ?? "",
        sobre: dados.sobre ?? "",
        horarios: dados.horarios ?? "",
        whatsapp: dados.whatsapp,
        mostraPrecos: dados.mostraPrecos,
        destaques: [...dados.destaques].slice(0, MAXIMO_DE_DESTAQUES),
        categoriasVisiveis: Object.fromEntries(dados.categorias.map((c) => [c.nome, c.visivel])),
        servicosVisiveis: Object.fromEntries(dados.servicos.map((s) => [s.id, s.visivel])),
    };
}

/**
 * Categorias que a API tem de guardar como OCULTAS: as que o usuário desligou.
 *
 * Chave ausente conta como visível (categoria nova no catálogo, que o formulário ainda não viu,
 * nasce aparecendo — esconder sozinho o que a oficina acabou de cadastrar seria pior).
 */
export function categoriasOcultas(categorias: readonly CategoriaEditavel[], visiveis: Record<string, boolean>): string[] {
    return categorias.filter((c) => visiveis[c.nome] === false).map((c) => c.nome);
}

/** Serviços que a API tem de guardar como OCULTOS: os que o usuário desligou. */
export function servicosOcultos(servicos: readonly ServicoEditavel[], visiveis: Record<string, boolean>): string[] {
    return servicos.filter((s) => visiveis[s.id] === false).map((s) => s.id);
}

/** Corpo do `PUT`. O `slug` só vai quando mudou — mandar o mesmo slug de volta é pedir problema por nada. */
export function paraSalvar(form: FormularioDaVitrine, dados: PortfolioEditavel): SalvarPortfolio {
    const corpo: SalvarPortfolio = {
        headline: ouNulo(form.headline),
        sobre: ouNulo(form.sobre),
        horarios: ouNulo(form.horarios),
        whatsapp: form.whatsapp,
        mostraPrecos: form.mostraPrecos,
        destaques: form.destaques.map((d) => d.trim()).filter(Boolean),
        categoriasOcultas: categoriasOcultas(dados.categorias, form.categoriasVisiveis),
        servicosOcultos: servicosOcultos(dados.servicos, form.servicosVisiveis),
    };
    const slug = form.slug.trim();
    if (slug !== "" && slug !== dados.slug) corpo.slug = slug;
    return corpo;
}

/** Quantos serviços estão aparecendo na vitrine agora (conta a categoria desligada inteira). */
export function servicosVisiveis(dados: PortfolioEditavel, form: FormularioDaVitrine): number {
    return dados.servicos.filter((s) => form.servicosVisiveis[s.id] !== false && form.categoriasVisiveis[s.categoria] !== false).length;
}

/** Há mudança não salva? Sem isso o botão "Salvar" fica aceso o tempo todo e não diz nada. */
export function estaSujo(form: FormularioDaVitrine, dados: PortfolioEditavel): boolean {
    return JSON.stringify(doServidor(dados)) !== JSON.stringify(form);
}

/** O slug mudou em relação ao que está no ar? É o aviso de "link quebrado" da tela. */
export function slugMudou(form: FormularioDaVitrine, dados: PortfolioEditavel): boolean {
    const slug = form.slug.trim();
    return slug !== "" && slug !== dados.slug;
}
