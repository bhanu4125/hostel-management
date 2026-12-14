import { ROLE_LABELS, type Role } from "@hms/shared";
import { Badge, type BadgeTone } from "@/components/ui/Badge";

const ROLE_TONES: Record<Role, BadgeTone> = {
  ADMIN: "accent",
  WARDEN: "success",
  CARETAKER: "neutral",
  MESS_MANAGER: "warning",
  ACCOUNTANT: "neutral",
  STUDENT: "neutral",
};

export function RoleBadge({ role }: { role: Role }) {
  return <Badge tone={ROLE_TONES[role]}>{ROLE_LABELS[role]}</Badge>;
}
