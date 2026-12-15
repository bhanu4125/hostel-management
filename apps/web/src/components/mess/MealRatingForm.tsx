"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { MEAL_LABELS, MEAL_TYPES } from "./mess-types";
import type { MealType } from "./mess-types";

export interface MealRatingFormProps {
  defaultDate: string;
  onSubmit: (values: { date: string; mealType: MealType; rating: number; comment: string }) => void;
}

/** Star-rating form for a meal already served (1–5 stars + optional comment). */
export function MealRatingForm({ defaultDate, onSubmit }: MealRatingFormProps) {
  const [date, setDate] = useState(defaultDate);
  const [mealType, setMealType] = useState<MealType>("LUNCH");
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (rating < 1) {
      setError("Pick a star rating first");
      return;
    }
    if (!date) {
      setError("Choose the meal date");
      return;
    }
    onSubmit({ date, mealType, rating, comment: comment.trim() });
    setError(undefined);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Rate a meal</CardTitle>
        <CardDescription>Your ratings shape next week&apos;s menu.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Meal date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="rating-meal" className="text-sm font-medium text-ink">
                Meal
              </label>
              <select
                id="rating-meal"
                className="h-10 rounded-sm border border-hairline bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-accent"
                value={mealType}
                onChange={(e) => setMealType(e.target.value as MealType)}
              >
                {MEAL_TYPES.map((meal) => (
                  <option key={meal} value={meal}>
                    {MEAL_LABELS[meal]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-sm font-medium text-ink" id="rating-label">
              Your rating
            </p>
            <div className="flex gap-1" role="radiogroup" aria-labelledby="rating-label">
              {[1, 2, 3, 4, 5].map((stars) => (
                <button
                  key={stars}
                  type="button"
                  role="radio"
                  aria-checked={rating === stars}
                  aria-label={`${stars} star${stars === 1 ? "" : "s"}`}
                  onClick={() => setRating(stars)}
                  className={`flex h-10 w-10 items-center justify-center rounded-sm border text-lg leading-none focus-visible:outline-2 focus-visible:outline-accent ${
                    rating >= stars
                      ? "border-accent/50 bg-accent/10 text-accent-strong"
                      : "border-hairline bg-surface text-ink-muted hover:bg-surface-secondary"
                  }`}
                >
                  ★
                </button>
              ))}
              {rating > 0 ? (
                <span className="ml-2 self-center text-sm text-ink-muted">{rating}/5</span>
              ) : null}
            </div>
          </div>

          <Input
            label="Comment (optional)"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Salt was low, veggies were fresh…"
          />
          {error ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit">Submit rating</Button>
        </form>
      </CardContent>
    </Card>
  );
}
