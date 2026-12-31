export type TicketPriority = "low" | "medium" | "high" | "urgent";

const SLA_HOURS: Record<TicketPriority, number> = {
  low: 72,
  medium: 48,
  high: 24,
  urgent: 4,
};

/**
 * Return target SLA resolution hours for a complaint priority.
 */
export function getSlaHours(priority: TicketPriority): number {
  return SLA_HOURS[priority];
}
