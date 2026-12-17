package webhooks

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"strconv"
	"syscall"
	"time"
)

var ErrBlockedSSRF = errors.New("blocked webhook target: private or loopback IP address")

// SignPayload produces a Standard Webhooks HMAC-SHA256 signature ("v1,<base64>").
func SignPayload(secret []byte, msgID string, ts time.Time, body []byte) string {
	mac := hmac.New(sha256.New, secret)
	_, _ = fmt.Fprintf(mac, "%s.%d.", msgID, ts.Unix())
	mac.Write(body)
	return "v1," + base64.StdEncoding.EncodeToString(mac.Sum(nil))
}

// NewSSRFSafeClient returns an http.Client that refuses connections to private,
// loopback, link-local, or multicast IP addresses (including after redirects).
func NewSSRFSafeClient(timeout time.Duration) *http.Client {
	dialer := &net.Dialer{
		Timeout: 5 * time.Second,
		Control: func(_, address string, _ syscall.RawConn) error {
			host, _, err := net.SplitHostPort(address)
			if err != nil {
				return err
			}
			addr, err := netip.ParseAddr(host)
			if err != nil {
				return err
			}
			if IsRestrictedIP(addr) {
				return fmt.Errorf("%w: %s", ErrBlockedSSRF, addr)
			}
			return nil
		},
	}

	transport := &http.Transport{
		DialContext: dialer.DialContext,
	}
	return &http.Client{
		Timeout:   timeout,
		Transport: transport,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 5 {
				return errors.New("too many redirects")
			}
			if ip, err := netip.ParseAddr(req.URL.Hostname()); err == nil && IsRestrictedIP(ip) {
				return ErrBlockedSSRF
			}
			return nil
		},
	}
}

// IsRestrictedIP returns true for loopback, private, link-local, unspecified, or multicast IPs.
func IsRestrictedIP(addr netip.Addr) bool {
	addr = addr.Unmap()
	return addr.IsLoopback() ||
		addr.IsPrivate() ||
		addr.IsLinkLocalUnicast() ||
		addr.IsLinkLocalMulticast() ||
		addr.IsMulticast() ||
		addr.IsUnspecified()
}

// Deliver sends a signed Standard Webhooks POST request using an SSRF-safe client.
func Deliver(ctx context.Context, client *http.Client, targetURL string, secret []byte, msgID string, body []byte) (int, error) {
	if client == nil {
		client = NewSSRFSafeClient(10 * time.Second)
	}
	now := time.Now().UTC()
	sig := SignPayload(secret, msgID, now, body)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, targetURL, bytes.NewReader(body))
	if err != nil {
		return 0, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("webhook-id", msgID)
	req.Header.Set("webhook-timestamp", strconv.FormatInt(now.Unix(), 10))
	req.Header.Set("webhook-signature", sig)

	resp, err := client.Do(req)
	if err != nil {
		return 0, err
	}
	_ = resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return resp.StatusCode, fmt.Errorf("webhook returned HTTP %d", resp.StatusCode)
	}
	return resp.StatusCode, nil
}
