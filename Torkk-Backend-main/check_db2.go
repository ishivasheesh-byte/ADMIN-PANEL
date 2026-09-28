//go:build ignore

package main

import (
	"database/sql"
	"fmt"
	"log"
	"os"

	_ "github.com/lib/pq"
)

func main() {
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

	rows, err := db.Query("SELECT phone, full_name, has_biometric, biometric_type, email FROM users ORDER BY id DESC LIMIT 5")
	if err != nil {
		log.Fatal("Error querying users: ", err)
	}
	defer rows.Close()

	fmt.Println("Latest 5 USERS in DB:")
	for rows.Next() {
		var phone, name string
		var hasBio bool
		var bioType sql.NullString
		var email sql.NullString
		err := rows.Scan(&phone, &name, &hasBio, &bioType, &email)
		if err != nil {
			log.Fatal(err)
		}
		fmt.Printf("Phone: '%s', Name: '%s', Email: '%s', HasBio: %v, BioType: '%s'\n", phone, name, email.String, hasBio, bioType.String)
	}
}
