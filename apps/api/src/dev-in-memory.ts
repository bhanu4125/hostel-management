import type { Express } from "express";
import { buildSeedPlan, SEED_PASSWORD } from "../prisma/seed-plan.js";
import { createApp } from "./app.js";
import { CacheService } from "./cache/cache.service.js";
import { createKeyValueStore } from "./cache/redis-client.js";
import { env, parseCorsOrigins } from "./config/env.js";
import { rateLimit } from "./middleware/rate-limit.js";
import { InMemoryAllocationsRepository } from "./modules/allocations/allocations.repository.js";
import { createAllocationsRouter } from "./modules/allocations/allocations.routes.js";
import { AllocationsService } from "./modules/allocations/allocations.service.js";
import { auditLogger } from "./modules/audit/audit.middleware.js";
import { InMemoryAuditRepository } from "./modules/audit/audit.repository.js";
import { createAuditRouter } from "./modules/audit/audit.routes.js";
import { AuditService } from "./modules/audit/audit.service.js";
import { authenticate } from "./modules/auth/auth.middleware.js";
import { InMemoryAuthRepository } from "./modules/auth/auth.repository.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { hashPassword } from "./modules/auth/auth.security.js";
import { AuthService } from "./modules/auth/auth.service.js";
import type { UserRecord } from "./modules/auth/auth.types.js";
import { InMemoryBlocksRepository } from "./modules/blocks/blocks.repository.js";
import { createBlocksRouter, createFloorsRouter } from "./modules/blocks/blocks.routes.js";
import { BlocksService } from "./modules/blocks/blocks.service.js";
import { InMemoryComplaintsRepository } from "./modules/complaints/complaints.repository.js";
import { createComplaintsRouter } from "./modules/complaints/complaints.routes.js";
import { ComplaintsService } from "./modules/complaints/complaints.service.js";
import { InMemoryExecutiveAnalyticsRepository } from "./modules/executive-analytics/executive-analytics.repository.js";
import { createExecutiveAnalyticsRouter } from "./modules/executive-analytics/executive-analytics.routes.js";
import { ExecutiveAnalyticsService } from "./modules/executive-analytics/executive-analytics.service.js";
import { createExportsRouter } from "./modules/exports/exports.routes.js";
import { ExportsService } from "./modules/exports/exports.service.js";
import { InMemoryFeeInvoicesRepository } from "./modules/fee-invoices/fee-invoices.repository.js";
import { createFeeInvoicesRouter } from "./modules/fee-invoices/fee-invoices.routes.js";
import { FeeInvoicesService } from "./modules/fee-invoices/fee-invoices.service.js";
import { InMemoryFeePaymentsRepository } from "./modules/fee-invoices/fee-payments.repository.js";
import { InMemoryFilesRepository } from "./modules/files/files.repository.js";
import { createFilesRouter } from "./modules/files/files.routes.js";
import { FilesService } from "./modules/files/files.service.js";
import { InMemoryFileStorage } from "./modules/files/files.storage.js";
import { CurfewService } from "./modules/gatepasses/gatepasses.curfew-service.js";
import { InMemoryGatePassesRepository } from "./modules/gatepasses/gatepasses.repository.js";
import { createGatePassesRouter } from "./modules/gatepasses/gatepasses.routes.js";
import { GatePassesService } from "./modules/gatepasses/gatepasses.service.js";
import { InMemoryMealOptOutsRepository } from "./modules/meal-opt-outs/meal-opt-outs.repository.js";
import { createMealOptOutsRouter } from "./modules/meal-opt-outs/meal-opt-outs.routes.js";
import { MealOptOutsService } from "./modules/meal-opt-outs/meal-opt-outs.service.js";
import { InMemoryMealFeedbackRepository } from "./modules/mess-feedback/mess-feedback.repository.js";
import { createMealFeedbackRouter } from "./modules/mess-feedback/mess-feedback.routes.js";
import { MealFeedbackService } from "./modules/mess-feedback/mess-feedback.service.js";
import { InMemoryMessHeadcountRepository } from "./modules/mess-headcount/mess-headcount.repository.js";
import { createMessHeadcountRouter } from "./modules/mess-headcount/mess-headcount.routes.js";
import { MessHeadcountService } from "./modules/mess-headcount/mess-headcount.service.js";
import { InMemoryMessMenusRepository } from "./modules/mess-menus/mess-menus.repository.js";
import { createMessMenusRouter } from "./modules/mess-menus/mess-menus.routes.js";
import { MessMenusService } from "./modules/mess-menus/mess-menus.service.js";
import { createMetricsRouter } from "./modules/metrics/metrics.routes.js";
import { MetricsService } from "./modules/metrics/metrics.service.js";
import { InMemoryNightRollcallRepository } from "./modules/night-rollcall/night-rollcall.repository.js";
import { createNightRollcallRouter } from "./modules/night-rollcall/night-rollcall.routes.js";
import { NightRollcallService } from "./modules/night-rollcall/night-rollcall.service.js";
import { InMemoryNoticesRepository } from "./modules/notices/notices.repository.js";
import { createNoticesRouter } from "./modules/notices/notices.routes.js";
import { NoticesService } from "./modules/notices/notices.service.js";
import {
  EmailService,
  InMemoryEmailOutboxRepository,
} from "./modules/notifications/notifications.email.js";
import { InMemoryNotificationsRepository } from "./modules/notifications/notifications.repository.js";
import { createNotificationsRouter } from "./modules/notifications/notifications.routes.js";
import { NotificationsService } from "./modules/notifications/notifications.service.js";
import { InMemoryOccupancyRepository } from "./modules/occupancy/occupancy.repository.js";
import { createOccupancyRouter } from "./modules/occupancy/occupancy.routes.js";
import { OccupancyService } from "./modules/occupancy/occupancy.service.js";
import { createOpenApiRouter } from "./modules/openapi/openapi.routes.js";
import { InMemoryRoomSwapsRepository } from "./modules/room-swaps/room-swaps.repository.js";
import { createRoomSwapsRouter } from "./modules/room-swaps/room-swaps.routes.js";
import { RoomSwapsService } from "./modules/room-swaps/room-swaps.service.js";
import { InMemoryRoomsRepository } from "./modules/rooms/rooms.repository.js";
import { createBedsRouter, createRoomsRouter } from "./modules/rooms/rooms.routes.js";
import { RoomsService } from "./modules/rooms/rooms.service.js";
import { InMemoryUsersRepository } from "./modules/users/users.repository.js";
import { createUsersRouter } from "./modules/users/users.routes.js";
import { UsersService } from "./modules/users/users.service.js";
import { InMemoryVisitorsRepository } from "./modules/visitors/visitors.repository.js";
import { createVisitorsRouter } from "./modules/visitors/visitors.routes.js";
import { VisitorsService } from "./modules/visitors/visitors.service.js";
import { InMemoryWaitlistRepository } from "./modules/waitlist/waitlist.repository.js";
import { createWaitlistRouter } from "./modules/waitlist/waitlist.routes.js";
import { WaitlistService } from "./modules/waitlist/waitlist.service.js";

/**
 * Builds an Express app backed by in-memory repositories pre-seeded with the
 * deterministic seed plan (all 6 RBAC roles, blocks, rooms, beds, menus).
 * Used automatically in local development when PostgreSQL is unreachable.
 */
export async function createInMemoryApp(): Promise<Express> {
  const sharedUsers = new Map<string, UserRecord>();
  const authRepository = new InMemoryAuthRepository(sharedUsers);
  const usersRepository = new InMemoryUsersRepository(sharedUsers);
  const authService = new AuthService(authRepository, {
    jwtSecret: env.JWT_SECRET,
    accessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
    refreshExpiresInDays: env.JWT_REFRESH_EXPIRES_IN_DAYS,
  });

  const complaintsRepository = new InMemoryComplaintsRepository();
  const notificationsRepository = new InMemoryNotificationsRepository();
  const filesRepository = new InMemoryFilesRepository();
  const usersService = new UsersService(usersRepository, {
    complaints: complaintsRepository,
    notifications: notificationsRepository,
    files: filesRepository,
  });

  const blocksRepository = new InMemoryBlocksRepository();
  const blocksService = new BlocksService(blocksRepository);
  const roomsRepository = new InMemoryRoomsRepository();
  const roomsService = new RoomsService(roomsRepository, blocksRepository);
  const auditService = new AuditService(new InMemoryAuditRepository());
  const allocationsRepository = new InMemoryAllocationsRepository(roomsRepository);
  const gatePassesRepository = new InMemoryGatePassesRepository();
  const messMenusRepository = new InMemoryMessMenusRepository();

  const cacheStore = createKeyValueStore(undefined);
  const cacheService = new CacheService(cacheStore);
  const metricsService = new MetricsService();
  const occupancyService = new OccupancyService(
    new InMemoryOccupancyRepository(blocksRepository, roomsRepository, allocationsRepository),
    cacheService,
  );
  const feeInvoicesRepository = new InMemoryFeeInvoicesRepository();
  const mealOptOutsRepository = new InMemoryMealOptOutsRepository();
  const messHeadcountRepository = new InMemoryMessHeadcountRepository(
    allocationsRepository,
    gatePassesRepository,
    mealOptOutsRepository,
    messMenusRepository,
  );
  const executiveAnalyticsService = new ExecutiveAnalyticsService(
    new InMemoryExecutiveAnalyticsRepository(
      new InMemoryOccupancyRepository(blocksRepository, roomsRepository, allocationsRepository),
      feeInvoicesRepository,
      complaintsRepository,
      messHeadcountRepository,
    ),
    cacheService,
  );

  const waitlistService = new WaitlistService(
    new InMemoryWaitlistRepository(),
    allocationsRepository,
    roomsRepository,
    usersRepository,
    auditService,
  );
  const roomSwapsService = new RoomSwapsService(
    new InMemoryRoomSwapsRepository(),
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
      onAllocationsChanged: async () => {
        await occupancyService.invalidate();
        await executiveAnalyticsService.invalidate();
      },
    },
  );

  const noticesService = new NoticesService(
    new InMemoryNoticesRepository(),
    blocksRepository,
    allocationsRepository,
    roomsRepository,
    auditService,
  );
  const nightRollcallService = new NightRollcallService(
    new InMemoryNightRollcallRepository(),
    allocationsRepository,
    roomsRepository,
    blocksRepository,
    auditService,
  );
  const visitorsService = new VisitorsService(
    new InMemoryVisitorsRepository(),
    usersRepository,
    usersRepository,
    { allocations: allocationsRepository, rooms: roomsRepository },
    auditService,
  );
  const feeInvoicesService = new FeeInvoicesService(
    feeInvoicesRepository,
    usersRepository,
    mealOptOutsRepository,
    allocationsRepository,
    auditService,
    undefined,
    new InMemoryFeePaymentsRepository(),
  );
  const filesService = new FilesService(filesRepository, new InMemoryFileStorage(), {}, usersRepository);
  const exportsService = new ExportsService(usersRepository, complaintsRepository);
  const emailService = new EmailService(new InMemoryEmailOutboxRepository());
  const notificationsService = new NotificationsService(notificationsRepository, {
    users: usersRepository,
    email: emailService,
  });
  const complaintsService = new ComplaintsService(
    complaintsRepository,
    usersRepository,
    roomsRepository,
    blocksRepository,
    auditService,
    undefined,
    (input) => notificationsService.notify(input).catch(() => undefined),
    filesService,
  );
  const messMenusService = new MessMenusService(messMenusRepository, auditService);
  const messHeadcountService = new MessHeadcountService(messHeadcountRepository);
  const messFeedbackService = new MealFeedbackService(
    new InMemoryMealFeedbackRepository(),
    usersRepository,
    auditService,
  );
  const mealOptOutsService = new MealOptOutsService(
    mealOptOutsRepository,
    usersRepository,
    auditService,
  );
  const curfewService = new CurfewService(gatePassesRepository);
  const gatePassesService = new GatePassesService(
    gatePassesRepository,
    usersRepository,
    auditService,
    undefined,
    env.JWT_SECRET,
    { allocations: allocationsRepository, rooms: roomsRepository },
  );

  // Seed deterministic demo users and core inventory.
  const plan = buildSeedPlan();
  const passwordHash = hashPassword(SEED_PASSWORD);
  const userIdsByEmail = new Map<string, string>();
  let adminUserId = "";
  for (const user of plan.users) {
    const created = await usersRepository.createUser({
      fullName: user.fullName,
      email: user.email,
      passwordHash,
      phone: user.phone,
      gender: user.gender,
      role: user.role,
    });
    userIdsByEmail.set(user.email, created.id);
    if (user.role === "ADMIN" && !adminUserId) {
      adminUserId = created.id;
    }
  }
  const blockIds = new Map<string, string>();
  for (const block of plan.blocks) {
    const created = await blocksRepository.createBlock({
      name: block.name,
      description: block.description,
    });
    blockIds.set(block.name, created.id);
  }
  const floorIds = new Map<string, string>();
  for (const floor of plan.floors) {
    const blockId = blockIds.get(floor.blockName);
    if (!blockId) continue;
    const created = await blocksRepository.createFloor({
      blockId,
      floorNumber: floor.floorNumber,
      name: floor.name,
    });
    floorIds.set(`${floor.blockName}:${floor.floorNumber}`, created.id);
  }
  const roomIds = new Map<string, string>();
  for (const room of plan.rooms) {
    const floorId = floorIds.get(`${room.blockName}:${room.floorNumber}`);
    if (!floorId) continue;
    const created = await roomsRepository.createRoom({
      floorId,
      roomNumber: room.roomNumber,
      roomType: room.roomType,
      category: room.capacity >= 3 ? "TRIPLE" : room.capacity === 2 ? "DOUBLE" : "SINGLE",
      acType: room.roomType === "DELUXE" ? "AC" : "NON_AC",
      capacity: room.capacity,
    });
    roomIds.set(room.roomNumber, created.id);
  }
  const bedIds = new Map<string, string>();
  for (const bed of plan.beds) {
    const roomId = roomIds.get(bed.roomNumber);
    if (!roomId) continue;
    const created = await roomsRepository.createBed({
      roomId,
      bedNumber: bed.bedNumber,
      label: bed.label,
    });
    bedIds.set(`${bed.roomNumber}/${bed.bedNumber}`, created.id);
  }

  for (const allocation of plan.allocations) {
    const studentId = userIdsByEmail.get(allocation.studentEmail);
    const bedId = bedIds.get(`${allocation.roomNumber}/${allocation.bedNumber}`);
    if (!studentId || !bedId) continue;
    await allocationsRepository.assign({
      studentId,
      bedId,
      startDate: new Date(`${allocation.startDate}T00:00:00.000Z`),
      notes: "Seeded semester allocation",
    });
  }

  for (const menu of plan.menus) {
    await messMenusRepository.create({
      dayOfWeek: menu.dayOfWeek,
      specialDate: null,
      mealType: menu.mealType,
      items: menu.items,
    });
  }

  for (const inv of plan.invoices) {
    const studentId = userIdsByEmail.get(inv.studentEmail);
    if (!studentId) continue;
    const totalMinor = inv.amount * 100;
    const paidMinor = inv.paidAmount * 100;
    const created = await feeInvoicesRepository.create({
      studentId,
      issuedById: adminUserId || null,
      invoiceNumber: inv.invoiceNumber,
      semester: "2026-ODD",
      description: "Hostel & Mess Semester Fee",
      rentMinor: Math.round(totalMinor * 0.65),
      messMinor: totalMinor - Math.round(totalMinor * 0.65),
      rebateMinor: 0,
      dueDate: new Date(`${inv.dueDate}T00:00:00.000Z`),
    });
    if (paidMinor > 0) {
      await feeInvoicesRepository.update(created.id, {
        paidMinor,
        status: paidMinor >= totalMinor ? "PAID" : "PARTIALLY_PAID",
      });
    }
  }

  const authRateLimiter = rateLimit({
    store: cacheStore,
    windowSeconds: 60,
    max: 60,
    prefix: "ratelimit:auth",
  });
  const auth = authenticate(env.JWT_SECRET, authRepository);

  return createApp({
    corsOrigins: parseCorsOrigins(env.WEB_ORIGIN),
    auditMiddleware: auditLogger(auditService),
    auditRouter: createAuditRouter(auditService, auth),
    authRouter: createAuthRouter(authService, auth, { rateLimiter: authRateLimiter }),
    usersRouter: createUsersRouter(usersService, auth),
    blocksRouter: createBlocksRouter(blocksService, auth),
    floorsRouter: createFloorsRouter(blocksService, auth),
    roomsRouter: createRoomsRouter(roomsService, auth),
    bedsRouter: createBedsRouter(roomsService, auth),
    allocationsRouter: createAllocationsRouter(allocationsService, auth),
    waitlistRouter: createWaitlistRouter(waitlistService, auth),
    roomSwapsRouter: createRoomSwapsRouter(roomSwapsService, auth),
    occupancyRouter: createOccupancyRouter(occupancyService, auth),
    gatePassesRouter: createGatePassesRouter(gatePassesService, auth, curfewService),
    messMenusRouter: createMessMenusRouter(messMenusService, auth),
    mealOptOutsRouter: createMealOptOutsRouter(mealOptOutsService, auth),
    messHeadcountRouter: createMessHeadcountRouter(messHeadcountService, auth),
    messFeedbackRouter: createMealFeedbackRouter(messFeedbackService, auth),
    complaintsRouter: createComplaintsRouter(complaintsService, auth),
    feeInvoicesRouter: createFeeInvoicesRouter(feeInvoicesService, auth),
    visitorsRouter: createVisitorsRouter(visitorsService, auth),
    nightRollcallRouter: createNightRollcallRouter(nightRollcallService, auth),
    noticesRouter: createNoticesRouter(noticesService, auth),
    executiveAnalyticsRouter: createExecutiveAnalyticsRouter(executiveAnalyticsService, auth),
    notificationsRouter: createNotificationsRouter(notificationsService, auth, {
      jwtSecret: env.JWT_SECRET,
      emailService,
    }),
    filesRouter: createFilesRouter(filesService, auth),
    exportsRouter: createExportsRouter(exportsService, auth),
    metricsRouter: createMetricsRouter(metricsService, auth),
    openApiRouter: createOpenApiRouter(),
    metricsMiddleware: metricsService.middleware(),
  });
}
