FROM node:22 AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev && rm -rf .next/cache

FROM node:22
ENV NODE_ENV=production UPLOAD_DIR=/data/uploads TZ=America/Toronto
WORKDIR /app
COPY --from=build /app ./
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
EXPOSE 3000
CMD ["sh", "-c", "npm run db:deploy && exec node_modules/.bin/next start"]
