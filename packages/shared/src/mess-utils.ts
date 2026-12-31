export type MealType = "breakfast" | "lunch" | "snacks" | "dinner";

const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snacks: "Evening Snacks",
  dinner: "Dinner",
};

/**
 * Return human-readable label for a mess meal type.
 */
export function getMealLabel(meal: MealType): string {
  return MEAL_LABELS[meal];
}
