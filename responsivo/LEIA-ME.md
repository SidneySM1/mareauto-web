# Suíte de responsividade

Mede geometria de verdade: abre o Chrome em **390×844** (celular do pátio) e **1280×800** (PC da
recepção), varre a árvore do DOM e falha quando algo transborda, sai da tela ou fica pequeno
demais para o dedo. É a trava do NF-02 (`docs/REQUISITOS.md:433`), que exige as duas larguras em
todas as telas e nunca havia sido medido.

## Como rodar

```bash
cd src/frontend
npm run responsivo
```

**Antes de medir, reconstrua o alvo** — senão mede-se a imagem anterior:

```bash
docker compose -f docker/docker-compose.local.yml up -d --build front
```

O alvo é `http://localhost:8087`, o serviço `front` deste repositório. **Não é
`http://mareauto.localhost`**: aquele endereço é servido pelo proxy `edge` para o container
`mareauto-web`, construído do espelho de deploy em `C:\Users\Sidney\mareauto-web`. A 1ª rodada
desta suíte mediu lá por engano, seis commits atrasada, e nada denunciava — as telas montavam e
os defeitos pareciam plausíveis. O `globalSetup` agora compara os `data-testid` da árvore com o
bundle servido e **recusa medir** artefato atrasado.

A saída vai para `.responsivo/` (fora do git):

- `relatorio.md` — o relatório, com rota, largura, seletor, medida e print por defeito;
- `prints/` — print recortado NO elemento de cada defeito;
- `dados/` — um JSON por rota × largura, para quem quiser filtrar na mão;
- `playwright-html/` — o relatório do Playwright, com trace das falhas.

Variáveis úteis:

| Variável | Para quê |
|---|---|
| `RESPONSIVO_URL` | medir outro endereço (padrão `http://localhost:8087`) |
| `MOVIMENTO=reduzido` | medir o caminho de `prefers-reduced-motion: reduce` (no Radar é outro layout) |
| `CANAL` | `msedge` em vez de `chrome` |
| `RESPONSIVO_EXIGIR_FONTE=0` | não exigir a Inter carregada (máquina sem internet; medida deixa de ser comparável) |

## O que é cada arquivo

| Arquivo | Papel |
|---|---|
| `playwright.config.ts` | as duas larguras, o canal do navegador, relógio e fuso fixos |
| `auxiliares/sessao.ts` | `globalSetup`: entra pela API, grava `storageState`, descobre os ids |
| `auxiliares/rotas.ts` | as 10 rotas e como cada uma chega a um estado estável |
| `auxiliares/coleta.ts` | roda DENTRO do navegador; só colhe números |
| `auxiliares/medidas.ts` | **as sete regras**; não importa Playwright |
| `auxiliares/medidas.test.ts` | os testes das regras, no Vitest (entram no `npm test`) |
| `coleta.spec.ts` | testes DA COLHEITA, com DOM montado à mão num navegador de verdade |
| `auxiliares/relatorio.ts` | `globalTeardown`: junta os JSONs no `relatorio.md` |
| `responsivo.spec.ts` | um teste por rota × largura |

## Por que `medidas.ts` não importa Playwright

Porque assim as regras rodam no Vitest que já existe, em Node, sem navegador — e a trava passa a
ter trava. O projeto já pagou por regra de layout sem teste: os 886 testes de então passavam com
a tela do Radar sem saída, porque todos olhavam CONTEÚDO e nenhum olhava geometria.

As funções recebem o resultado da coleta (retângulos, estilos computados, classes) e devolvem a
lista de defeitos. Mexer em limiar é mexer em `medidas.ts`, no bloco do topo, e os testes dizem
na hora se a mudança afrouxou alguma regra.

## Por que não roda no `npm test`

O `vitest run` atual roda 989 testes em ~20 s sem navegador. Misturar faria todo mundo esperar
dois minutos para rodar um teste de rótulo. Por isso são dois comandos, e o Vitest exclui
`responsivo/**/*.spec.ts` explicitamente (`vite.config.ts`). Os `.test.ts` de dentro de
`responsivo/` continuam no `npm test`: são os testes das regras.

## Por que o navegador é o Chrome instalado, e não o do Playwright

O Smart App Control do Windows 11 recusa executar binário novo e não assinado, e o Chromium que
o Playwright baixa cai nisso: o `launch` morre com `spawn UNKNOWN`, sem explicar. É o mesmo
motivo que obriga o backend a compilar em Docker. O Chrome e o Edge instalados são assinados e
sobem — os dois foram testados. **Nunca desligue o Smart App Control para contornar.**

Instale as dependências com `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` para não baixar um navegador
inútil. Os dois Dockerfiles do front já trazem essa variável, senão o `npm install`/`npm ci`
deles quebra em Alpine (musl não tem binário do Chromium).

## As guardas contra o verde falso

Um teste vermelho errado custa uma tarde. Um teste **verde** errado custa a confiança na suíte
inteira — e já aconteceu aqui: com dois workers, a sessão morria no meio, três rotas mediam a
**tela de login** (24 elementos, nenhum defeito) e passavam. Três coisas impedem a volta disso:

1. **A URL medida tem de ser a pedida.** Se o app desviou para `/login` ou `/sem-acesso`, o teste
   falha dizendo isso. Antes, o seletor de pronto (`main h1`) casava com o "Entrar" e a medição
   seguia feliz.
2. **A colheita tem de ser plausível.** Abaixo de 40 elementos não é uma tela deste sistema (a
   mais enxuta mede 66), e "0 defeitos" ali seria mentira com cara de aprovação.
3. **O limitador tem de ser nomeado.** São 300 req/min por usuário e a tela de nova entrada pede
   ~60 logos de marca. Um 429 em dado de tela chegava ao Playwright como "element(s) not found",
   indistinguível de defeito de layout; agora a mensagem diz "o limitador recusou". As imagens
   ficam em cache na execução inteira e têm nova tentativa, que é o que evita o estouro.

E **um worker só**: `AuthEndpoints.cs:96-100` rotaciona e revoga o refresh token a cada uso, então
dois contextos partindo do mesmo `storageState` se derrubam. Paralelizar exige um login por
worker; o porquê está escrito na config, onde quem for tentar vai ler.

## Movimento: medir o que a maioria vê

A suíte roda com `prefers-reduced-motion: no-preference`, e congela animação injetando CSS de
duração zero. São coisas diferentes, e confundi-las custou caro: com `reducedMotion: "reduce"`
fixo, o Radar servia **outro caminho de código** (`min-h-full` com botões Anterior/Próxima) e a
suíte nunca media o deck que a maioria das pessoas vê. Congelar animação deixa o medidor quieto;
mentir sobre a preferência troca o layout.

## A isenção que mantém a suíte viva

Esta base usa `overflow-x-auto` **de propósito** em 31 lugares (faixa de KPIs, carga de
mecânicos, tabela de orçamento com fallback `md:hidden`). Uma regra ingênua falharia em tudo e
seria desligada na primeira semana.

A regra não cita arquivo nenhum pelo nome: sobe do elemento até a raiz e para no **primeiro**
ancestral com `overflow` diferente de `visible` no eixo. `auto`/`scroll` = o conteúdo é
alcançável, não é defeito. `hidden`/`clip` = inalcançável, é defeito. E o próprio ancestral
rolável continua sendo medido como elemento, que é como se pega "a faixa de chips é que estourou
a tela".
