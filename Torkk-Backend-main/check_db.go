//go:build ignore

package main

import (
	"database/sql"
	"fmt"
	"log"
	"os"

	"github.com/joho/godotenv"
	_ "github.com/lib/pq"
)

func main() {
	_ = godotenv.Load()
	connStr := fmt.Sprintf("host=%s port=%s user=%s password=%s dbname=%s sslmode=%s",
		os.Getenv("DB_HOST"),
		os.Getenv("DB_PORT"),
		os.Getenv("DB_USER"),
		os.Getenv("DB_PASSWORD"),
		os.Getenv("DB_NAME"),
		os.Getenv("DB_SSLMODE"),
	)
	db, err := sql.Open("postgres", connStr)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	rows, err := db.Query("SELECT phone, full_name, has_biometric, biometric_type FROM users")
	if err != nil {
		log.Fatal("Error querying users: ", err)
	}
	defer rows.Close()

	fmt.Println("USERS in DB:")
	for rows.Next() {
		var phone, name string
		var hasBio bool
		var bioType sql.NullString
		err := rows.Scan(&phone, &name, &hasBio, &bioType)
		if err != nil {
			log.Fatal(err)
		}
		fmt.Printf("Phone: %s, Name: %s, HasBio: %v, BioType: %s\n", phone, name, hasBio, bioType.String)
	}
}
