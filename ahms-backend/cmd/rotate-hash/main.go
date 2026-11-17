// cmd/rotate-hash prints a bcrypt hash of its first argument using the same
// hashing parameters as the rest of AHMS. Used by ops/rotate_seed_accounts.ps1
// to scrub inactive demo accounts at the database level.
//
// Usage:
//   cd ahms-backend
//   go run ./cmd/rotate-hash 'a long random burner password'
package main

import (
	"fmt"
	"os"

	"github.com/ahms/backend/internal/utils"
)

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: rotate-hash <password>")
		os.Exit(2)
	}
	hash, err := utils.HashPassword(os.Args[1])
	if err != nil {
		fmt.Fprintln(os.Stderr, "hash failed:", err)
		os.Exit(1)
	}
	fmt.Println(hash)
}
