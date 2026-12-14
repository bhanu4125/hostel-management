"use client";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";

interface RoomRow {
  room: string;
  block: string;
  capacity: number;
  occupied: number;
  status: "Open" | "Full" | "Maintenance";
}

const ROOMS: RoomRow[] = [
  { room: "A-101", block: "A", capacity: 3, occupied: 3, status: "Full" },
  { room: "A-102", block: "A", capacity: 3, occupied: 1, status: "Open" },
  { room: "B-204", block: "B", capacity: 2, occupied: 2, status: "Full" },
  { room: "B-210", block: "B", capacity: 2, occupied: 0, status: "Maintenance" },
];

const ROOM_COLUMNS: DataTableColumn<RoomRow>[] = [
  { key: "room", header: "Room", sortable: true },
  { key: "block", header: "Block" },
  { key: "capacity", header: "Capacity", numeric: true, sortable: true },
  { key: "occupied", header: "Occupied", numeric: true },
  {
    key: "status",
    header: "Status",
    render: (row) => (
      <Badge
        tone={row.status === "Open" ? "success" : row.status === "Full" ? "accent" : "warning"}
      >
        {row.status}
      </Badge>
    ),
  },
];

/**
 * Phase-1 placeholder home: a masthead, the editorial headline, and live
 * samples of the primitives so the design tokens are reviewable in situ.
 * Feature dashboards replace this page in later phases.
 */
export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <header className="flex items-center justify-between border-b-2 border-ink pb-4">
        <p className="font-serif text-lg font-bold tracking-tight">The Hostel Office</p>
        <p className="text-xs font-semibold uppercase tracking-widest text-ink-muted">
          Phase 1 · Design system
        </p>
      </header>

      <section className="py-10">
        <h1 className="max-w-2xl font-serif text-5xl font-semibold leading-tight tracking-tight">
          Hostel life, well run.
        </h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-muted">
          Rooms, beds, meals, leave, fees and complaints — kept in one calm, readable ledger for
          students, wardens and staff.
        </p>
        <div className="mt-6 flex gap-3">
          <Button>Sign in</Button>
          <Button variant="secondary">View rooms</Button>
        </div>
      </section>

      <section className="pb-10">
        <DataTable
          caption="Sample room occupancy by block"
          columns={ROOM_COLUMNS}
          rows={ROOMS}
          rowKey={(row) => row.room}
          emptyMessage="No rooms yet — add a block to get started."
        />
      </section>

      <section className="grid gap-4 pb-10 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Mess this week</CardTitle>
            <CardDescription>Menus and opt-outs feed the monthly rebate.</CardDescription>
          </CardHeader>
          <CardContent>
            <Badge tone="success">Menu published</Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Fees due</CardTitle>
            <CardDescription>Invoices, part-payments and overdue notices.</CardDescription>
          </CardHeader>
          <CardContent>
            <Badge tone="warning">3 invoices overdue</Badge>
          </CardContent>
        </Card>
      </section>

      <footer className="border-t border-hairline pt-4 text-xs text-ink-muted">
        Hostel Management System · Editorial warm theme · #FAF8F5 surface, terracotta accent
      </footer>
    </main>
  );
}
