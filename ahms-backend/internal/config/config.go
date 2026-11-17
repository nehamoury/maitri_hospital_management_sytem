// Package config loads and validates application configuration from
// environment variables (and an optional .env file for local development).
package config

import (
	"fmt"
	"log"
	"math"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

// Config holds every environment-driven setting the application needs.
type Config struct {
	AppEnv     string
	ServerPort string

	DBHost     string
	DBPort     string
	DBUser     string
	DBPassword string
	DBName     string
	DBSSLMode  string

	RedisAddr     string
	RedisPassword string
	RedisEnabled  bool

	JWTSecret          string
	JWTAccessTokenTTL  time.Duration
	JWTRefreshTokenTTL time.Duration

	AllowedOrigins []string
	UploadDir      string

	// Diet / kitchen automation.
	MealAutoGen bool   // MEAL_AUTO_GEN (default true) — automatic daily meal generation
	MealGenTime string // MEAL_GEN_TIME "HH:MM" Asia/Kolkata (default 05:00)
}

// Load reads configuration from the environment. It attempts to read a
// .env file first (ignored silently if absent, e.g. in production/Docker
// where real environment variables are injected instead).
func Load() (*Config, error) {
	if err := godotenv.Load(); err != nil {
		log.Println("config: no .env file found, relying on process environment variables")
	}

	cfg := &Config{
		AppEnv:     getEnv("APP_ENV", "development"),
		ServerPort: getEnv("SERVER_PORT", "8080"),

		DBHost:     getEnv("DB_HOST", "localhost"),
		DBPort:     getEnv("DB_PORT", "5432"),
		DBUser:     getEnv("DB_USER", "postgres"),
		DBPassword: getEnv("DB_PASSWORD", ""),
		DBName:     getEnv("DB_NAME", "ahms"),
		DBSSLMode:  getEnv("DB_SSL_MODE", "disable"),

		RedisAddr:     getEnv("REDIS_ADDR", "localhost:6379"),
		RedisPassword: getEnv("REDIS_PASSWORD", ""),
		RedisEnabled:  getEnvBool("REDIS_ENABLED", false),

		JWTSecret: getEnv("JWT_SECRET", ""),
		UploadDir: getEnv("UPLOAD_DIR", "uploads"),

		MealAutoGen: getEnvBool("MEAL_AUTO_GEN", true),
		MealGenTime: getEnv("MEAL_GEN_TIME", "05:00"),
	}

	accessTTLMinutes := getEnvInt("JWT_ACCESS_TOKEN_TTL_MINUTES", 60)
	refreshTTLHours := getEnvInt("JWT_REFRESH_TOKEN_TTL_HOURS", 168) // 7 days

	cfg.JWTAccessTokenTTL = time.Duration(accessTTLMinutes) * time.Minute
	cfg.JWTRefreshTokenTTL = time.Duration(refreshTTLHours) * time.Hour

	origins := getEnv("ALLOWED_ORIGINS", "http://localhost:3000")
	cfg.AllowedOrigins = splitAndTrim(origins)

	if cfg.JWTSecret == "" {
		return nil, fmt.Errorf("config: JWT_SECRET must be set")
	}
	if err := validateJWTSecret(cfg.JWTSecret); err != nil {
		return nil, err
	}

	if cfg.IsProduction() {
		if err := cfg.validateProduction(); err != nil {
			return nil, err
		}
	}

	return cfg, nil
}

// knownPlaceholders are the literal/template secrets that must never reach a
// running process. Keep this in sync with .env.example, .env.production and
// any published example file.
var knownPlaceholders = []string{
	"ChangeMe123!",
	"CHANGE_ME",
	"CHANGEME",
	"change_me",
	"CHANGE_ME_IN_PRODUCTION_JWT_SECRET_EXACT",
	"jwt-secret-change-me",
	"your-secret-key-here",
	"REPLACE_WITH_REAL_SECRET",
	"example",
}

// minShannonBits is the total Shannon entropy the key material must carry.
// A 256-bit random secret is far above this; "ChangeMe123!" repeated is not.
const minShannonBits = 120.0

func validateJWTSecret(secret string) error {
	if len(secret) < 32 {
		return fmt.Errorf("config: JWT_SECRET must be at least 32 characters long")
	}
	lower := strings.ToLower(secret)
	for _, placeholder := range knownPlaceholders {
		if strings.Contains(lower, strings.ToLower(placeholder)) {
			return fmt.Errorf("config: JWT_SECRET contains a known placeholder value (refusing to start)")
		}
	}
	distinct := map[rune]struct{}{}
	counts := map[rune]int{}
	for _, r := range secret {
		distinct[r] = struct{}{}
		counts[r]++
	}
	if len(distinct) < 8 {
		return fmt.Errorf("config: JWT_SECRET has too few distinct characters (looks generated from a small alphabet)")
	}
	energy := 0.0
	runes := []rune(secret)
	for _, n := range counts {
		p := float64(n) / float64(len(runes))
		energy -= p * math.Log2(p)
	}
	total := energy * float64(len(runes))
	if total < minShannonBits {
		return fmt.Errorf("config: JWT_SECRET entropy too low (%f bits, need >= %f) — generate a random 256-bit secret", total, minShannonBits)
	}
	return nil
}

// validateProduction blocks boot while any credential still holds the
// placeholder template value, preventing an accidental production deploy
// with default/known secrets.
func (c *Config) validateProduction() error {
	secrets := map[string]string{
		"DB_PASSWORD":               c.DBPassword,
		"REDIS_PASSWORD":            c.RedisPassword,
		"JWT_SECRET":                c.JWTSecret,
		"SEED_SUPER_ADMIN_PASSWORD": os.Getenv("SEED_SUPER_ADMIN_PASSWORD"),
	}
	for name, val := range secrets {
		if val == "" || strings.Contains(val, "CHANGE_ME") {
			return fmt.Errorf("config: refusing to start in production: %s is empty or still a placeholder (CHANGE_ME)", name)
		}
	}
	return nil
}

// DSN builds the PostgreSQL connection string used by GORM's postgres driver.
func (c *Config) DSN() string {
	return fmt.Sprintf(
		"host=%s port=%s user=%s password=%s dbname=%s sslmode=%s",
		c.DBHost, c.DBPort, c.DBUser, c.DBPassword, c.DBName, c.DBSSLMode,
	)
}

// IsProduction reports whether the app is running in the production environment.
func (c *Config) IsProduction() bool {
	return c.AppEnv == "production"
}

func getEnv(key, fallback string) string {
	if v, ok := os.LookupEnv(key); ok && v != "" {
		return v
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	v, ok := os.LookupEnv(key)
	if !ok || v == "" {
		return fallback
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		log.Printf("config: invalid int for %s=%q, using fallback %d", key, v, fallback)
		return fallback
	}
	return n
}

func getEnvBool(key string, fallback bool) bool {
	v, ok := os.LookupEnv(key)
	if !ok || v == "" {
		return fallback
	}
	b, err := strconv.ParseBool(v)
	if err != nil {
		log.Printf("config: invalid bool for %s=%q, using fallback %v", key, v, fallback)
		return fallback
	}
	return b
}

func splitAndTrim(s string) []string {
	var result []string
	current := ""
	for _, r := range s {
		if r == ',' {
			if trimmed := trimSpace(current); trimmed != "" {
				result = append(result, trimmed)
			}
			current = ""
			continue
		}
		current += string(r)
	}
	if trimmed := trimSpace(current); trimmed != "" {
		result = append(result, trimmed)
	}
	return result
}

func trimSpace(s string) string {
	start := 0
	end := len(s)
	for start < end && (s[start] == ' ' || s[start] == '\t') {
		start++
	}
	for end > start && (s[end-1] == ' ' || s[end-1] == '\t') {
		end--
	}
	return s[start:end]
}
