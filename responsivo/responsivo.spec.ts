// Um teste por rota × largura. É o único arquivo da suíte que fala com o navegador.
//
// A divisão: aqui se NAVEGA e se COLHE; `auxiliares/medidas.ts` JULGA (e por isso é testável pelo
// Vitest, sem navegador); `auxiliares/relatorio.ts` escreve o que foi achado.
//
// O resultado esperado desta suíte não é verde. É a primeira medição de geometria que este
// projeto faz — os 945 testes que já existem rodam em Node sem DOM, e a única defesa de layout
// era afirmar que a string "lg:hidden" aparece no HTML.
import path from "node:path";
import { expect, test } from "@playwright/test";
import { coletarDoDom, TETO_DE_ELEMENTOS } from "./auxiliares/coleta";
import { agrupar, avaliar, coletaPlausivel, type Defeito } from "./auxiliares/medidas";
import { gravarResultado, PASTA_DE_PRINTS, prepararPastas, type ResultadoDaRota } from "./auxiliares/relatorio";
import { carregarContexto, conferirQueNaoCaiuNoLogin, montarRotas } from "./auxiliares/rotas";
import { DATA_FIXA } from "./auxiliares/sessao";

/** Máximo de prints por medição. Vinte linhas com o mesmo botão pequeno não precisam de vinte PNGs. */
const TETO_DE_PRINTS = 8;

/** Margem em volta do elemento no print recortado, para dar contexto de onde ele está. */
const MARGEM_DO_PRINT = 24;

/**
 * Exigir a Inter carregada. Métrica de fonte diferente = medida diferente: sem isto a suíte
 * mede Segoe UI nesta máquina e Liberation num runner, e os números deixam de ser comparáveis.
 * `RESPONSIVO_EXIGIR_FONTE=0` dispensa (máquina sem internet), ao custo de medida não comparável.
 */
const EXIGIR_FONTE = process.env.RESPONSIVO_EXIGIR_FONTE !== "0";

/**
 * Congela animação e transição SEM tocar em `prefers-reduced-motion`.
 *
 * A diferença importa: `reducedMotion: "reduce"` faz o app escolher outro layout (no Radar,
 * outro caminho de código inteiro), enquanto isto só faz o que já existe parar de se mexer na
 * hora de medir. O medidor fica quieto; o app continua vendo um usuário comum.
 */
const CSS_SEM_MOVIMENTO = `*, *::before, *::after {
    animation-duration: 0s !important;
    animation-delay: 0s !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0s !important;
    transition-delay: 0s !important;
    scroll-behavior: auto !important;
}`;

/**
 * Endereços de IMAGEM da API. Separados do resto de propósito, por dois motivos.
 *
 * São o que estoura a cota: a tela de nova entrada pede ~60 logos de marca de uma vez, o Radar
 * pede ~30 fotos por carga, e o limite é de 300 requisições por minuto por usuário
 * (`LimiteDeRequisicoes.cs`). Vinte cargas de página estouram com folga, e a medição morre por
 * um motivo que não tem nada a ver com layout.
 *
 * E são INOFENSIVOS de cachear: o logo da Fiat é o mesmo byte a byte em toda rota e em toda
 * execução. Guardar e reservir não muda um pixel do que se mede — muda só quantas vezes se
 * pede. Dado de TELA (`/api/os`, `/api/auth/me`) nunca entra aqui: se ESSE for recusado, a tela
 * fica errada de verdade e a medição tem de parar e dizer por quê.
 */
const IMAGENS_DA_API = /\/api\/(?:vehicles\/(?:brands\/[^/]+\/logo|preview\/imagem)|arquivos\/)/;

/**
 * Cache de imagem que vive a execução inteira. Com `workers: 1` é um processo só, então um
 * `Map` de módulo basta: cada URL distinta é pedida uma vez na primeira rota que precisar dela
 * e reservida nas outras dezenove.
 */
const cacheDeImagens = new Map<string, { corpo: Buffer; tipo: string }>();

/**
 * Serve imagem do cache; quando precisa buscar e leva 429, espera e tenta de novo.
 *
 * O retry existe porque imagem recusada por cota não é defeito nem notícia — é ruído de
 * infraestrutura. Insistir devagar resolve, e deixa a guarda de cota livre para falar só do
 * que importa: dado de tela recusado.
 */
async function servirImagemComCache(rota: import("@playwright/test").Route): Promise<void> {
    const url = rota.request().url();
    const guardado = cacheDeImagens.get(url);
    if (guardado) {
        await rota.fulfill({ body: guardado.corpo, contentType: guardado.tipo });
        return;
    }

    for (let tentativa = 0; tentativa < 3; tentativa++) {
        const resposta = await rota.fetch().catch(() => null);
        if (!resposta) break;
        if (resposta.status() === 429) {
            await new Promise((pronto) => setTimeout(pronto, 1500 * (tentativa + 1)));
            continue;
        }
        const corpo = await resposta.body().catch(() => null);
        if (!corpo) break;
        cacheDeImagens.set(url, { corpo, tipo: resposta.headers()["content-type"] ?? "image/png" });
        await rota.fulfill({ response: resposta, body: corpo });
        return;
    }
    // Desistiu: deixa passar para o navegador tratar como imagem quebrada. Uma imagem que não
    // carrega aparece como `naturalWidth` 0, e a regra de imagem sabe lidar com isso.
    await rota.continue().catch(() => undefined);
}

const contexto = await carregarContexto();
const rotas = montarRotas(contexto);

test.describe("responsividade", () => {
    for (const rota of rotas) {
        test(`${rota.rotulo}`, async ({ page }, info) => {
            const largura = page.viewportSize()?.width ?? 0;
            const altura = page.viewportSize()?.height ?? 0;
            await prepararPastas();

            // O limitador da API são 300 req/min por usuário (`LimiteDeRequisicoes.cs`), e cada
            // carga do `/radar` pede ~30 imagens. Umas quinze cargas estouram, o 429 cai no
            // `/api/auth/me` ou na consulta da tela, e a falha chega ao Playwright como
            // "element(s) not found" — INDISTINGUÍVEL de defeito de layout. Anotar os 429 é o
            // que permite dizer "o limitador recusou" em vez de deixar a suite inventar uma
            // explicação geométrica para um problema de cota.
            const recusasPorCota: string[] = [];
            page.on("response", (resposta) => {
                // Só dado de TELA conta. Imagem recusada é ruído de cota, já tratado com cache e
                // nova tentativa em `servirImagemComCache`; contá-la aqui faria a guarda gritar
                // por algo que não atrapalha a medição.
                if (resposta.status() === 429 && !IMAGENS_DA_API.test(resposta.url())) {
                    recusasPorCota.push(new URL(resposta.url()).pathname);
                }
            });

            await page.route(IMAGENS_DA_API, servirImagemComCache);

            // Congela a data ANTES de navegar: "há 15 h" calculado na montagem muda de largura
            // a cada hora que passa, e isso viraria defeito falso de texto cortado.
            await page.clock.setFixedTime(DATA_FIXA);

            await page.addStyleTag({ content: CSS_SEM_MOVIMENTO }).catch(() => undefined);
            await page.goto(rota.caminho, { waitUntil: "domcontentloaded" });
            // De novo depois de navegar: a folha injetada antes do `goto` morre com a navegação.
            await page.addStyleTag({ content: CSS_SEM_MOVIMENTO }).catch(() => undefined);

            // GUARDA 0: a API recusou por cota? Se recusou, nada do que se medir depois vale, e
            // o motivo precisa estar escrito — senão o próximo a ler vê "elemento não achado" e
            // vai procurar defeito de layout onde houve estouro de limite.
            const avisarCota = () => {
                if (recusasPorCota.length === 0) return null;
                const caminhos = [...new Set(recusasPorCota)].join(", ");
                return `o limitador da API recusou ${recusasPorCota.length} requisição(ões) com 429 (${caminhos}). São 300 req/min por usuário e cada carga do Radar pede ~30 imagens — espere um minuto e rode de novo. NÃO é defeito de layout.`;
            };

            // GUARDA 1, antes de esperar por qualquer conteúdo: o navegador está NA TELA PEDIDA?
            // Com a sessão morta o app manda para `/login`, que tem `main h1` e monta sem erro —
            // o seletor de pronto casa, a coleta funciona, e a suite mede a tela de login e
            // PASSA. Aconteceu em três rotas. Falha com o motivo escrito, nunca passa.
            const desvio = conferirQueNaoCaiuNoLogin(page.url(), rota.caminho);
            expect(desvio, `NÃO MEDIDO — ${rota.rotulo} a ${largura} px: ${desvio ?? ""}${recusasPorCota.length > 0 ? ` (e ${avisarCota()})` : ""}`).toBeNull();

            // A tela montou? Esperar pelo seletor em vez de por um tempo fixo é o que impede
            // medir o esqueleto de carregamento, que tem geometria própria e errada.
            //
            // `filter({ visible: true })` e não `.first()`: num seletor com vírgula o Playwright
            // resolve por ordem de DOCUMENTO, não de seletor, e `.first()` pode cair num
            // elemento escondido por breakpoint. Foi o que aconteceu no `/radar` em 390 px — o
            // `<h1>` da página vive na barra lateral `hidden lg:flex`, então o primeiro casamento
            // era um `h1` com `display: none` e a rota inteira ficou sem medição.
            await expect(page.locator(rota.seletorDePronto).filter({ visible: true }).first())
                .toBeVisible({ timeout: 25_000 })
                .catch((erro: unknown) => {
                    // A tela não montou. Se houve 429, a causa é essa, e dizer isso poupa
                    // horas de caçada a um defeito de layout que não existe.
                    const cota = avisarCota();
                    throw new Error(cota ? `NÃO MEDIDO — ${rota.rotulo} a ${largura} px: ${cota}` : String(erro));
                });
            await page.waitForLoadState("networkidle").catch(() => undefined);

            // Fonte: esperar o carregamento e CONFERIR que é a Inter mesmo.
            await page.evaluate(() => document.fonts.ready);
            const temInter = await page.evaluate(() => document.fonts.check("16px Inter"));
            if (EXIGIR_FONTE) {
                expect(
                    temInter,
                    "A Inter não carregou (index.html baixa do Google Fonts). Toda medida de largura de texto sairia errada — rode com RESPONSIVO_EXIGIR_FONTE=0 para medir mesmo assim, ciente de que os números não são comparáveis.",
                ).toBe(true);
            }

            // Tela vazia PULA com aviso, nunca falha: a fila do Radar muda todo dia e o pátio
            // depende de OS abertas. Teste que falha porque hoje veio vazio é desligado em uma
            // semana — e aí a trava inteira vai junto.
            if (rota.seletorDeDado) {
                const temDado = await page
                    .locator(rota.seletorDeDado)
                    .first()
                    .waitFor({ state: "attached", timeout: 10_000 })
                    .then(() => true)
                    .catch(() => false);

                if (!temDado) {
                    const motivo = `tela vazia: nada casou com \`${rota.seletorDeDado}\``;
                    info.annotations.push({ type: "pulou", description: motivo });
                    await gravarResultado({
                        rota: rota.nome,
                        rotulo: rota.rotulo,
                        caminho: rota.caminho,
                        largura,
                        altura,
                        porQue: rota.porQue,
                        pulou: motivo,
                        defeitos: [],
                        prints: [],
                        elementosMedidos: 0,
                        elementosIgnoradosPorTeto: 0,
                    });
                    test.skip(true, `${rota.rotulo}: ${motivo}. Não é defeito de responsividade.`);
                    return;
                }
            }

            // Sobe ao topo e deixa o layout assentar: a coleta usa `getBoundingClientRect`, que é
            // relativo à viewport, e o print recortado usa as mesmas coordenadas.
            await page.evaluate(() => window.scrollTo(0, 0));
            await page.waitForTimeout(400);

            const coleta = await page.evaluate(coletarDoDom, TETO_DE_ELEMENTOS);

            // GUARDA 2: colheu gente demais de menos? Zero defeito pode significar "tela boa" ou
            // "não havia tela" — e as duas saíam iguais no relatório. A tela de login mede 24
            // elementos; a rota mais enxuta deste sistema mede 66. Abaixo do piso, isto não é
            // uma tela do app, e dizer "0 defeitos" seria mentira com cara de aprovação.
            const implausivel = coletaPlausivel(coleta) ?? avisarCota();
            expect(implausivel, `NÃO MEDIDO — ${rota.rotulo} a ${largura} px: ${implausivel ?? ""}`).toBeNull();

            const defeitos = avaliar(coleta);
            const agrupados = agrupar(defeitos);

            // Print recortado NO ELEMENTO, não da tela inteira: é o que transforma "falhou" em
            // "olhe aqui". O recorte é em coordenadas de página, e por isso a coleta foi feita
            // com a rolagem no topo.
            const prints: (string | null)[] = [];
            for (let i = 0; i < agrupados.length; i++) {
                const { defeito } = agrupados[i];
                if (i >= TETO_DE_PRINTS || !defeito.retangulo) {
                    prints.push(null);
                    continue;
                }
                prints.push(await recortar(page, rota.nome, largura, i, defeito));
            }

            const resultado: ResultadoDaRota = {
                rota: rota.nome,
                rotulo: rota.rotulo,
                caminho: rota.caminho,
                urlMedida: page.url(),
                largura,
                altura,
                porQue: rota.porQue,
                pulou: null,
                defeitos,
                prints,
                elementosMedidos: coleta.elementos.length,
                elementosIgnoradosPorTeto: coleta.elementosIgnoradosPorTeto,
            };
            await gravarResultado(resultado);

            // A asserção. Falhar aqui é o trabalho da suíte: cada linha da mensagem é um defeito
            // com a medida que o prova.
            const resumo = agrupados
                .map(({ defeito, repeticoes }) => `· [${defeito.regra}] ${defeito.etiqueta} — ${defeito.medida}${repeticoes > 1 ? ` (${repeticoes}×)` : ""}\n  ${defeito.seletor}`)
                .join("\n");
            expect(defeitos, `${defeitos.length} defeitos em ${rota.rotulo} a ${largura} px:\n${resumo}\n`).toHaveLength(0);
        });
    }
});

/** Recorta o print na área do elemento, com margem, clamped para dentro da página. */
async function recortar(
    page: import("@playwright/test").Page,
    nome: string,
    largura: number,
    indice: number,
    defeito: Defeito,
): Promise<string | null> {
    const rect = defeito.retangulo;
    if (!rect) return null;

    const paginaInteira = await page.evaluate(() => ({
        largura: Math.max(document.documentElement.scrollWidth, window.innerWidth),
        altura: Math.max(document.documentElement.scrollHeight, window.innerHeight),
    }));

    // Elemento fora da tela à esquerda tem x negativo (foi o caso do botão de sair em −86): o
    // recorte precisa começar em 0 e continuar largo, senão o print sai vazio.
    const x = Math.max(0, Math.floor(rect.esquerda - MARGEM_DO_PRINT));
    const y = Math.max(0, Math.floor(rect.topo - MARGEM_DO_PRINT));
    const w = Math.min(paginaInteira.largura - x, Math.ceil(Math.max(rect.largura, 1) + MARGEM_DO_PRINT * 2 + (rect.esquerda < 0 ? -rect.esquerda : 0)));
    const h = Math.min(paginaInteira.altura - y, Math.ceil(Math.max(rect.altura, 1) + MARGEM_DO_PRINT * 2));
    if (w <= 0 || h <= 0) return null;

    const arquivo = path.join(PASTA_DE_PRINTS, `${nome}-${largura}-${String(indice + 1).padStart(2, "0")}-${defeito.regra}.png`);
    await page
        .screenshot({ path: arquivo, fullPage: true, clip: { x, y, width: w, height: h }, animations: "disabled" })
        .catch(() => undefined);
    return path.relative(path.join(PASTA_DE_PRINTS, "..", ".."), arquivo).replace(/\\/g, "/");
}
