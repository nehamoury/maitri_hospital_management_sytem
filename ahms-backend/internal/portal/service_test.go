package portal

import (
	"testing"
	"time"

	"github.com/ahms/backend/internal/models"
	"github.com/google/uuid"
)

func TestBuildPortalDietDaysGroupsMealsAndGroups(t *testing.T) {
	start := time.Date(2026, 11, 2, 0, 0, 0, 0, time.UTC)
	plan := models.DietPlan{
		StartDate: start,
		EndDate:   start.AddDate(0, 0, 1),
	}
	groupA, groupB := uuid.New(), uuid.New()
	rows := []models.DietPlanMenu{
		{DayNo: 1, MealType: models.MealTypeBreakfast, GroupID: groupB, GroupCode: "B", GroupName: "Drinks", ItemName: "Dudh", GroupSort: 2},
		{DayNo: 1, MealType: models.MealTypeLunch, GroupID: groupA, GroupCode: "A", GroupName: "Main Meal", ItemName: "Dal", GroupSort: 1},
		{DayNo: 1, MealType: models.MealTypeLunch, GroupID: groupA, GroupCode: "A", GroupName: "Main Meal", ItemName: "Chawal", GroupSort: 1},
		{DayNo: 2, MealType: models.MealTypeDinner, GroupID: groupA, GroupCode: "A", GroupName: "Main Meal", ItemName: "Roti", GroupSort: 1},
	}

	days := buildPortalDietDays(plan, rows)
	if len(days) != 2 {
		t.Fatalf("expected 2 days, got %d", len(days))
	}
	if days[0].Date != "2026-11-02" || days[1].Date != "2026-11-03" {
		t.Fatalf("unexpected dates: %s, %s", days[0].Date, days[1].Date)
	}
	if len(days[0].Meals) != 2 {
		t.Fatalf("expected breakfast and lunch on day 1, got %+v", days[0].Meals)
	}
	if days[0].Meals[0].MealType != models.MealTypeBreakfast || days[0].Meals[1].MealType != models.MealTypeLunch {
		t.Fatalf("meals must follow breakfast/lunch/dinner/snacks order, got %+v", days[0].Meals)
	}
	lunch := days[0].Meals[1]
	if len(lunch.Groups) != 1 || lunch.Groups[0].GroupCode != "A" {
		t.Fatalf("expected one group A on lunch, got %+v", lunch.Groups)
	}
	if got := len(lunch.Groups[0].Items); got != 2 {
		t.Fatalf("expected 2 lunch items, got %d", got)
	}
	if days[1].Meals[0].MealType != models.MealTypeDinner {
		t.Fatalf("expected only dinner on day 2, got %+v", days[1].Meals)
	}
}

func TestBuildPortalDietDaysIncludesEmptyDays(t *testing.T) {
	start := time.Date(2026, 11, 2, 0, 0, 0, 0, time.UTC)
	plan := models.DietPlan{StartDate: start, EndDate: start.AddDate(0, 0, 2)}

	days := buildPortalDietDays(plan, nil)
	if len(days) != 3 {
		t.Fatalf("expected the full 3-day window, got %d", len(days))
	}
	for _, day := range days {
		if len(day.Meals) != 0 {
			t.Fatalf("expected no meals without menu rows, got %+v", day.Meals)
		}
	}
}

func TestBuildPortalDietDaysSingleDay(t *testing.T) {
	start := time.Date(2026, 11, 2, 0, 0, 0, 0, time.UTC)
	days := buildPortalDietDays(models.DietPlan{StartDate: start, EndDate: start}, nil)
	if len(days) != 1 || days[0].DayNo != 1 {
		t.Fatalf("expected one day for a same-day plan, got %+v", days)
	}
}
