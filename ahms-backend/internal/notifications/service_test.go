package notifications_test

import (
	"os"
	"strings"
	"testing"

	"github.com/ahms/backend/internal/models"
	"github.com/ahms/backend/internal/notifications"
	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func testDB(t *testing.T) *gorm.DB {
	t.Helper()
	dsn := os.Getenv("AHMS_TEST_DB_DSN")
	if dsn == "" {
		dsn = "host=localhost port=5432 user=postgres password=postgres dbname=postgres sslmode=disable"
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Skipf("test database unavailable: %v", err)
	}
	return db
}

func TestDispatchToUsersTargetsAuthorizedRecipientsOnly(t *testing.T) {
	db := testDB(t)
	tx := db.Begin()
	if tx.Error != nil {
		t.Fatalf("begin tx: %v", tx.Error)
	}
	t.Cleanup(func() { _ = tx.Rollback() })

	var docRoleIDStr, pharmRoleIDStr string
	if err := tx.Table("roles").Where("name = ?", models.RoleDoctor).Select("id").Scan(&docRoleIDStr).Error; err != nil {
		t.Fatalf("find DOCTOR role: %v", err)
	}
	if err := tx.Table("roles").Where("name = ?", models.RolePharmacist).Select("id").Scan(&pharmRoleIDStr).Error; err != nil {
		t.Fatalf("find PHARMACIST role: %v", err)
	}
	docRoleID, err := uuid.Parse(docRoleIDStr)
	if err != nil {
		t.Fatalf("parse DOCTOR role id: %v", err)
	}
	pharmRoleID, err := uuid.Parse(pharmRoleIDStr)
	if err != nil {
		t.Fatalf("parse PHARMACIST role id: %v", err)
	}

	mkUser := func(prefix string, roleID uuid.UUID) models.User {
		u := models.User{
			FullName:     prefix + " User",
			Email:        prefix + "." + uuid.NewString()[:8] + "@ahms.test",
			Mobile:       "97" + strings.ReplaceAll(uuid.NewString(), "-", "")[:8],
			PasswordHash: "hash",
			RoleID:       roleID,
			IsActive:     true,
		}
		if err := tx.Create(&u).Error; err != nil {
			t.Fatalf("create user %s: %v", prefix, err)
		}
		return u
	}

	targetDoc := mkUser("targetdoc", docRoleID)
	otherDoc := mkUser("otherdoc", docRoleID)
	noPermUser := mkUser("noperm", pharmRoleID) // Pharmacist lacks referral.view

	repo := notifications.NewRepository(tx)
	svc := notifications.NewService(repo, tx)

	// Target only targetDoc and noPermUser; otherDoc is not targeted, noPermUser lacks referral.view.
	if err = svc.DispatchToUsers(
		[]uuid.UUID{targetDoc.ID, noPermUser.ID},
		"REFERRAL_CREATED",
		"New Referral (URGENT): REF-2026-000999",
		"Test Patient • PANCHAKARMA → KAYACHIKITSA",
		"referral",
		"/admin/referrals/123",
		"high",
		map[string]interface{}{"referral_no": "REF-2026-000999"},
	); err != nil {
		t.Fatalf("DispatchToUsers: %v", err)
	}

	if list, total, listErr := svc.List(targetDoc.ID, false, "referral", 10, 0); listErr != nil || total != 1 || len(list) != 1 || list[0].Link != "/admin/referrals/123" {
		t.Fatalf("targetDoc notifications = (%d, %v, err=%v), want 1 with link /admin/referrals/123", total, list, listErr)
	}
	if _, total, listErr := svc.List(otherDoc.ID, false, "", 10, 0); listErr != nil || total != 0 {
		t.Fatalf("untargted otherDoc notifications = %d (err=%v), want 0", total, listErr)
	}
	if _, total, listErr := svc.List(noPermUser.ID, false, "", 10, 0); listErr != nil || total != 0 {
		t.Fatalf("unauthorized noPermUser notifications = %d (err=%v), want 0", total, listErr)
	}
}
