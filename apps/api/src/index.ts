import { PrismaClient } from "@prisma/client";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { authenticate } from "./modules/auth/auth.middleware.js";
import { PrismaAuthRepository } from "./modules/auth/auth.repository.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { AuthService } from "./modules/auth/auth.service.js";
import { PrismaUsersRepository } from "./modules/users/users.repository.js";
import { createUsersRouter } from "./modules/users/users.routes.js";
import { UsersService } from "./modules/users/users.service.js";

const prisma = new PrismaClient();
const repository = new PrismaAuthRepository(prisma);
const authService = new AuthService(repository, {
  jwtSecret: env.JWT_SECRET,
  accessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
  refreshExpiresInDays: env.JWT_REFRESH_EXPIRES_IN_DAYS,
});

const usersService = new UsersService(new PrismaUsersRepository(prisma));

const app = createApp({
  authRouter: createAuthRouter(authService, authenticate(env.JWT_SECRET, repository)),
  usersRouter: createUsersRouter(usersService, authenticate(env.JWT_SECRET, repository)),
});

const server = app.listen(env.API_PORT, () => {
  process.stdout.write(`API listening on http://localhost:${env.API_PORT} (${env.NODE_ENV})\n`);
});

async function shutdown(signal: string): Promise<void> {
  process.stdout.write(`Received ${signal}; shutting down\n`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
