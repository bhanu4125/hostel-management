"use client";

import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { Input } from "@/components/ui/Input";
import { ID_PROOF_LABELS } from "./visitor-types";
import type { HostSummary, IdProofType, VisitorStatus, VisitorView } from "./visitor-types";

export interface CreateVisitorValues {
  hostId: string;
  visitorName: string;
  phone: string;
  purpose: string;
  expectedAt: string;
  idProofType: IdProofType | null;
  idProofNumber: string;
}

export interface VisitorLogPanelProps {
  visitors: VisitorView[];
  hosts: HostSummary[];
  canManageGate: boolean;
  isStudent: boolean;
  isLoading?: boolean;
  onHostQuery: (query: string) => void;
  onCreate: (values: CreateVisitorValues) => void;
  onCheckIn: (
    visitor: VisitorView,
    proof: { idProofType: IdProofType; idProofNumber: string },
  ) => void;
  onCheckOut: (visitor: VisitorView) => void;
  onCancel: (visitor: VisitorView) => void;
}

const selectClass =
  "h-10 w-full rounded-sm border border-hairline bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent";

function statusBadge(status: VisitorStatus) {
  if (status === "CHECKED_IN") return <Badge tone="success">On campus</Badge>;
  if (status === "EXPECTED") return <Badge tone="warning">Expected</Badge>;
  if (status === "CHECKED_OUT") return <Badge tone="neutral">Left</Badge>;
  return <Badge tone="danger">Cancelled</Badge>;
}

/**
 * Security visitor log: host search + pre-registration form, live visit
 * table, and a check-in drawer that captures ID proof (stored masked
 * server-side).
 */
export function VisitorLogPanel({
  visitors,
  hosts,
  canManageGate,
  isStudent,
  isLoading = false,
  onHostQuery,
  onCreate,
  onCheckIn,
  onCheckOut,
  onCancel,
}: VisitorLogPanelProps) {
  const [hostId, setHostId] = useState("");
  const [hostQuery, setHostQuery] = useState("");
  const [visitorName, setVisitorName] = useState("");
  const [phone, setPhone] = useState("");
  const [purpose, setPurpose] = useState("");
  const [expectedAt, setExpectedAt] = useState("");
  const [proofType, setProofType] = useState<IdProofType>("AADHAAR");
  const [proofNumber, setProofNumber] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  const [checkingIn, setCheckingIn] = useState<VisitorView | null>(null);
  const [drawerProofType, setDrawerProofType] = useState<IdProofType>("AADHAAR");
  const [drawerProofNumber, setDrawerProofNumber] = useState("");
  const [drawerError, setDrawerError] = useState<string | undefined>(undefined);

  function handleCreate(event: FormEvent): void {
    event.preventDefault();
    if (visitorName.trim().length < 2) {
      setError("Enter the visitor's name");
      return;
    }
    if (!isStudent && !hostId) {
      setError("Pick the host student from the search results");
      return;
    }
    onCreate({
      hostId: isStudent ? "" : hostId,
      visitorName: visitorName.trim(),
      phone: phone.trim(),
      purpose: purpose.trim(),
      expectedAt,
      idProofType: proofNumber.trim() ? proofType : null,
      idProofNumber: proofNumber.trim(),
    });
    setVisitorName("");
    setPhone("");
    setPurpose("");
    setProofNumber("");
    setError(undefined);
  }

  function handleCheckInSubmit(event: FormEvent): void {
    event.preventDefault();
    if (!checkingIn) return;
    if (drawerProofNumber.trim().length < 4 && !checkingIn.idProofNumberMasked) {
      setDrawerError("Enter the ID proof number seen at the gate");
      return;
    }
    onCheckIn(checkingIn, {
      idProofType: drawerProofType,
      idProofNumber: drawerProofNumber.trim(),
    });
    setCheckingIn(null);
    setDrawerProofNumber("");
    setDrawerError(undefined);
  }

  const columns: DataTableColumn<VisitorView>[] = [
    {
      key: "visitorName",
      header: "Visitor",
      render: (v) => (
        <span>
          <span className="block font-medium">{v.visitorName}</span>
          <span className="block text-xs text-ink-muted">
            {v.idProofType
              ? `${ID_PROOF_LABELS[v.idProofType]} ${v.idProofNumberMasked ?? ""}`
              : "No ID proof yet"}
          </span>
        </span>
      ),
    },
    { key: "hostLabel", header: "Host student", render: (v) => v.hostLabel ?? v.hostId },
    { key: "purpose", header: "Purpose", render: (v) => v.purpose ?? "—" },
    { key: "status", header: "Status", render: (v) => statusBadge(v.status) },
    {
      key: "durationMinutes",
      header: "On campus",
      numeric: true,
      render: (v) => (v.durationMinutes !== null ? `${v.durationMinutes} min` : "—"),
    },
    {
      key: "actions",
      header: "Actions",
      render: (v) => (
        <span className="flex flex-wrap gap-2">
          {canManageGate && v.status === "EXPECTED" ? (
            <Button variant="secondary" size="sm" onClick={() => setCheckingIn(v)}>
              Check in…
            </Button>
          ) : null}
          {canManageGate && v.status === "CHECKED_IN" ? (
            <Button variant="secondary" size="sm" onClick={() => onCheckOut(v)}>
              Check out
            </Button>
          ) : null}
          {v.status === "EXPECTED" ? (
            <Button variant="ghost" size="sm" onClick={() => onCancel(v)}>
              Cancel visit
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <section>
      <div className="mb-4">
        <h2 className="font-serif text-2xl font-semibold">Visitor log</h2>
        <p className="text-sm text-ink-muted">
          Pre-register visits, verify ID proof at the gate, and track who is on campus.
        </p>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Register a visit</CardTitle>
          <CardDescription>
            {isStudent
              ? "Your visitors are linked to your account automatically."
              : "Search the host student by name or email, then register their visitor."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="flex flex-col gap-4">
            {!isStudent ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Search host student"
                  value={hostQuery}
                  onChange={(e) => {
                    setHostQuery(e.target.value);
                    onHostQuery(e.target.value);
                  }}
                  placeholder="Name or email…"
                />
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="visitor-host" className="text-sm font-medium text-ink">
                    Host student
                  </label>
                  <select
                    id="visitor-host"
                    className={selectClass}
                    value={hostId}
                    onChange={(e) => setHostId(e.target.value)}
                  >
                    <option value="">Select a student…</option>
                    {hosts.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.fullName} ({h.email}){h.roomLabel ? ` · ${h.roomLabel}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Visitor name"
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                required
              />
              <Input
                label="Phone (optional)"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91…"
              />
              <Input
                label="Purpose (optional)"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
              />
              <Input
                label="Expected at (optional)"
                type="datetime-local"
                value={expectedAt}
                onChange={(e) => setExpectedAt(e.target.value)}
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="visitor-proof-type" className="text-sm font-medium text-ink">
                  ID proof type (optional now)
                </label>
                <select
                  id="visitor-proof-type"
                  className={selectClass}
                  value={proofType}
                  onChange={(e) => setProofType(e.target.value as IdProofType)}
                >
                  {(Object.keys(ID_PROOF_LABELS) as IdProofType[]).map((key) => (
                    <option key={key} value={key}>
                      {ID_PROOF_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                label="ID proof number (optional now)"
                value={proofNumber}
                onChange={(e) => setProofNumber(e.target.value)}
                placeholder="Verified again at check-in"
              />
            </div>
            {error ? (
              <p role="alert" className="text-sm font-medium text-danger">
                {error}
              </p>
            ) : null}
            <Button type="submit">Register visit</Button>
          </form>
        </CardContent>
      </Card>

      {isLoading ? (
        <p role="status" className="py-10 text-center text-sm text-ink-muted">
          Loading visitor log…
        </p>
      ) : (
        <DataTable
          caption="Visitor log"
          columns={columns}
          rows={visitors}
          rowKey={(v) => v.id}
          emptyMessage="No visits logged yet."
        />
      )}

      <Drawer
        open={checkingIn !== null}
        onClose={() => setCheckingIn(null)}
        title="Check in visitor"
        description={
          checkingIn
            ? `${checkingIn.visitorName} · hosted by ${checkingIn.hostLabel ?? "—"}`
            : undefined
        }
      >
        {checkingIn ? (
          <form onSubmit={handleCheckInSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="checkin-proof-type" className="text-sm font-medium text-ink">
                ID proof type
              </label>
              <select
                id="checkin-proof-type"
                className={selectClass}
                value={drawerProofType}
                onChange={(e) => setDrawerProofType(e.target.value as IdProofType)}
              >
                {(Object.keys(ID_PROOF_LABELS) as IdProofType[]).map((key) => (
                  <option key={key} value={key}>
                    {ID_PROOF_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="ID proof number"
              value={drawerProofNumber}
              onChange={(e) => setDrawerProofNumber(e.target.value)}
              placeholder={
                checkingIn.idProofNumberMasked
                  ? `On file: ${checkingIn.idProofNumberMasked}`
                  : "As seen at the gate"
              }
            />
            {drawerError ? (
              <p role="alert" className="text-sm font-medium text-danger">
                {drawerError}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setCheckingIn(null)}>
                Cancel
              </Button>
              <Button type="submit">Confirm check-in</Button>
            </div>
          </form>
        ) : null}
      </Drawer>
    </section>
  );
}
