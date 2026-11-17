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

	var cols []string
	db.Raw("SELECT column_name FROM information_schema.columns WHERE table_name = 'patients'").Scan(&cols)
	fmt.Printf("Columns in patients table: %v\n", cols)
}

