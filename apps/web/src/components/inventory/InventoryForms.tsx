"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { AcType, BlockView, FloorView, RoomCategory, RoomView } from "./inventory-types";
import { CAPACITY_BY_CATEGORY, CATEGORY_LABELS } from "./inventory-types";

export interface BlockFormValues {
  name: string;
  description: string;
}

export interface FloorFormValues {
  floorNumber: number;
  name: string;
}

export interface RoomFormValues {
  floorId: string;
  roomNumber: string;
  category: RoomCategory;
  acType: AcType;
}

export interface BedFormValues {
  bedNumber: string;
  assetTag: string;
}

const selectClass =
  "h-10 rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

export function BlockForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: BlockView | undefined;
  submitLabel: string;
  onSubmit: (values: BlockFormValues) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [error, setError] = useState<string | undefined>(undefined);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (!name.trim()) {
      setError("Block name is required");
      return;
    }
    onSubmit({ name: name.trim(), description: description.trim() });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Input
        label="Block name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={error}
        placeholder="e.g. Rosewood A"
        required
      />
      <Input
        label="Description (optional)"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="North wing, postgraduate block…"
      />
      <Button type="submit">{submitLabel}</Button>
    </form>
  );
}

export function FloorForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: FloorView | undefined;
  submitLabel: string;
  onSubmit: (values: FloorFormValues) => void;
}) {
  const [floorNumber, setFloorNumber] = useState(String(initial?.floorNumber ?? 0));
  const [name, setName] = useState(initial?.name ?? "");
  const [error, setError] = useState<string | undefined>(undefined);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    const parsed = Number(floorNumber);
    if (!Number.isInteger(parsed) || parsed < -2 || parsed > 100) {
      setError("Enter a whole floor number between -2 and 100");
      return;
    }
    onSubmit({ floorNumber: parsed, name: name.trim() });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Input
        label="Floor number"
        type="number"
        value={floorNumber}
        onChange={(e) => setFloorNumber(e.target.value)}
        error={error}
        hint="0 is the ground floor; negatives are basements."
        required
      />
      <Input
        label="Floor name (optional)"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="e.g. First floor"
      />
      <Button type="submit">{submitLabel}</Button>
    </form>
  );
}

export function RoomForm({
  floors,
  initial,
  submitLabel,
  onSubmit,
}: {
  floors: { id: string; label: string }[];
  initial?: RoomView | undefined;
  submitLabel: string;
  onSubmit: (values: RoomFormValues) => void;
}) {
  const [floorId, setFloorId] = useState(initial?.floorId ?? floors[0]?.id ?? "");
  const [roomNumber, setRoomNumber] = useState(initial?.roomNumber ?? "");
  const [category, setCategory] = useState<RoomCategory>(initial?.category ?? "SINGLE");
  const [acType, setAcType] = useState<AcType>(initial?.acType ?? "NON_AC");
  const [error, setError] = useState<string | undefined>(undefined);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (!floorId) {
      setError("Create a floor first, then add rooms to it");
      return;
    }
    if (!roomNumber.trim()) {
      setError("Room number is required");
      return;
    }
    onSubmit({ floorId, roomNumber: roomNumber.trim(), category, acType });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="room-floor" className="text-sm font-medium text-ink">
          Floor
        </label>
        <select
          id="room-floor"
          className={selectClass}
          value={floorId}
          onChange={(e) => setFloorId(e.target.value)}
          disabled={initial !== undefined}
        >
          {floors.length === 0 ? <option value="">No floors available</option> : null}
          {floors.map((floor) => (
            <option key={floor.id} value={floor.id}>
              {floor.label}
            </option>
          ))}
        </select>
      </div>
      <Input
        label="Room number"
        value={roomNumber}
        onChange={(e) => setRoomNumber(e.target.value)}
        placeholder="e.g. 101"
        required
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="room-category" className="text-sm font-medium text-ink">
          Category
        </label>
        <select
          id="room-category"
          className={selectClass}
          value={category}
          onChange={(e) => setCategory(e.target.value as RoomCategory)}
        >
          {(Object.keys(CATEGORY_LABELS) as RoomCategory[]).map((key) => (
            <option key={key} value={key}>
              {CATEGORY_LABELS[key]} ({CAPACITY_BY_CATEGORY[key]} bed(s))
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="room-ac" className="text-sm font-medium text-ink">
          Air conditioning
        </label>
        <select
          id="room-ac"
          className={selectClass}
          value={acType}
          onChange={(e) => setAcType(e.target.value as AcType)}
        >
          <option value="NON_AC">Non-AC</option>
          <option value="AC">AC</option>
        </select>
      </div>
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit">{submitLabel}</Button>
    </form>
  );
}

export function BedForm({ onSubmit }: { onSubmit: (values: BedFormValues) => void }) {
  const [bedNumber, setBedNumber] = useState("");
  const [assetTag, setAssetTag] = useState("");

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (!bedNumber.trim()) return;
    onSubmit({ bedNumber: bedNumber.trim(), assetTag: assetTag.trim() });
    setBedNumber("");
    setAssetTag("");
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
      <Input
        label="Bed number"
        value={bedNumber}
        onChange={(e) => setBedNumber(e.target.value)}
        placeholder="B1"
        required
      />
      <Input
        label="Asset tag (optional)"
        value={assetTag}
        onChange={(e) => setAssetTag(e.target.value)}
        placeholder="BED-001"
      />
      <Button type="submit" variant="secondary">
        Add bed
      </Button>
    </form>
  );
}
