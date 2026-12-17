package main

import (
	"fmt"
	"net"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

type doctorCheck struct {
	Name   string
	OK     bool
	Detail string
	Warn   bool
}

func runDoctorChecks() ([]doctorCheck, error) {
	var checks []doctorCheck

	envPresent := fileExists(".env") || os.Getenv("DATABASE_URL") != ""
	checks = append(checks, doctorCheck{
		Name:   "Environment (.env / env)",
		OK:     envPresent,
		Detail: ternary(envPresent, "configured", "missing .env and DATABASE_URL"),
	})

	masterKey := strings.TrimSpace(os.Getenv("BASEPLATE_MASTER_KEY"))
	checks = append(checks, doctorCheck{
		Name:   "Master Encryption Key",
		OK:     len(masterKey) >= 16,
		Warn:   masterKey == "",
		Detail: ternary(len(masterKey) >= 16, "set (>=16 chars)", "BASEPLATE_MASTER_KEY unset or short; using dev key"),
	})

	dbURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if dbURL == "" {
		checks = append(checks, doctorCheck{Name: "PostgreSQL TCP", OK: false, Warn: true, Detail: "DATABASE_URL not set"})
	} else {
		addr := urlHostPort(dbURL, "5432")
		ok, detail := probeTCP(addr)
		checks = append(checks, doctorCheck{Name: "PostgreSQL TCP", OK: ok, Detail: fmt.Sprintf("%s (%s)", addr, detail)})
	}

	redisURL := strings.TrimSpace(os.Getenv("REDIS_URL"))
	if redisURL == "" {
		checks = append(checks, doctorCheck{Name: "Redis / Valkey TCP", OK: true, Warn: true, Detail: "REDIS_URL not set (using in-memory fallback)"})
	} else {
		addr := urlHostPort(redisURL, "6379")
		ok, detail := probeTCP(addr)
		checks = append(checks, doctorCheck{Name: "Redis / Valkey TCP", OK: ok, Detail: fmt.Sprintf("%s (%s)", addr, detail)})
	}

	typstPath := findDoctorTypst()
	checks = append(checks, doctorCheck{
		Name:   "Typst Binary",
		OK:     typstPath != "",
		Warn:   typstPath == "",
		Detail: ternary(typstPath != "", typstPath, "not found (PDF export disabled unless installed)"),
	})

	distReady := fileExists(filepath.Join("dist", "host")) || fileExists("host")
	checks = append(checks, doctorCheck{
		Name:   "Distribution Binaries",
		OK:     distReady,
		Warn:   !distReady,
		Detail: ternary(distReady, "present", "dist/host not built yet (run `bp build`)"),
	})

	var failed int
	for _, c := range checks {
		tag := "OK  "
		if !c.OK && c.Warn {
			tag = "WARN"
		} else if !c.OK {
			tag = "FAIL"
			failed++
		}
		fmt.Printf("[%s] %-24s %s\n", tag, c.Name, c.Detail)
	}
	if failed > 0 {
		return checks, fmt.Errorf("%d preflight check(s) failed", failed)
	}
	return checks, nil
}

func fileExists(p string) bool {
	st, err := os.Stat(p)
	return err == nil && !st.IsDir()
}

func ternary(cond bool, a, b string) string {
	if cond {
		return a
	}
	return b
}

func urlHostPort(raw, defaultPort string) string {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return raw
	}
	if _, _, err := net.SplitHostPort(u.Host); err == nil {
		return u.Host
	}
	return net.JoinHostPort(u.Host, defaultPort)
}

func probeTCP(addr string) (bool, string) {
	conn, err := net.DialTimeout("tcp", addr, 2*time.Second)
	if err != nil {
		return false, err.Error()
	}
	_ = conn.Close()
	return true, "reachable"
}

func findDoctorTypst() string {
	for _, p := range []string{
		os.Getenv("TYPST_BIN"),
		filepath.Join("dist", "typst"),
		"./typst",
		"/opt/homebrew/bin/typst",
		"/usr/local/bin/typst",
	} {
		if p != "" && fileExists(p) {
			return p
		}
	}
	if p, err := exec.LookPath("typst"); err == nil {
		return p
	}
	return ""
}
