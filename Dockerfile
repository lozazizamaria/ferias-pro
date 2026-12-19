# v217: Node 22 (node:sqlite com WAL exige >= 22.5) + rsvg-convert e fontes para
# os PNGs de marca e gráficos do WhatsApp.
FROM node:22-alpine

RUN apk add --no-cache rsvg-convert ttf-dejavu || apk add --no-cache librsvg ttf-dejavu

WORKDIR /app

# Zero dependências externas NPM: basta copiar o código da aplicação.
# O .dockerignore impede .env, .master.key, banco e backups de entrarem na imagem.
COPY package.json ./
COPY server ./server
COPY app ./app

RUN rm -rf /app/server/data && mkdir -p /app/data

EXPOSE 3080 25

ENV NODE_ENV=production
ENV PORT=3080
ENV HOST=0.0.0.0
ENV DATA_DIR=/app/data

VOLUME ["/app/data"]

CMD ["node", "server/server.js"]
