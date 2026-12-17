import { paginate } from "@hms/shared";
import { conflict, notFound, validationError } from "../../common/errors.js";
import type { BlocksRepository } from "../blocks/blocks.repository.js";
import { emptyBedCounts, resolveCapacity, toRoomView } from "./rooms.capacity.js";
import type { RoomsRepository } from "./rooms.repository.js";
import type { BedCounts, BedRecord, RoomRecord, RoomView } from "./rooms.types.js";
import type {
  CreateBedInput,
  CreateRoomInput,
  ListBedsQuery,
  ListRoomsQuery,
  SetBedStatusInput,
  SetMaintenanceInput,
  UpdateBedInput,
  UpdateRoomInput,
} from "./rooms.validator.js";

/**
 * Rooms & beds inventory. Invariants enforced here:
 *  - capacity is derived from category (SINGLE=1, DOUBLE=2, TRIPLE=3) and an
 *    explicit mismatched capacity is rejected;
 *  - room numbers are unique per floor, bed numbers per room, asset tags global;
 *  - a room never holds more beds than its capacity, and its category cannot
 *    shrink below the beds already created;
 *  - an OCCUPIED bed cannot be put under maintenance, deactivated, or have its
 *    room deactivated — occupancy changes go through allocations (PR #20).
 */
export class RoomsService {
  constructor(
    private readonly rooms: RoomsRepository,
    private readonly blocks: BlocksRepository,
  ) {}

  async createRoom(input: CreateRoomInput): Promise<RoomView> {
    const floor = await this.blocks.findFloorById(input.floorId);
    if (!floor) throw notFound("Floor");
    if (!floor.isActive) throw conflict("Cannot add rooms to an inactive floor");
    const clash = await this.rooms.findRoomByNumber(input.floorId, input.roomNumber);
    if (clash) throw conflict("This floor already has a room with that number");
    const capacity = resolveCapacity(input.category, input.capacity);
    const room = await this.rooms.createRoom({
      floorId: input.floorId,
      roomNumber: input.roomNumber,
      category: input.category,
      acType: input.acType,
      capacity,
      ...(input.roomType !== undefined ? { roomType: input.roomType } : {}),
    });
    return this.toView(room);
  }

  async listRooms(query: ListRoomsQuery) {
    const { rooms, total } = await this.rooms.listRooms({
      page: query.page,
      limit: query.limit,
      ...(query.floorId ? { floorId: query.floorId } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.acType ? { acType: query.acType } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.search ? { search: query.search } : {}),
    });
    // One grouped bed-count query for the whole page (was N+1 per room).
    const bedCounts = await this.rooms.countBedsByRoomIds(rooms.map((r) => r.id));
    const views = rooms.map((room) => toRoomView(room, bedCounts.get(room.id) ?? emptyBedCounts()));
    return paginate(views, { page: query.page, limit: query.limit, total });
  }

  async getRoom(id: string): Promise<RoomView> {
    return this.toView(await this.requireRoom(id));
  }

  async updateRoom(id: string, input: UpdateRoomInput): Promise<RoomView> {
    const room = await this.requireRoom(id);
    if (input.roomNumber !== undefined && input.roomNumber !== room.roomNumber) {
      const clash = await this.rooms.findRoomByNumber(room.floorId, input.roomNumber);
      if (clash && clash.id !== id)
        throw conflict("This floor already has a room with that number");
    }
    const category = input.category ?? room.category;
    const capacity =
      input.category !== undefined || input.capacity !== undefined
        ? resolveCapacity(category, input.capacity)
        : room.capacity;
    if (capacity !== room.capacity) {
      const counts = await this.rooms.countBeds(id);
      if (counts.total > capacity) {
        throw conflict("Category cannot shrink below the beds already created in this room");
      }
    }
    const updated = await this.rooms.updateRoom(id, {
      ...(input.roomNumber !== undefined ? { roomNumber: input.roomNumber } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.acType !== undefined ? { acType: input.acType } : {}),
      ...(input.capacity !== undefined || input.category !== undefined ? { capacity } : {}),
      ...(input.roomType !== undefined ? { roomType: input.roomType } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    });
    if (!updated) throw notFound("Room");
    return this.toView(updated);
  }

  /** Soft delete; refused while any bed is occupied. */
  async deactivateRoom(id: string): Promise<RoomView> {
    const room = await this.requireRoom(id);
    if (!room.isActive) throw conflict("Room is already inactive");
    const counts = await this.rooms.countBeds(id);
    if (counts.occupied > 0) throw conflict("Cannot deactivate a room with occupied beds");
    const updated = await this.rooms.updateRoom(id, { isActive: false });
    if (!updated) throw notFound("Room");
    return this.toView(updated);
  }

  async createBed(roomId: string, input: CreateBedInput): Promise<BedRecord> {
    const room = await this.requireRoom(roomId);
    if (!room.isActive) throw conflict("Cannot add beds to an inactive room");
    const counts = await this.rooms.countBeds(roomId);
    if (counts.total >= room.capacity) {
      throw conflict(`Room ${room.roomNumber} is already at capacity (${room.capacity})`);
    }
    const numberClash = await this.rooms.findBedByNumber(roomId, input.bedNumber);
    if (numberClash) throw conflict("This room already has a bed with that number");
    if (input.assetTag) {
      const tagClash = await this.rooms.findBedByAssetTag(input.assetTag);
      if (tagClash) throw conflict("A bed with this asset tag already exists");
    }
    return this.rooms.createBed({
      roomId,
      bedNumber: input.bedNumber,
      ...(input.label !== undefined ? { label: input.label } : {}),
      ...(input.assetTag !== undefined ? { assetTag: input.assetTag } : {}),
    });
  }

  async listBeds(roomId: string, query: ListBedsQuery) {
    await this.requireRoom(roomId);
    const { beds, total } = await this.rooms.listBeds({
      page: query.page,
      limit: query.limit,
      roomId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    });
    return paginate(beds, { page: query.page, limit: query.limit, total });
  }

  async getBed(id: string): Promise<BedRecord> {
    return this.requireBed(id);
  }

  async updateBed(id: string, input: UpdateBedInput): Promise<BedRecord> {
    const bed = await this.requireBed(id);
    if (input.bedNumber !== undefined && input.bedNumber !== bed.bedNumber) {
      const clash = await this.rooms.findBedByNumber(bed.roomId, input.bedNumber);
      if (clash && clash.id !== id) throw conflict("This room already has a bed with that number");
    }
    if (input.assetTag) {
      const clash = await this.rooms.findBedByAssetTag(input.assetTag);
      if (clash && clash.id !== id) throw conflict("A bed with this asset tag already exists");
    }
    if (input.isActive === false && bed.status === "OCCUPIED") {
      throw conflict("Cannot deactivate an occupied bed");
    }
    const updated = await this.rooms.updateBed(id, {
      ...(input.bedNumber !== undefined ? { bedNumber: input.bedNumber } : {}),
      ...(input.label !== undefined ? { label: input.label } : {}),
      ...(input.assetTag !== undefined ? { assetTag: input.assetTag } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    });
    if (!updated) throw notFound("Bed");
    return updated;
  }

  /** Soft delete; refused while occupied. */
  async deactivateBed(id: string): Promise<BedRecord> {
    const bed = await this.requireBed(id);
    if (!bed.isActive) throw conflict("Bed is already inactive");
    if (bed.status === "OCCUPIED") throw conflict("Cannot deactivate an occupied bed");
    const updated = await this.rooms.updateBed(id, { isActive: false });
    if (!updated) throw notFound("Bed");
    return updated;
  }

  /**
   * Maintenance lock: a vacant/reserved bed goes under maintenance (excluded
   * from allocation); unlocking returns it to VACANT. Occupied beds cannot be
   * locked, and locking requires a reason for the audit trail.
   */
  async setMaintenance(id: string, input: SetMaintenanceInput): Promise<BedRecord> {
    const bed = await this.requireBed(id);
    if (input.locked) {
      if (bed.status === "OCCUPIED") throw conflict("An occupied bed cannot go under maintenance");
      if (bed.status === "MAINTENANCE") throw conflict("Bed is already under maintenance");
      if (!input.reason) throw validationError("A maintenance reason is required");
      const updated = await this.rooms.updateBedStatus(id, "MAINTENANCE", input.reason);
      if (!updated) throw notFound("Bed");
      return updated;
    }
    if (bed.status !== "MAINTENANCE") throw conflict("Bed is not under maintenance");
    const updated = await this.rooms.updateBedStatus(id, "VACANT", null);
    if (!updated) throw notFound("Bed");
    return updated;
  }

  /** Manual VACANT↔RESERVED transitions only; OCCUPIED/MAINTENANCE are owned by other services. */
  async setBedStatus(id: string, input: SetBedStatusInput): Promise<BedRecord> {
    const bed = await this.requireBed(id);
    if (bed.status === input.status) throw conflict(`Bed is already ${input.status.toLowerCase()}`);
    if (bed.status === "OCCUPIED" || bed.status === "MAINTENANCE") {
      throw conflict(
        `A ${bed.status.toLowerCase()} bed cannot be marked ${input.status.toLowerCase()}`,
      );
    }
    const updated = await this.rooms.updateBedStatus(id, input.status, null);
    if (!updated) throw notFound("Bed");
    return updated;
  }

  private async requireRoom(id: string): Promise<RoomRecord> {
    const room = await this.rooms.findRoomById(id);
    if (!room) throw notFound("Room");
    return room;
  }

  private async requireBed(id: string): Promise<BedRecord> {
    const bed = await this.rooms.findBedById(id);
    if (!bed) throw notFound("Bed");
    return bed;
  }

  private async toView(room: RoomRecord, knownCounts?: BedCounts): Promise<RoomView> {
    return toRoomView(room, knownCounts ?? (await this.rooms.countBeds(room.id)));
  }
}
