//go:build ignore

package main

import (
	"fmt"
	"strings"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

type Patient struct {
	ID   string
	UHID string `gorm:"column:uh_id"`
}

func main() {
	dsn := "postgres://postgres:password@localhost:5432/postgres"
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		panic(err)
	}

	var patients []Patient
	db.Find(&patients)
	for _, p := range patients {
		oldUhid := p.UHID
		// Convert e.g. MCAH-2026-000001 to 2026000001
		newUhid := strings.ReplaceAll(oldUhid, "MCAH-", "")
		newUhid = strings.ReplaceAll(newUhid, "AHMS-", "")
		newUhid = strings.ReplaceAll(newUhid, "-", "")

		if newUhid != oldUhid {
			fmt.Printf("Migrating Patient %s: %s -> %s\n", p.ID, oldUhid, newUhid)
			db.Exec("UPDATE patients SET uh_id = ? WHERE id = ?", newUhid, p.ID)
			// Also update related records if any
			db.Exec("UPDATE birth_records SET newborn_uhid = ? WHERE newborn_uhid = ?", newUhid, oldUhid)
			db.Exec("UPDATE birth_records SET mother_uhid = ? WHERE mother_uhid = ?", newUhid, oldUhid)
			db.Exec("UPDATE death_records SET patient_uhid = ? WHERE patient_uhid = ?", newUhid, oldUhid)
		}
	}
	fmt.Println("All existing patient UHIDs migrated to numeric format.")
}
