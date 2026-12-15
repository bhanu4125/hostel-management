-- CreateTable
CREATE TABLE "MealFeedback" (
    "id" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "mealType" "MealType" NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MealFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MealFeedback_studentId_date_mealType_key" ON "MealFeedback"("studentId", "date", "mealType");

-- CreateIndex
CREATE INDEX "MealFeedback_date_mealType_idx" ON "MealFeedback"("date", "mealType");

-- CreateIndex
CREATE INDEX "MealFeedback_studentId_date_idx" ON "MealFeedback"("studentId", "date");

-- AddForeignKey
ALTER TABLE "MealFeedback" ADD CONSTRAINT "MealFeedback_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
