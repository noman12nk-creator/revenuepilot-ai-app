FROM oven/bun:1.4.5 AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

FROM oven/bun:1.4.5-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

COPY --from=build /app/server.ts ./server.ts
COPY --from=build /app/server ./server
COPY --from=build /app/firebase-applet-config.json ./firebase-applet-config.json
COPY --from=build /app/dist ./dist

USER bun
EXPOSE 8080
CMD ["bun", "run", "server.ts"]
