package supervisor

import (
	"context"
	"encoding/json"
	"os/exec"
	"path/filepath"
	"testing"
	"time"

	"github.com/project-baseplate/baseplate/host/internal/registry"
	platformv1 "github.com/project-baseplate/baseplate/sdk/go/gen/platform/v1"
)

func TestSupervisorLaunchExecuteAndCrashRecovery(t *testing.T) {
	tmpDir := t.TempDir()
	binPath := filepath.Join(tmpDir, "docs")

	buildCmd := exec.Command("go", "build", "-o", binPath, "../../../modules/docs/cmd/docs")
	if out, err := buildCmd.CombinedOutput(); err != nil {
		t.Fatalf("build docs module: %v\n%s", err, string(out))
	}

	sum, err := registry.ComputeSHA256(binPath)
	if err != nil {
		t.Fatalf("ComputeSHA256: %v", err)
	}

	sup := New(nil, "test", nil)
	defer sup.StopAll(context.Background())

	ctx := context.Background()
	err = sup.StartModule(ctx, registry.BinaryEntry{
		ID:       "docs",
		Path:     binPath,
		Checksum: sum,
	})
	if err != nil {
		t.Fatalf("StartModule: %v", err)
	}

	client, ok := sup.Client("docs")
	if !ok {
		t.Fatal("expected docs module client to be ready")
	}

	resp, err := client.Execute(ctx, &platformv1.ExecuteRequest{
		Query: `{ docsPing }`,
	})
	if err != nil {
		t.Fatalf("Execute: %v", err)
	}

	var parsed struct {
		Data struct {
			DocsPing string `json:"docsPing"`
		} `json:"data"`
	}
	if err := json.Unmarshal(resp.ResponseJson, &parsed); err != nil {
		t.Fatalf("unmarshal ExecuteResponse: %v", err)
	}
	if parsed.Data.DocsPing != "pong" {
		t.Fatalf("expected docsPing=pong, got %q", parsed.Data.DocsPing)
	}

	// Simulate child crash by killing underlying go-plugin client
	sup.mu.RLock()
	sm := sup.modules["docs"]
	sup.mu.RUnlock()

	sm.mu.Lock()
	sm.client.Kill()
	sm.mu.Unlock()

	// Wait for supervisor health loop to detect crash and restart it
	deadline := time.Now().Add(12 * time.Second)
	for time.Now().Before(deadline) {
		statuses := sup.Statuses()
		if len(statuses) == 1 && statuses[0].Restarts >= 1 && statuses[0].State == StateReady {
			return
		}
		time.Sleep(250 * time.Millisecond)
	}
	t.Fatalf("expected supervisor to restart crashed docs module; final status: %+v", sup.Statuses())
}
