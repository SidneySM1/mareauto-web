# Imagem do front do Maré Auto.
#
# Build do Vite em Node e entrega estática pelo nginx — sem Node em produção. O contexto é a
# RAIZ deste repositório (não mais `src/frontend` do monorepo: aqui o front É a raiz).
#
# `COPY package.json` antes do resto é o que faz o cache valer: mudar código não refaz o
# `npm install`, que é o passo caro.
FROM node:24-alpine AS build
WORKDIR /src
# O `npm ci` instala TAMBÉM as devDependencies, e uma delas é o @playwright/test (suíte de
# responsividade, pasta `responsivo/`). O postinstall dele baixa o Chromium, que não tem binário
# para musl (Alpine) e seria inútil numa imagem que só roda `vite build`. Sem esta variável o
# build QUEBRA ao instalar as dependências — e esta é a imagem que vai para produção.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY . ./
# Pré-comprime o que o nginx serve com `gzip_static`: comprimir uma vez no build é melhor que a
# cada requisição, e o mecânico no 4G do pátio é quem paga a diferença.
RUN npx vite build \
    && find dist -type f \( -name '*.js' -o -name '*.css' -o -name '*.html' -o -name '*.svg' -o -name '*.json' \) -size +1k \
       -exec gzip -9 -k {} \;

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 8080
