# Stage 1: Install all dependencies (with Prisma schema available for postinstall)
FROM node:24-alpine AS dependencies
WORKDIR /app

RUN apk add --no-cache openssl

COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY apps/api/prisma ./apps/api/prisma

RUN npm ci

# Stage 2: Build workspaces (shared, api + prisma client, web)
FROM dependencies AS builder
WORKDIR /app

COPY tsconfig.base.json tsconfig.json ./
COPY packages/ ./packages/
COPY apps/ ./apps/

RUN npm run build

# Stage 3: Production API image
FROM node:24-alpine AS api
WORKDIR /app

RUN apk add --no-cache openssl \
  && npm install -g --no-audit --no-fund prisma@6.19.3

ENV NODE_ENV=production
ENV PORT=3000
ENV LOG_LEVEL=info

COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY apps/api/prisma ./apps/api/prisma

RUN npm ci --omit=dev --ignore-scripts --workspace=@aureon/shared --workspace=@aureon/api

COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/api/dist ./apps/api/dist

EXPOSE 3000

CMD ["sh", "-c", "prisma migrate deploy --schema=apps/api/prisma/schema.prisma && exec node apps/api/dist/server.js"]

# Stage 4: Production Web image (Nginx serving static bundle + reverse proxy to API)
FROM nginx:1.27-alpine AS web

COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

EXPOSE 80
