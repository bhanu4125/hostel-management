import { MEAL_TYPES, type MealType } from "../mess-menus/mess-menus.types.js";
import type { HeadcountForecast, HeadcountSnapshot } from "./mess-headcount.types.js";

/**
 * Pure headcount forecast: expected diners per meal =
 * active residents − students on approved leave that day − students who
 * opted out of that meal. Set semantics throughout: a student on leave who
 * also opted out is counted once (as on leave), duplicates never double
 * subtract, and the result never drops below zero.
 */
export function computeForecast(
  date: string,
  snapshot: HeadcountSnapshot,
  generatedAt: Date = new Date(),
): HeadcountForecast {
  const residents = new Set(snapshot.activeStudentIds);
  const onLeave = new Set(snapshot.leaveStudentIds.filter((id) => residents.has(id)));

  const meals = MEAL_TYPES.map((mealType: MealType) => {
    const optOuts = new Set(
      snapshot.optOutStudentIdsByMeal[mealType].filter(
        (id) => residents.has(id) && !onLeave.has(id),
      ),
    );
    const menu = snapshot.menuByMeal[mealType];
    return {
      mealType,
      expectedCount: Math.max(residents.size - onLeave.size - optOuts.size, 0),
      optOutCount: optOuts.size,
      menuItems: menu?.items ?? null,
      menuId: menu?.menuId ?? null,
    };
  });

  return {
    date,
    generatedAt: generatedAt.toISOString(),
    activeResidents: residents.size,
    onLeaveCount: onLeave.size,
    meals,
  };
}
