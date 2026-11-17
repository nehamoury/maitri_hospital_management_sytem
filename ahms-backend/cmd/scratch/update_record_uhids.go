//go:build ignore

package main

import (
	"fmt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func main() {
	dsn := "postgres://postgres:password@localhost:5432/postgres"
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		panic(err)
	}

	db.Exec("UPDATE birth_records SET newborn_uh_id = REPLACE(REPLACE(newborn_uh_id, 'MCAH-', ''), '-', '') WHERE newborn_uh_id LIKE 'MCAH-%'")
	db.Exec("UPDATE birth_records SET mother_uh_id = REPLACE(REPLACE(mother_uh_id, 'MCAH-', ''), '-', '') WHERE mother_uh_id LIKE 'MCAH-%'")
	db.Exec("UPDATE death_records SET patient_uh_id = REPLACE(REPLACE(patient_uh_id, 'MCAH-', ''), '-', '') WHERE patient_uh_id LIKE 'MCAH-%'")
	fmt.Println("Record UHIDs cleaned to numeric.")
}

