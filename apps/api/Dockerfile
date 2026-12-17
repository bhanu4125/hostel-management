# API image. Build context is the repository root (pnpm workspace):
#   docker build -f apps/api/Dockerfile -t hms-api .
FROM node:22-alpine
RUN corepack enable

WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile

COPY apps/api ./apps/api
COPY packages/shared ./packages/shared

# Prisma client generation needs a DATABASE_URL-shaped value (no connection).
ARG DATABASE_URL=postgresql://postgres:postgres@localhost:5432/hostel_management
ENV DATABASE_URL=${DATABASE_URL} NODE_ENV=production
RUN pnpm --filter @hms/api run db:generate

EXPOSE 4000

# Apply migrations, then start (the API runs via tsx, matching package.json).
CMD ["sh", "-c", "pnpm --filter @hms/api run db:deploy && pnpm --filter @hms/api exec tsx src/index.ts"]
