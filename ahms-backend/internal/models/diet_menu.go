package models

import (
	"github.com/google/uuid"
)

// DietFoodGroup is an admin-managed food category used to lay out a day-wise
// diet chart. The seeded groups are A (main meal), B (drinks) and C (fruits,
// salad & light snacks), but administrators may add D, E, ... as needed.
type DietFoodGroup struct {
	BaseModel
	Code        string `gorm:"type:varchar(20);uniqueIndex;not null" json:"code"`
	Name        string `gorm:"type:varchar(100);not null" json:"name"`
	Description string `gorm:"type:text" json:"description"`
	SortOrder   int    `gorm:"not null;default:0;index" json:"sort_order"`
	IsActive    bool   `gorm:"default:true;index" json:"is_active"`

	Items []DietFoodItem `gorm:"foreignKey:GroupID" json:"items,omitempty"`
}

func (DietFoodGroup) TableName() string { return "diet_food_groups" }

// DietFoodItem is a reusable food master entry (Dal, Chawal, Dudh, ...).
// DefaultMeals is a suggestion list only; the prescriber may place an item in
// any meal slot.
type DietFoodItem struct {
	BaseModel
	GroupID uuid.UUID     `gorm:"type:uuid;not null;index" json:"group_id"`
	Group   DietFoodGroup `gorm:"foreignKey:GroupID" json:"group,omitempty"`

	Name         string   `gorm:"type:varchar(120);not null" json:"name"`
	DefaultMeals JSONList `gorm:"type:jsonb" json:"default_meals"`
	Portion      string   `gorm:"type:varchar(60)" json:"portion,omitempty"`
	SortOrder    int      `gorm:"not null;default:0;index" json:"sort_order"`
	IsActive     bool     `gorm:"default:true;index" json:"is_active"`
}

func (DietFoodItem) TableName() string { return "diet_food_items" }

// DietPlanMenu is one food item on one meal of one day of a prescribed diet
// plan. The group code/name are denormalised at save time so a later rename
// or deactivation of the master group never rewrites a saved chart.
//
// Rows are configuration, not clinical history: a plan save replaces the
// plan's rows in one transaction. The served-history guarantee lives on
// MealOrder.MenuText, which snapshots the resolved menu per meal order.
type DietPlanMenu struct {
	BaseModel
	DietPlanID uuid.UUID `gorm:"type:uuid;not null;index" json:"diet_plan_id"`
	DayNo      int       `gorm:"not null;index" json:"day_no"`
	MealType   string    `gorm:"type:varchar(20);not null;index" json:"meal_type"`
	GroupID    uuid.UUID `gorm:"type:uuid;not null;index" json:"group_id"`

	// Snapshot of the group at save time.
	GroupCode string `gorm:"type:varchar(20);not null" json:"group_code"`
	GroupName string `gorm:"type:varchar(100);not null" json:"group_name"`
	GroupSort int    `gorm:"not null;default:0" json:"group_sort"`

	FoodItemID *uuid.UUID `gorm:"type:uuid;index" json:"food_item_id,omitempty"`
	ItemName   string     `gorm:"type:varchar(200);not null" json:"item_name"`
	SortOrder  int        `gorm:"not null;default:0" json:"sort_order"`
}

func (DietPlanMenu) TableName() string { return "diet_plan_menus" }
