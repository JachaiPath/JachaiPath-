# JachaiPath web app (Next.js standalone). Build from the repository root:
#   docker build -f web/Dockerfile -t jachaipath-web .
FROM node:22-alpine AS deps
WORKDIR /app
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY web/ ./
COPY api/app ../api/app
COPY data ../data
# The /api rewrite target is fixed at build time.
ARG API_INTERNAL_URL=http://api:8000
ARG NEXT_PUBLIC_DEMO_MODE=true
ENV API_INTERNAL_URL=$API_INTERNAL_URL NEXT_PUBLIC_DEMO_MODE=$NEXT_PUBLIC_DEMO_MODE \
    NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S web && adduser -S web -G web
COPY --from=build --chown=web:web /app/.next/standalone ./
COPY --from=build --chown=web:web /app/.next/static ./.next/static
COPY --from=build --chown=web:web /app/public ./public
# serve.mjs rewrites X-Forwarded-For so clients cannot choose the address the API rate-limits.
COPY --chown=web:web web/serve.mjs ./serve.mjs
ENV TRUSTED_PROXY_HOPS=0
USER web
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/bn').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "serve.mjs"]
