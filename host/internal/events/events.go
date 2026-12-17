package events

import (
	"slices"
	"sync"
)

// Registry tracks which modules subscribe to which domain event kinds.
type Registry struct {
	mu   sync.RWMutex
	subs map[string][]string // eventKind -> []moduleID
}

func NewRegistry() *Registry {
	return &Registry{subs: make(map[string][]string)}
}

// RegisterModule records a module's declared event subscriptions.
func (r *Registry) RegisterModule(moduleID string, eventKinds []string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, kind := range eventKinds {
		if !slices.Contains(r.subs[kind], moduleID) {
			r.subs[kind] = append(r.subs[kind], moduleID)
		}
	}
}

// Subscribers returns the module IDs subscribed to kind.
func (r *Registry) Subscribers(kind string) []string {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return slices.Clone(r.subs[kind])
}
