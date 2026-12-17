# Web image. Build context is the repository root (pnpm workspace):
#   docker build -f apps/web/Dockerfile -t hms-web \
#     --build-arg NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1 .
FROM node:22-alpine
RUN corepack enable

WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile

COPY apps/web ./apps/web
COPY packages/shared ./packages/shared

# NEXT_PUBLIC_* is inlined at build time: browsers call the API directly.
ARG NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} NODE_ENV=production
RUN pnpm --filter @hms/web run build

EXPOSE 3000

CMD ["pnpm", "--filter", "@hms/web", "exec", "next", "start", "-p", "3000"]
