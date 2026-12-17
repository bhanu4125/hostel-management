import { paginate } from "@hms/shared";
import { conflict, notFound } from "../../common/errors.js";
import { toBlockView, toFloorView } from "./blocks.capacity.js";
import type { BlocksRepository } from "./blocks.repository.js";
import type { BlockRecord, BlockView, FloorRecord, FloorView } from "./blocks.types.js";
import type {
  CreateBlockInput,
  CreateFloorInput,
  ListBlocksQuery,
  ListFloorsQuery,
  UpdateBlockInput,
  UpdateFloorInput,
} from "./blocks.validator.js";

/**
 * Blocks & floors administration with capacity aggregation.
 * Invariants: block names are unique case-insensitively; a floor number is
 * unique within its block; deletes are soft deactivations (rooms already
 * recorded against a floor must keep their history), and deactivating an
 * already-inactive record is a 409 rather than a silent no-op.
 */
export class BlocksService {
  constructor(private readonly repository: BlocksRepository) {}

  async createBlock(input: CreateBlockInput): Promise<BlockView> {
    const existing = await this.repository.findBlockByName(input.name);
    if (existing) throw conflict("A block with this name already exists");
    const block = await this.repository.createBlock({
      name: input.name,
      ...(input.description !== undefined ? { description: input.description } : {}),
    });
    return this.toView(block);
  }

  async listBlocks(query: ListBlocksQuery) {
    const { blocks, total } = await this.repository.listBlocks({
      page: query.page,
      limit: query.limit,
      ...(query.search ? { search: query.search } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    });
    // Batch capacities: constant queries for the page (was per-block N+1).
    const capacities = await this.repository.getBlockCapacities(blocks.map((b) => b.id));
    const views = blocks.map((block) =>
      toBlockView(
        block,
        capacities.get(block.id) ?? {
          floorCount: 0,
          roomCount: 0,
          bedCount: 0,
          occupiedBedCount: 0,
        },
      ),
    );
    return paginate(views, { page: query.page, limit: query.limit, total });
  }

  async getBlock(id: string): Promise<BlockView> {
    return this.toView(await this.requireBlock(id));
  }

  async updateBlock(id: string, input: UpdateBlockInput): Promise<BlockView> {
    const block = await this.requireBlock(id);
    if (input.name !== undefined && input.name.toLowerCase() !== block.name.toLowerCase()) {
      const clash = await this.repository.findBlockByName(input.name);
      if (clash && clash.id !== id) throw conflict("A block with this name already exists");
    }
    const updated = await this.repository.updateBlock(id, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    });
    if (!updated) throw notFound("Block");
    return this.toView(updated);
  }

  /** Soft delete: deactivates the block. Already inactive → 409. */
  async deactivateBlock(id: string): Promise<BlockView> {
    const block = await this.requireBlock(id);
    if (!block.isActive) throw conflict("Block is already inactive");
    const updated = await this.repository.updateBlock(id, { isActive: false });
    if (!updated) throw notFound("Block");
    return this.toView(updated);
  }

  async createFloor(blockId: string, input: CreateFloorInput): Promise<FloorView> {
    const block = await this.requireBlock(blockId);
    if (!block.isActive) throw conflict("Cannot add floors to an inactive block");
    const clash = await this.repository.findFloorByNumber(blockId, input.floorNumber);
    if (clash) throw conflict("This block already has a floor with that number");
    const floor = await this.repository.createFloor({
      blockId,
      floorNumber: input.floorNumber,
      ...(input.name !== undefined ? { name: input.name } : {}),
    });
    return this.toFloorView(floor);
  }

  async listFloors(blockId: string, query: ListFloorsQuery) {
    await this.requireBlock(blockId);
    const { floors, total } = await this.repository.listFloors({
      page: query.page,
      limit: query.limit,
      blockId,
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    });
    const capacities = await this.repository.getFloorCapacities(floors.map((f) => f.id));
    const views = floors.map((floor) =>
      toFloorView(
        floor,
        capacities.get(floor.id) ?? { roomCount: 0, bedCount: 0, occupiedBedCount: 0 },
      ),
    );
    return paginate(views, { page: query.page, limit: query.limit, total });
  }

  async getFloor(id: string): Promise<FloorView> {
    return this.toFloorView(await this.requireFloor(id));
  }

  async updateFloor(id: string, input: UpdateFloorInput): Promise<FloorView> {
    const floor = await this.requireFloor(id);
    if (input.floorNumber !== undefined && input.floorNumber !== floor.floorNumber) {
      const clash = await this.repository.findFloorByNumber(floor.blockId, input.floorNumber);
      if (clash && clash.id !== id)
        throw conflict("This block already has a floor with that number");
    }
    const updated = await this.repository.updateFloor(id, {
      ...(input.floorNumber !== undefined ? { floorNumber: input.floorNumber } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    });
    if (!updated) throw notFound("Floor");
    return this.toFloorView(updated);
  }

  /** Soft delete: deactivates the floor. Already inactive → 409. */
  async deactivateFloor(id: string): Promise<FloorView> {
    const floor = await this.requireFloor(id);
    if (!floor.isActive) throw conflict("Floor is already inactive");
    const updated = await this.repository.updateFloor(id, { isActive: false });
    if (!updated) throw notFound("Floor");
    return this.toFloorView(updated);
  }

  private async requireBlock(id: string): Promise<BlockRecord> {
    const block = await this.repository.findBlockById(id);
    if (!block) throw notFound("Block");
    return block;
  }

  private async requireFloor(id: string): Promise<FloorRecord> {
    const floor = await this.repository.findFloorById(id);
    if (!floor) throw notFound("Floor");
    return floor;
  }

  private async toView(block: BlockRecord): Promise<BlockView> {
    const counts = (await this.repository.getBlockCapacity(block.id)) ?? {
      floorCount: 0,
      roomCount: 0,
      bedCount: 0,
      occupiedBedCount: 0,
    };
    return toBlockView(block, counts);
  }

  private async toFloorView(floor: FloorRecord): Promise<FloorView> {
    const counts = (await this.repository.getFloorCapacity(floor.id)) ?? {
      roomCount: 0,
      bedCount: 0,
      occupiedBedCount: 0,
    };
    return toFloorView(floor, counts);
  }
}
