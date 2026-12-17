package webhooks

import (
	"context"
	"errors"
	"net/netip"
	"testing"
	"time"
)

func TestStandardWebhooksSignatureAndSSRFDialer(t *testing.T) {
	sig := SignPayload([]byte("whsec_test"), "msg_1", time.Unix(1700000000, 0), []byte(`{"ok":true}`))
	if sig == "" || sig[:3] != "v1," {
		t.Fatalf("expected v1,<base64> signature, got %q", sig)
	}

	if !IsRestrictedIP(netip.MustParseAddr("127.0.0.1")) {
		t.Fatal("expected 127.0.0.1 to be restricted")
	}
	if !IsRestrictedIP(netip.MustParseAddr("169.254.169.254")) {
		t.Fatal("expected metadata IP to be restricted")
	}
	if IsRestrictedIP(netip.MustParseAddr("93.184.216.34")) {
		t.Fatal("expected public IP to be allowed")
	}

	client := NewSSRFSafeClient(2 * time.Second)
	_, err := Deliver(context.Background(), client, "http://127.0.0.1:1/hook", []byte("sec"), "msg_1", []byte(`{}`))
	if !errors.Is(err, ErrBlockedSSRF) {
		t.Fatalf("expected ErrBlockedSSRF, got: %v", err)
	}
}
