# mareauto-web

O **front** do Maré Auto (sistema de gestão para oficina mecânica / autocenter).
React 19 + Vite + TypeScript + Tailwind v4 + react-aria (Untitled UI). PWA.

Saiu do monorepo `mare-auto` em **12/12/2026**.

## O histórico veio junto

São 35 commits reais, extraídos com `git subtree split --prefix=src/frontend` — o front estava
sob um prefixo só, então não precisou de `filter-repo`. Os caminhos foram **reenraizados**: o que
era `src/frontend/src/pages/radar/index.tsx` agora é `src/pages/radar/index.tsx`, e o
`git log -- src/pages/radar` responde aqui.

> Consequência de reenraizar: um `git log` deste repositório não encontra os commits pelo caminho
> antigo. Se precisar da história com os caminhos do monorepo, ela continua inteira no `mareauto-app`
> (que preservou os caminhos originais) e no `mare-auto` local.

## Rodar

```bash
npm install
npm run dev          # http://localhost:5173
```

O Vite faz proxy de `/api` para a API. O destino vem de `VITE_API_URL` (padrão
`http://localhost:5187`, a API do Docker — nesta máquina o `dotnet run` local não funciona por
causa do Controle Inteligente de Aplicativos do Windows).

## Testar

```bash
npx tsc -b
npx vitest run
npx vite build
```

> Os testes rodam em **Node, sem DOM**: a renderização é por `renderToStaticMarkup`, e arquivos
> se leem por `?raw`/`import.meta.glob` do Vite — nunca `node:fs`, que não existe no
> `tsconfig.app.json`.

## Imagem

```bash
docker build -f docker/Dockerfile -t mareauto-web .
```

Build do Vite em Node e entrega estática por nginx, sem Node em produção. O build de verdade
acontece no GitHub Actions (`.github/workflows/build.yml`), que publica em
`ghcr.io/<owner>/mareauto-web` com o SHA do commit e `latest`.

**Por que não se constrói no servidor:** a EC2 de staging é compartilhada com vários sistemas.

## Branches

| | |
|---|---|
| `staging` | homologação — é **esta** que o servidor de staging acompanha |
| `main` | produção |

As duas apontam para o mesmo commit: a produção ainda não existe.

## Onde fica o resto

| | repositório |
|---|---|
| backend do Maré Auto | `mareauto-app` |
| infraestrutura (compose, nginx do edge, deploy) | `neohub`, branch `staging` |
| especificação do produto, incluindo `TELAS.md` e o contrato da API | `mareauto-app`, em `docs/` |

## O contrato com a API não tem rede de proteção

`src/lib/api/*.ts` espelha à mão os DTOs do C#. Nada no compilador liga os dois: um campo
renomeado no backend vira `undefined` aqui, em silêncio, em tempo de execução.

Era assim também no monorepo — separar não piorou. Mas agora as duas mudanças não cabem no mesmo
commit, então **a ordem importa**: publique o backend compatível primeiro (campo novo opcional),
depois o front. O caminho inverso quebra a tela de quem estiver com a aba aberta.
