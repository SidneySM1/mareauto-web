// Converte uma ilustração de carro TRAÇADA (aquelas de banco de imagem, 300-400 KB) na silhueta de
// uma cor que `SilhuetaDoVeiculo` usa como máscara.
//
// POR QUE ISTO EXISTE, e não "baixei o SVG e botei na pasta": os arquivos que vêm desses bancos não
// são desenho vetorial, são FOTO VETORIZADA. Medido nos três que o Sidney baixou em 13/12/2026:
//
//   | arquivo | tamanho | caminhos | cores distintas |
//   |---|---|---|---|
//   | sedan   | 320 KB | 851  | 535 |
//   | suv     | 413 KB | 1016 | 661 |
//   | picape  | 382 KB | 947  | 591 |
//
// As centenas de cores são ruído de anti-aliasing do traçado: todas são quase-pretas ou
// quase-brancas. E o primeiro caminho de cada arquivo é um RETÂNGULO CREME cobrindo o viewBox
// inteiro — que, posto num card, pinta um quadrado creme no tema claro e um borrão no escuro.
//
// O que este script faz, nesta ordem:
//   1. joga fora o retângulo de fundo;
//   2. separa os caminhos por luminância: os escuros são o desenho, os claros eram o fundo creme
//      aparecendo entre os traços — e viram transparência;
//   3. descarta cacos menores que 6/1024 do desenho (poeira do traçado, invisível no tamanho de
//      uso: no avatar de 24 px isso é um sétimo de pixel);
//   4. arredonda as coordenadas para uma casa decimal.
//
// Resultado medido: 320-413 KB → 59-97 KB, 14-20 KB em gzip, uma cor só. A silhueta é usada como
// `mask-image`, então quem dá a cor é o CSS (`bg-current`) e ela segue o tema — que é o que o
// arquivo original, com preto cravado, não conseguia fazer.
//
// Uso:  node scripts/silhuetas.mjs <entrada.svg> <saida.svg>
import { readFileSync, writeFileSync } from "node:fs";

/** Luminância relativa, para separar o traço do fundo. */
function luminancia(hex) {
    const n = Number.parseInt(hex.slice(1), 16);
    return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

/** Extensão aproximada do caminho, em unidades do viewBox. Serve só para achar caco. */
function extensao(d) {
    const nums = d.match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
    let x = 0;
    let y = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i + 1 < nums.length; i += 2) {
        x += nums[i];
        y += nums[i + 1];
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
    }
    return Math.max(maxX - minX, maxY - minY);
}

export function converter(bruto, { minimo = 6 } = {}) {
    let traco = 0;
    let claro = 0;
    let caco = 0;

    let saida = bruto.replace(/<path\b([^>]*?)\/>/g, (_todo, attrs) => {
        const d = /\bd="([^"]*)"/.exec(attrs)?.[1];
        if (!d) return "";

        // O retângulo do fundo: cobre o viewBox inteiro e é o que pintaria o quadrado creme.
        if (/^m0 0h1024v1024h-1024v-1024$/.test(d.trim())) return "";

        const cor = /\bfill="(#[0-9a-fA-F]{6})"/.exec(attrs)?.[1];
        if (cor && luminancia(cor) >= 0.5) {
            claro++;
            return "";
        }
        if (extensao(d) < minimo) {
            caco++;
            return "";
        }
        traco++;
        return `<path d="${d}"/>`;
    });

    saida = saida
        .replace(/<g\b[^>]*>/g, "<g>")
        .replace("<svg", '<svg fill="#000"')
        .replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n) * 10) / 10))
        .replace(/\n\s*/g, "")
        .replace(/<g><\/g>/g, "");

    return { saida, traco, claro, caco };
}

// Só roda quando chamado direto, para o teste poder importar `converter`.
if (process.argv[1]?.endsWith("silhuetas.mjs")) {
    const [entrada, destino] = process.argv.slice(2);
    if (!entrada || !destino) {
        console.error("uso: node scripts/silhuetas.mjs <entrada.svg> <saida.svg>");
        process.exit(1);
    }
    const bruto = readFileSync(entrada, "utf8");
    const { saida, traco, claro, caco } = converter(bruto);
    writeFileSync(destino, saida);
    console.log(
        `${entrada} → ${destino}: ${Math.round(bruto.length / 1024)} KB → ${Math.round(saida.length / 1024)} KB` +
            ` (${traco} traços, ${claro} claros e ${caco} cacos fora)`,
    );
}
