package events

import (
	"slices"
	"testing"
)

func TestRegistrySubscribers(t *testing.T) {
	r := NewRegistry()
	r.RegisterModule("billing", []string{"clinic.visit.completed", "docs.node.created"})
	r.RegisterModule("notify", []string{"clinic.visit.completed"})
	r.RegisterModule("billing", []string{"clinic.visit.completed"}) // duplicate ignored

	subs := r.Subscribers("clinic.visit.completed")
	if len(subs) != 2 || !slices.Contains(subs, "billing") || !slices.Contains(subs, "notify") {
		t.Fatalf("unexpected subscribers: %v", subs)
	}
}
