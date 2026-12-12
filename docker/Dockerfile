# Imagem do front do Maré Auto.
#
# Build do Vite em Node e entrega estática pelo nginx — sem Node em produção. O contexto é a
# RAIZ deste repositório (não mais `src/frontend` do monorepo: aqui o front É a raiz).
#
# `COPY package.json` antes do resto é o que faz o cache valer: mudar código não refaz o
# `npm install`, que é o passo caro.
FROM node:24-alpine AS build
WORKDIR /src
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
