// O RELATÓRIO. Cada teste grava um JSON em `.responsivo/dados/`; este arquivo junta tudo num
// `relatorio.md` no fim da execução (`globalTeardown`).
//
// Relatório que só diz "falhou" não conserta nada: cada defeito sai com rota, largura, seletor,
// a medida e o caminho do print recortado no elemento. É o que o Agente 2 recebe para separar
// defeito de regra mal calibrada.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { agrupar, agruparEntreRotas, type Defeito, type Gravidade, type NomeDeRegra } from "./medidas";
import { ALVO, PASTA_DE_SAIDA } from "./sessao";

export const PASTA_DE_DADOS = path.join(PASTA_DE_SAIDA, "dados");
export const PASTA_DE_PRINTS = path.join(PASTA_DE_SAIDA, "prints");

/** O que um teste grava. Um arquivo por rota × largura. */
export interface ResultadoDaRota {
    rota: string;
    rotulo: string;
    caminho: string;
    /** A URL em que o navegador REALMENTE parou. Prova, no JSON, que se mediu a tela certa. */
    urlMedida?: string;
    largura: number;
    altura: number;
    porQue: string;
    /** `null` quando mediu; texto do motivo quando pulou. */
    pulou: string | null;
    defeitos: Defeito[];
    /** Print de cada defeito, na mesma ordem dos defeitos agrupados. */
    prints: (string | null)[];
    elementosMedidos: number;
    elementosIgnoradosPorTeto: number;
}

export async function prepararPastas(): Promise<void> {
    await mkdir(PASTA_DE_DADOS, { recursive: true });
    await mkdir(PASTA_DE_PRINTS, { recursive: true });
}

export async function gravarResultado(resultado: ResultadoDaRota): Promise<void> {
    await prepararPastas();
    await writeFile(path.join(PASTA_DE_DADOS, `${resultado.rota}-${resultado.largura}.json`), JSON.stringify(resultado, null, 2), "utf8");
}

const NOME_DA_REGRA: Record<NomeDeRegra, string> = {
    "rolagem-da-pagina": "A página rola de lado",
    "conteudo-fora-da-tela": "Conteúdo fora da tela",
    "alvo-de-toque-pequeno": "Alvo de toque menor que 44 px",
    sobreposicao: "Sobreposição",
    "transborda-o-pai": "Elemento transborda o pai",
    "texto-cortado": "Texto cortado sem reticências",
    "imagem-sem-limite": "Imagem sem limite de largura",
    "escapa-do-rolador": "Absoluto escapa do rolador e estica o documento",
};

const SELO: Record<Gravidade, string> = { impede: "IMPEDE USAR", feio: "fica feio" };

/** Junta os JSONs num markdown. Chamado pelo `globalTeardown`. */
export default async function montarRelatorio(): Promise<void> {
    const arquivos = await readdir(PASTA_DE_DADOS).catch(() => [] as string[]);
    const resultados: ResultadoDaRota[] = [];
    for (const arquivo of arquivos.filter((a) => a.endsWith(".json"))) {
        const bruto = await readFile(path.join(PASTA_DE_DADOS, arquivo), "utf8").catch(() => null);
        if (bruto) resultados.push(JSON.parse(bruto) as ResultadoDaRota);
    }
    if (resultados.length === 0) return;

    resultados.sort((a, b) => a.rota.localeCompare(b.rota) || a.largura - b.largura);

    const medidos = resultados.filter((r) => !r.pulou);
    const pulados = resultados.filter((r) => r.pulou);
    const totalDeDefeitos = medidos.reduce((soma, r) => soma + r.defeitos.length, 0);

    // Contagem por regra: é o primeiro sinal de regra mal calibrada. Uma regra que acusa em toda
    // rota, com números parecidos, quase sempre é o limiar que está errado — não o projeto.
    const porRegra = new Map<NomeDeRegra, number>();
    for (const resultado of medidos) {
        for (const defeito of resultado.defeitos) porRegra.set(defeito.regra, (porRegra.get(defeito.regra) ?? 0) + 1);
    }

    const linhas: string[] = [];
    linhas.push("# Responsividade do Maré Auto · primeira medição");
    linhas.push("");
    linhas.push(`> Gerado em ${new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · alvo \`${ALVO}\` (pilha Docker local, build de produção).`);
    linhas.push("> Rode de novo com `npm run responsivo` dentro de `src/frontend`.");
    linhas.push("");
    linhas.push(`**${totalDeDefeitos} defeitos** em ${medidos.length} medições (${pulados.length} puladas por tela vazia).`);
    linhas.push("");

    linhas.push("## Quanto cada regra acusou");
    linhas.push("");
    linhas.push("| Regra | Defeitos |");
    linhas.push("|---|---|");
    for (const [regra, quantidade] of [...porRegra.entries()].sort((a, b) => b[1] - a[1])) {
        linhas.push(`| ${NOME_DA_REGRA[regra]} (\`${regra}\`) | ${quantidade} |`);
    }
    linhas.push("");

    linhas.push("## Resumo por rota");
    linhas.push("");
    linhas.push("| Rota | 390 px | 1280 px |");
    linhas.push("|---|---|---|");
    const rotas = [...new Set(resultados.map((r) => r.rota))];
    for (const rota of rotas) {
        const celula = (largura: number) => {
            const r = resultados.find((x) => x.rota === rota && x.largura === largura);
            if (!r) return "—";
            if (r.pulou) return `pulou (${r.pulou})`;
            return r.defeitos.length === 0 ? "0" : String(r.defeitos.length);
        };
        const rotulo = resultados.find((r) => r.rota === rota)?.rotulo ?? rota;
        linhas.push(`| \`${rotulo}\` | ${celula(390)} | ${celula(1280)} |`);
    }
    linhas.push("");

    if (pulados.length > 0) {
        linhas.push("## Puladas (tela vazia, não é defeito)");
        linhas.push("");
        for (const r of pulados) linhas.push(`- \`${r.rotulo}\` em ${r.largura} px — ${r.pulou}`);
        linhas.push("");
    }

    // A casca do app — header, paginação, campo de busca — aparece em toda rota, e listar o
    // mesmo botão treze vezes esconde os defeitos que são de UMA tela só. Aqui ele sai uma vez,
    // com a lista de rotas onde aparece; lá embaixo, por rota, ele não some (quem vai consertar
    // precisa ver a tela inteira), mas já se sabe que é um conserto que resolve treze lugares.
    const entreRotas = agruparEntreRotas(medidos.flatMap((r) => r.defeitos.map((defeito) => ({ rota: r.rotulo, defeito }))));
    const casca = entreRotas.filter((g) => g.rotas.length > 1);
    if (casca.length > 0) {
        linhas.push("## A casca do app: um conserto, várias telas");
        linhas.push("");
        linhas.push("Defeitos que aparecem em mais de uma rota. São os de melhor retorno — consertar o componente resolve todas as telas da linha.");
        linhas.push("");
        linhas.push("| Defeito | Medida | Rotas | Ocorrências |");
        linhas.push("|---|---|---|---|");
        for (const { defeito, rotas: ondeAparece, repeticoes } of casca) {
            const medidaCurta = defeito.medida.split(" — ")[0];
            linhas.push(
                `| ${SELO[defeito.gravidade]} · ${defeito.etiqueta} | ${medidaCurta} | ${ondeAparece.length} (\`${ondeAparece.join("`, `")}\`) | ${repeticoes} |`,
            );
        }
        linhas.push("");
    }

    linhas.push("## Os defeitos, um por um");
    linhas.push("");
    for (const resultado of medidos) {
        if (resultado.defeitos.length === 0) continue;
        linhas.push(`### \`${resultado.rotulo}\` em ${resultado.largura}×${resultado.altura} px`);
        linhas.push("");
        linhas.push(`Por que está na 1ª rodada: ${resultado.porQue}`);
        linhas.push("");
        linhas.push(`Elementos medidos: ${resultado.elementosMedidos}${resultado.elementosIgnoradosPorTeto > 0 ? ` (${resultado.elementosIgnoradosPorTeto} fora pelo teto)` : ""}.`);
        linhas.push("");

        const agrupados = agrupar(resultado.defeitos);
        for (let i = 0; i < agrupados.length; i++) {
            const { defeito, repeticoes } = agrupados[i];
            const print = resultado.prints[i];
            linhas.push(`${i + 1}. **${NOME_DA_REGRA[defeito.regra]}** — ${SELO[defeito.gravidade]}${repeticoes > 1 ? ` · ${repeticoes}× iguais` : ""}`);
            linhas.push(`   - elemento: ${defeito.etiqueta}`);
            linhas.push(`   - seletor: \`${defeito.seletor}\``);
            linhas.push(`   - medida: ${defeito.medida}`);
            if (print) linhas.push(`   - print: \`${print}\``);
            linhas.push("");
        }
    }

    linhas.push("## Limitações desta medição (leia antes de calibrar)");
    linhas.push("");
    linhas.push("- **Alvo de toque** usa o retângulo do ancestral clicável quando ele contém o elemento (o `<label>` em volta do checkbox). Onde o alvo é ampliado por `::before`/`::after` ou por `padding` de um irmão, a suíte NÃO vê e pode acusar a mais.");
    linhas.push("- **Sobreposição** exige interseção acima de 2 px nos dois eixos (o plano pedia área > 4 px²). Sem isso, toda borda compartilhada entre irmãos acusaria, por arredondamento de subpixel.");
    linhas.push("- **Transborda o pai** compara com o ancestral COLHIDO mais próximo, que pode não ser o pai no DOM: elementos escondidos (`display:none`, `aria-hidden`) ficam fora da árvore de medição.");
    linhas.push("- A isenção de rolagem sobe até o PRIMEIRO ancestral com `overflow` diferente de `visible`: `auto`/`scroll` = alcançável, não é defeito; `hidden`/`clip` = inalcançável, é defeito. Nenhum arquivo é citado pelo nome.");
    linhas.push("- Larguras medidas: 390×844 e 1280×800, as duas que `docs/TELAS.md` documenta por tela. Alvo de toque só é medido em 390 px.");
    linhas.push("- **Elementos abaixo da dobra são medidos** (e os de dentro de um contêiner rolável também): a geometria deles é a mesma depois de rolar. O print recortado, porém, pode mostrar uma área que não aparece na primeira tela — é esperado, não é erro do print.");
    linhas.push("- **FALSO POSITIVO CONHECIDO (medido em 15/12/2026)**: a placa dentro do kanban de `/os` a 1280 px é acusada de \"conteúdo fora da tela · IMPEDE USAR\", e NÃO é defeito — dá para chegar nela rolando a faixa de colunas. A isenção falha porque o primeiro ancestral não-`visible` é a própria `PlateBadge` (`overflow-hidden`, só para arredondar o canto, contendo o conteúdo inteiro): a busca para ali e nunca chega ao `overflow-x: auto` de verdade, que é a faixa (2688 px em 936). A correção óbvia — pular ancestral que não RECORTA o elemento — foi tentada e MEDIDA: levou o relatório de 7 para 68 defeitos, desarmando isenções legítimas em `/os/nova` (3→28) e `/agenda` (0→10). Foi revertida. Quem for tentar de novo, mede antes de acreditar.");
    linhas.push("- **`sr-only` fica de fora**: o Tailwind o monta com 1×1 px, `overflow: hidden` e `clip: rect(0,0,0,0)`. É rótulo de leitor de tela, não geometria visível. Sem esta exclusão, toda `<th><span class=\"sr-only\">Ações</span></th>` do sistema virava \"texto cortado\".");
    linhas.push("- **O que esta suíte NÃO mede**: altura. `dvh` muda de valor quando a barra de endereço do celular aparece e some, e viewport fixo em navegador headless não reproduz isso. A suspeita do `h-dvh` no Radar precisa de aparelho de verdade ou de emulação de barra — não saia daqui dizendo que está provado nem que está refutado.");
    linhas.push("");

    await writeFile(path.join(PASTA_DE_SAIDA, "relatorio.md"), linhas.join("\n"), "utf8");
    console.log(`\n[responsivo] ${totalDeDefeitos} defeitos em ${medidos.length} medições. Relatório: .responsivo/relatorio.md`);
}
