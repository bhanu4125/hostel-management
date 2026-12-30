import { PrismaClient } from "@prisma/client";
import { createInMemoryApp } from "./dev-in-memory.js";
import { createOpenApiRouter } from "./modules/openapi/openapi.routes.js";
import { MetricsService } from "./modules/metrics/metrics.service.js";
import { createMetricsRouter } from "./modules/metrics/metrics.routes.js";
import { CacheService } from "./cache/cache.service.js";
import { createKeyValueStore } from "./cache/redis-client.js";
import { rateLimit } from "./middleware/rate-limit.js";
import { createApp } from "./app.js";
import { env, parseCorsOrigins } from "./config/env.js";
import { createGracefulShutdown } from "./shutdown.js";
import { authenticate } from "./modules/auth/auth.middleware.js";
import { PrismaAuthRepository } from "./modules/auth/auth.repository.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { AuthService } from "./modules/auth/auth.service.js";
import { auditLogger } from "./modules/audit/audit.middleware.js";
import { PrismaAuditRepository } from "./modules/audit/audit.repository.js";
import { createAuditRouter } from "./modules/audit/audit.routes.js";
import { AuditService } from "./modules/audit/audit.service.js";
import { PrismaAllocationsRepository } from "./modules/allocations/allocations.repository.js";
import { createAllocationsRouter } from "./modules/allocations/allocations.routes.js";
import { AllocationsService } from "./modules/allocations/allocations.service.js";
import { PrismaBlocksRepository } from "./modules/blocks/blocks.repository.js";
import { createBlocksRouter, createFloorsRouter } from "./modules/blocks/blocks.routes.js";
import { BlocksService } from "./modules/blocks/blocks.service.js";
import { PrismaRoomsRepository } from "./modules/rooms/rooms.repository.js";
import { createBedsRouter, createRoomsRouter } from "./modules/rooms/rooms.routes.js";
import { RoomsService } from "./modules/rooms/rooms.service.js";
import { PrismaRoomSwapsRepository } from "./modules/room-swaps/room-swaps.repository.js";
import { createRoomSwapsRouter } from "./modules/room-swaps/room-swaps.routes.js";
import { RoomSwapsService } from "./modules/room-swaps/room-swaps.service.js";
import { PrismaOccupancyRepository } from "./modules/occupancy/occupancy.repository.js";
import { createOccupancyRouter } from "./modules/occupancy/occupancy.routes.js";
import { OccupancyService } from "./modules/occupancy/occupancy.service.js";
import { CurfewService } from "./modules/gatepasses/gatepasses.curfew-service.js";
import { PrismaMealFeedbackRepository } from "./modules/mess-feedback/mess-feedback.repository.js";
import { createMealFeedbackRouter } from "./modules/mess-feedback/mess-feedback.routes.js";
import { MealFeedbackService } from "./modules/mess-feedback/mess-feedback.service.js";
import { PrismaExecutiveAnalyticsRepository } from "./modules/executive-analytics/executive-analytics.repository.js";
import { createExecutiveAnalyticsRouter } from "./modules/executive-analytics/executive-analytics.routes.js";
import { ExecutiveAnalyticsService } from "./modules/executive-analytics/executive-analytics.service.js";
import {
  EmailService,
  PrismaEmailOutboxRepository,
} from "./modules/notifications/notifications.email.js";
import { PrismaFilesRepository } from "./modules/files/files.repository.js";
import { createFilesRouter } from "./modules/files/files.routes.js";
import { ExportsService } from "./modules/exports/exports.service.js";
import { createExportsRouter } from "./modules/exports/exports.routes.js";
import { FilesService } from "./modules/files/files.service.js";
import { LocalDiskFileStorage } from "./modules/files/files.storage.js";
import { PrismaNotificationsRepository } from "./modules/notifications/notifications.repository.js";
import { createNotificationsRouter } from "./modules/notifications/notifications.routes.js";
import { NotificationsService } from "./modules/notifications/notifications.service.js";
import { PrismaNoticesRepository } from "./modules/notices/notices.repository.js";
import { createNoticesRouter } from "./modules/notices/notices.routes.js";
import { NoticesService } from "./modules/notices/notices.service.js";
import { PrismaNightRollcallRepository } from "./modules/night-rollcall/night-rollcall.repository.js";
import { createNightRollcallRouter } from "./modules/night-rollcall/night-rollcall.routes.js";
import { NightRollcallService } from "./modules/night-rollcall/night-rollcall.service.js";
import { PrismaVisitorsRepository } from "./modules/visitors/visitors.repository.js";
import { createVisitorsRouter } from "./modules/visitors/visitors.routes.js";
import { VisitorsService } from "./modules/visitors/visitors.service.js";
import { PrismaFeePaymentsRepository } from "./modules/fee-invoices/fee-payments.repository.js";
import { PrismaFeeInvoicesRepository } from "./modules/fee-invoices/fee-invoices.repository.js";
import { createFeeInvoicesRouter } from "./modules/fee-invoices/fee-invoices.routes.js";
import { FeeInvoicesService } from "./modules/fee-invoices/fee-invoices.service.js";
import { PrismaComplaintsRepository } from "./modules/complaints/complaints.repository.js";
import { createComplaintsRouter } from "./modules/complaints/complaints.routes.js";
import { ComplaintsService } from "./modules/complaints/complaints.service.js";
import { PrismaMealOptOutsRepository } from "./modules/meal-opt-outs/meal-opt-outs.repository.js";
import { PrismaMessHeadcountRepository } from "./modules/mess-headcount/mess-headcount.repository.js";
import { createMessHeadcountRouter } from "./modules/mess-headcount/mess-headcount.routes.js";
import { MessHeadcountService } from "./modules/mess-headcount/mess-headcount.service.js";
import { createMealOptOutsRouter } from "./modules/meal-opt-outs/meal-opt-outs.routes.js";
import { MealOptOutsService } from "./modules/meal-opt-outs/meal-opt-outs.service.js";
import { PrismaMessMenusRepository } from "./modules/mess-menus/mess-menus.repository.js";
import { createMessMenusRouter } from "./modules/mess-menus/mess-menus.routes.js";
import { MessMenusService } from "./modules/mess-menus/mess-menus.service.js";
import { PrismaGatePassesRepository } from "./modules/gatepasses/gatepasses.repository.js";
import { createGatePassesRouter } from "./modules/gatepasses/gatepasses.routes.js";
import { GatePassesService } from "./modules/gatepasses/gatepasses.service.js";
import { PrismaWaitlistRepository } from "./modules/waitlist/waitlist.repository.js";
import { createWaitlistRouter } from "./modules/waitlist/waitlist.routes.js";
import { WaitlistService } from "./modules/waitlist/waitlist.service.js";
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

const usersRepository = new PrismaUsersRepository(prisma);
const usersService = new UsersService(usersRepository, {
  complaints: new PrismaComplaintsRepository(prisma),
  notifications: new PrismaNotificationsRepository(prisma),
  files: new PrismaFilesRepository(prisma),
});
const blocksRepository = new PrismaBlocksRepository(prisma);
const blocksService = new BlocksService(blocksRepository);
const roomsRepository = new PrismaRoomsRepository(prisma);
const roomsService = new RoomsService(roomsRepository, blocksRepository);
const auditService = new AuditService(new PrismaAuditRepository(prisma));
const allocationsRepository = new PrismaAllocationsRepository(prisma);
const waitlistService = new WaitlistService(
  new PrismaWaitlistRepository(prisma),
  allocationsRepository,
  roomsRepository,
  usersRepository,
  auditService,
);
const roomSwapsService = new RoomSwapsService(
  new PrismaRoomSwapsRepository(prisma),
  allocationsRepository,
  roomsRepository,
  auditService,
);
const allocationsService = new AllocationsService(
  allocationsRepository,
  roomsRepository,
  usersRepository,
  auditService,
  {
    onBedVacated: (bedId, actorId) =>
      waitlistService.promoteForVacatedBed(bedId, actorId).then(() => undefined),
    // Deferred lookup: occupancy/analytics services are wired just below.
    onAllocationsChanged: async () => {
      await occupancyService.invalidate();
      await executiveAnalyticsService.invalidate();
    },
  },
);

// Credential endpoints are the brute-force surface: cap them tightly.
// Redis-backed when REDIS_URL is set, in-memory otherwise.
const cacheStore = createKeyValueStore(env.REDIS_URL);
const cacheService = new CacheService(cacheStore);
const metricsService = new MetricsService();
const occupancyService = new OccupancyService(new PrismaOccupancyRepository(prisma), cacheService);
const executiveAnalyticsService = new ExecutiveAnalyticsService(
  new PrismaExecutiveAnalyticsRepository(prisma),
  cacheService,
);
const noticesService = new NoticesService(
  new PrismaNoticesRepository(prisma),
  blocksRepository,
  allocationsRepository,
  roomsRepository,
  auditService,
);
const nightRollcallService = new NightRollcallService(
  new PrismaNightRollcallRepository(prisma),
  allocationsRepository,
  roomsRepository,
  blocksRepository,
  auditService,
);
const visitorsService = new VisitorsService(
  new PrismaVisitorsRepository(prisma),
  usersRepository,
  usersRepository,
  { allocations: allocationsRepository, rooms: roomsRepository },
  auditService,
);
const feeInvoicesService = new FeeInvoicesService(
  new PrismaFeeInvoicesRepository(prisma),
  usersRepository,
  new PrismaMealOptOutsRepository(prisma),
  allocationsRepository,
  auditService,
  undefined,
  new PrismaFeePaymentsRepository(prisma),
);
const filesService = new FilesService(
  new PrismaFilesRepository(prisma),
  new LocalDiskFileStorage(env.FILE_STORAGE_DIR ?? "uploads"),
  {},
  usersRepository,
);
const exportsService = new ExportsService(usersRepository, new PrismaComplaintsRepository(prisma));
const emailService = new EmailService(new PrismaEmailOutboxRepository(prisma));
const notificationsService = new NotificationsService(new PrismaNotificationsRepository(prisma), {
  users: usersRepository,
  email: emailService,
});
const complaintsService = new ComplaintsService(
  new PrismaComplaintsRepository(prisma),
  usersRepository,
  roomsRepository,
  blocksRepository,
  auditService,
  undefined,
  (input) => notificationsService.notify(input).catch(() => undefined),
  filesService,
);
const messMenusService = new MessMenusService(new PrismaMessMenusRepository(prisma), auditService);
const messHeadcountService = new MessHeadcountService(new PrismaMessHeadcountRepository(prisma));
const messFeedbackService = new MealFeedbackService(
  new PrismaMealFeedbackRepository(prisma),
  usersRepository,
  auditService,
);
const mealOptOutsService = new MealOptOutsService(
  new PrismaMealOptOutsRepository(prisma),
  usersRepository,
  auditService,
);
const gatePassesRepository = new PrismaGatePassesRepository(prisma);
const curfewService = new CurfewService(gatePassesRepository);
const gatePassesService = new GatePassesService(
  gatePassesRepository,
  usersRepository,
  auditService,
  undefined,
  env.JWT_SECRET,
  { allocations: allocationsRepository, rooms: roomsRepository },
);
const authRateLimiter = rateLimit({
  store: cacheStore,
  windowSeconds: 60,
  max: 10,
  prefix: "ratelimit:auth",
});

const app = createApp({
  corsOrigins: parseCorsOrigins(env.WEB_ORIGIN),
  auditMiddleware: auditLogger(auditService),
  auditRouter: createAuditRouter(auditService, authenticate(env.JWT_SECRET, repository)),
  authRouter: createAuthRouter(authService, authenticate(env.JWT_SECRET, repository), {
    rateLimiter: authRateLimiter,
  }),
  usersRouter: createUsersRouter(usersService, authenticate(env.JWT_SECRET, repository)),
  blocksRouter: createBlocksRouter(blocksService, authenticate(env.JWT_SECRET, repository)),
  floorsRouter: createFloorsRouter(blocksService, authenticate(env.JWT_SECRET, repository)),
  roomsRouter: createRoomsRouter(roomsService, authenticate(env.JWT_SECRET, repository)),
  bedsRouter: createBedsRouter(roomsService, authenticate(env.JWT_SECRET, repository)),
  allocationsRouter: createAllocationsRouter(
    allocationsService,
    authenticate(env.JWT_SECRET, repository),
  ),
  waitlistRouter: createWaitlistRouter(waitlistService, authenticate(env.JWT_SECRET, repository)),
  roomSwapsRouter: createRoomSwapsRouter(
    roomSwapsService,
    authenticate(env.JWT_SECRET, repository),
  ),
  occupancyRouter: createOccupancyRouter(
    occupancyService,
    authenticate(env.JWT_SECRET, repository),
  ),
  gatePassesRouter: createGatePassesRouter(
    gatePassesService,
    authenticate(env.JWT_SECRET, repository),
    curfewService,
  ),
  messMenusRouter: createMessMenusRouter(
    messMenusService,
    authenticate(env.JWT_SECRET, repository),
  ),
  mealOptOutsRouter: createMealOptOutsRouter(
    mealOptOutsService,
    authenticate(env.JWT_SECRET, repository),
  ),
  messHeadcountRouter: createMessHeadcountRouter(
    messHeadcountService,
    authenticate(env.JWT_SECRET, repository),
  ),
  messFeedbackRouter: createMealFeedbackRouter(
    messFeedbackService,
    authenticate(env.JWT_SECRET, repository),
  ),
  complaintsRouter: createComplaintsRouter(
    complaintsService,
    authenticate(env.JWT_SECRET, repository),
  ),
  feeInvoicesRouter: createFeeInvoicesRouter(
    feeInvoicesService,
    authenticate(env.JWT_SECRET, repository),
  ),
  visitorsRouter: createVisitorsRouter(visitorsService, authenticate(env.JWT_SECRET, repository)),
  nightRollcallRouter: createNightRollcallRouter(
    nightRollcallService,
    authenticate(env.JWT_SECRET, repository),
  ),
  noticesRouter: createNoticesRouter(noticesService, authenticate(env.JWT_SECRET, repository)),
  executiveAnalyticsRouter: createExecutiveAnalyticsRouter(
    executiveAnalyticsService,
    authenticate(env.JWT_SECRET, repository),
  ),
  notificationsRouter: createNotificationsRouter(
    notificationsService,
    authenticate(env.JWT_SECRET, repository),
    { jwtSecret: env.JWT_SECRET, emailService },
  ),
  filesRouter: createFilesRouter(filesService, authenticate(env.JWT_SECRET, repository)),
  exportsRouter: createExportsRouter(exportsService, authenticate(env.JWT_SECRET, repository)),
  metricsRouter: createMetricsRouter(metricsService, authenticate(env.JWT_SECRET, repository)),
  openApiRouter: createOpenApiRouter(),
  metricsMiddleware: metricsService.middleware(),
});

async function start(): Promise<void> {
  let activeApp = app;
  let usingPrisma = true;
  if (env.NODE_ENV !== "production") {
    try {
      await prisma.$connect();
    } catch {
      usingPrisma = false;
      process.stdout.write(
        "PostgreSQL unreachable; booting API with seeded in-memory repositories (dev mode)\n",
      );
      activeApp = await createInMemoryApp();
    }
  }

  const server = activeApp.listen(env.API_PORT, () => {
    process.stdout.write(`API listening on http://localhost:${env.API_PORT} (${env.NODE_ENV})\n`);
  });

  const shutdown = createGracefulShutdown(server, {
    disconnect: async () => {
      if (usingPrisma) {
        await prisma.$disconnect();
      }
    },
  });

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

void start();
