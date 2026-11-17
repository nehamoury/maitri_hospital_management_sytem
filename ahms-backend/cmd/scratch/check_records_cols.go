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

	var bCols, dCols []string
	db.Raw("SELECT column_name FROM information_schema.columns WHERE table_name = 'birth_records'").Scan(&bCols)
	db.Raw("SELECT column_name FROM information_schema.columns WHERE table_name = 'death_records'").Scan(&dCols)
	fmt.Printf("birth_records cols: %v\n", bCols)
	fmt.Printf("death_records cols: %v\n", dCols)
}

