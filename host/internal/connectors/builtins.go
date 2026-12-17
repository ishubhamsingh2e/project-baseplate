package connectors

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	sdk "github.com/project-baseplate/baseplate/sdk/go"
	"github.com/wneessen/go-mail"
)

// RegisterBuiltins registers the zero-install built-in service connectors.
func RegisterBuiltins(m *Manager) {
	m.Register(&localDiskAdapter{})
	m.Register(&s3CompatibleAdapter{client: &http.Client{Timeout: 30 * time.Second}})
	m.Register(&smtpAdapter{})
	m.Register(&httpEmailAdapter{client: &http.Client{Timeout: 15 * time.Second}})
	m.Register(&webhookMessagingAdapter{client: &http.Client{Timeout: 15 * time.Second}})
}

type baseUnsupported struct{}

func (baseUnsupported) SendEmail(context.Context, json.RawMessage, sdk.Email) (string, error) {
	return "", ErrUnsupportedCap
}
func (baseUnsupported) PutObject(context.Context, json.RawMessage, string, string, io.Reader) (int64, error) {
	return 0, ErrUnsupportedCap
}
func (baseUnsupported) OpenObject(context.Context, json.RawMessage, string) (io.ReadCloser, error) {
	return nil, ErrUnsupportedCap
}
func (baseUnsupported) DeleteObject(context.Context, json.RawMessage, string) (bool, error) {
	return false, ErrUnsupportedCap
}
func (baseUnsupported) SignedURL(context.Context, json.RawMessage, string, time.Duration) (string, error) {
	return "", ErrUnsupportedCap
}
func (baseUnsupported) SendMessage(context.Context, json.RawMessage, sdk.OutboundMessage) (string, error) {
	return "", ErrUnsupportedCap
}

// --- 1. Local Disk Storage ---

type localDiskAdapter struct{ baseUnsupported }

type localDiskSettings struct {
	RootDir string `json:"rootDir"`
	BaseURL string `json:"baseUrl"`
}

func (a *localDiskAdapter) Descriptor() ConnectorDescriptor {
	return ConnectorDescriptor{
		ID:       "local_disk",
		Name:     "Local Disk Storage",
		Version:  "1.0.0",
		Source:   "builtin",
		Provides: []string{"storage"},
		SettingsSchemaJSON: json.RawMessage(`{
			"type": "object",
			"required": ["rootDir"],
			"properties": {
				"rootDir": { "type": "string", "title": "Root Directory", "default": "./dist/files" },
				"baseUrl": { "type": "string", "title": "Download Base URL", "default": "/files/download" }
			}
		}`),
	}
}

func (a *localDiskAdapter) Test(_ context.Context, raw json.RawMessage) error {
	var cfg localDiskSettings
	_ = json.Unmarshal(raw, &cfg)
	if strings.TrimSpace(cfg.RootDir) == "" {
		cfg.RootDir = "./dist/files"
	}
	return os.MkdirAll(cfg.RootDir, 0o755)
}

func (a *localDiskAdapter) safePath(root, key string) (string, error) {
	if root == "" {
		root = "./dist/files"
	}
	clean := filepath.Clean("/" + key)
	target := filepath.Join(root, strings.TrimPrefix(clean, string(filepath.Separator)))
	return target, nil
}

func (a *localDiskAdapter) PutObject(_ context.Context, raw json.RawMessage, key, _ string, r io.Reader) (int64, error) {
	var cfg localDiskSettings
	_ = json.Unmarshal(raw, &cfg)
	dst, err := a.safePath(cfg.RootDir, key)
	if err != nil {
		return 0, err
	}
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return 0, err
	}
	f, err := os.Create(dst)
	if err != nil {
		return 0, err
	}
	defer f.Close()
	return io.Copy(f, r)
}

func (a *localDiskAdapter) OpenObject(_ context.Context, raw json.RawMessage, key string) (io.ReadCloser, error) {
	var cfg localDiskSettings
	_ = json.Unmarshal(raw, &cfg)
	dst, err := a.safePath(cfg.RootDir, key)
	if err != nil {
		return nil, err
	}
	return os.Open(dst)
}

func (a *localDiskAdapter) DeleteObject(_ context.Context, raw json.RawMessage, key string) (bool, error) {
	var cfg localDiskSettings
	_ = json.Unmarshal(raw, &cfg)
	dst, err := a.safePath(cfg.RootDir, key)
	if err != nil {
		return false, err
	}
	if err := os.Remove(dst); err != nil {
		if os.IsNotExist(err) {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

func (a *localDiskAdapter) SignedURL(_ context.Context, raw json.RawMessage, key string, _ time.Duration) (string, error) {
	var cfg localDiskSettings
	_ = json.Unmarshal(raw, &cfg)
	base := strings.TrimRight(cfg.BaseURL, "/")
	if base == "" {
		base = "/files/download"
	}
	return fmt.Sprintf("%s?key=%s", base, url.QueryEscape(key)), nil
}

// --- 2. S3-Compatible Object Storage (AWS S3, Cloudflare R2, MinIO, Spaces) ---

type s3CompatibleAdapter struct {
	baseUnsupported
	client *http.Client
}

type s3Settings struct {
	Endpoint        string `json:"endpoint"`
	Region          string `json:"region"`
	Bucket          string `json:"bucket"`
	AccessKeyID     string `json:"accessKeyId"`
	SecretAccessKey string `json:"secretAccessKey"`
	PublicBaseURL   string `json:"publicBaseUrl"`
}

func (a *s3CompatibleAdapter) Descriptor() ConnectorDescriptor {
	return ConnectorDescriptor{
		ID:       "s3_compatible",
		Name:     "S3-Compatible Object Storage",
		Version:  "1.0.0",
		Source:   "builtin",
		Provides: []string{"storage"},
		SettingsSchemaJSON: json.RawMessage(`{
			"type": "object",
			"required": ["endpoint", "bucket", "accessKeyId", "secretAccessKey"],
			"properties": {
				"endpoint": { "type": "string", "title": "Endpoint URL", "placeholder": "https://s3.us-east-1.amazonaws.com" },
				"region": { "type": "string", "title": "Region", "default": "us-east-1" },
				"bucket": { "type": "string", "title": "Bucket Name" },
				"accessKeyId": { "type": "string", "title": "Access Key ID" },
				"secretAccessKey": { "type": "string", "title": "Secret Access Key", "format": "password" },
				"publicBaseUrl": { "type": "string", "title": "Public / CDN Base URL (Optional)" }
			}
		}`),
	}
}

func (a *s3CompatibleAdapter) Test(ctx context.Context, raw json.RawMessage) error {
	var cfg s3Settings
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return err
	}
	if cfg.Endpoint == "" || cfg.Bucket == "" || cfg.AccessKeyID == "" || cfg.SecretAccessKey == "" {
		return errors.New("endpoint, bucket, accessKeyId, and secretAccessKey are required")
	}
	req, err := a.signedRequest(ctx, cfg, http.MethodHead, "", "", nil)
	if err != nil {
		return err
	}
	resp, err := a.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return fmt.Errorf("s3 head bucket returned HTTP %d", resp.StatusCode)
	}
	return nil
}

func (a *s3CompatibleAdapter) PutObject(ctx context.Context, raw json.RawMessage, key, contentType string, r io.Reader) (int64, error) {
	var cfg s3Settings
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return 0, err
	}
	body, err := io.ReadAll(r)
	if err != nil {
		return 0, err
	}
	req, err := a.signedRequest(ctx, cfg, http.MethodPut, key, contentType, body)
	if err != nil {
		return 0, err
	}
	resp, err := a.client.Do(req)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return 0, fmt.Errorf("s3 put returned HTTP %d", resp.StatusCode)
	}
	return int64(len(body)), nil
}

func (a *s3CompatibleAdapter) OpenObject(ctx context.Context, raw json.RawMessage, key string) (io.ReadCloser, error) {
	var cfg s3Settings
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return nil, err
	}
	req, err := a.signedRequest(ctx, cfg, http.MethodGet, key, "", nil)
	if err != nil {
		return nil, err
	}
	resp, err := a.client.Do(req)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode >= 300 {
		resp.Body.Close()
		return nil, fmt.Errorf("s3 get returned HTTP %d", resp.StatusCode)
	}
	return resp.Body, nil
}

func (a *s3CompatibleAdapter) DeleteObject(ctx context.Context, raw json.RawMessage, key string) (bool, error) {
	var cfg s3Settings
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return false, err
	}
	req, err := a.signedRequest(ctx, cfg, http.MethodDelete, key, "", nil)
	if err != nil {
		return false, err
	}
	resp, err := a.client.Do(req)
	if err != nil {
		return false, err
	}
	defer resp.Body.Close()
	return resp.StatusCode < 300, nil
}

func (a *s3CompatibleAdapter) SignedURL(_ context.Context, raw json.RawMessage, key string, _ time.Duration) (string, error) {
	var cfg s3Settings
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return "", err
	}
	if base := strings.TrimRight(cfg.PublicBaseURL, "/"); base != "" {
		return base + "/" + strings.TrimLeft(key, "/"), nil
	}
	ep := strings.TrimRight(cfg.Endpoint, "/")
	return fmt.Sprintf("%s/%s/%s", ep, cfg.Bucket, strings.TrimLeft(key, "/")), nil
}

func (a *s3CompatibleAdapter) signedRequest(ctx context.Context, cfg s3Settings, method, key, contentType string, body []byte) (*http.Request, error) {
	ep := strings.TrimRight(cfg.Endpoint, "/")
	path := "/" + cfg.Bucket
	if key != "" {
		path += "/" + strings.TrimLeft(key, "/")
	}
	req, err := http.NewRequestWithContext(ctx, method, ep+path, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	region := cfg.Region
	if region == "" {
		region = "us-east-1"
	}
	now := time.Now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")
	sum := sha256.Sum256(body)
	payloadHash := hex.EncodeToString(sum[:])

	req.Header.Set("X-Amz-Date", amzDate)
	req.Header.Set("X-Amz-Content-Sha256", payloadHash)
	req.Header.Set("Host", req.URL.Host)

	headerNames := []string{"host", "x-amz-content-sha256", "x-amz-date"}
	sort.Strings(headerNames)
	var canonHeaders strings.Builder
	for _, h := range headerNames {
		canonHeaders.WriteString(h)
		canonHeaders.WriteByte(':')
		canonHeaders.WriteString(strings.TrimSpace(req.Header.Get(h)))
		canonHeaders.WriteByte('\n')
	}
	signedHeaders := strings.Join(headerNames, ";")
	canonReq := strings.Join([]string{
		method,
		req.URL.EscapedPath(),
		req.URL.RawQuery,
		canonHeaders.String(),
		signedHeaders,
		payloadHash,
	}, "\n")
	canonHash := sha256.Sum256([]byte(canonReq))
	scope := fmt.Sprintf("%s/%s/s3/aws4_request", dateStamp, region)
	strToSign := fmt.Sprintf("AWS4-HMAC-SHA256\n%s\n%s\n%s", amzDate, scope, hex.EncodeToString(canonHash[:]))

	kDate := hmacSHA256([]byte("AWS4"+cfg.SecretAccessKey), dateStamp)
	kRegion := hmacSHA256(kDate, region)
	kService := hmacSHA256(kRegion, "s3")
	kSigning := hmacSHA256(kService, "aws4_request")
	sig := hex.EncodeToString(hmacSHA256(kSigning, strToSign))

	req.Header.Set("Authorization", fmt.Sprintf("AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s",
		cfg.AccessKeyID, scope, signedHeaders, sig))
	return req, nil
}

func hmacSHA256(key []byte, data string) []byte {
	mac := hmac.New(sha256.New, key)
	_, _ = mac.Write([]byte(data))
	return mac.Sum(nil)
}

// --- 3. SMTP Email Adapter ---

type smtpAdapter struct{ baseUnsupported }

type smtpConnSettings struct {
	Host     string `json:"host"`
	Port     int    `json:"port"`
	Username string `json:"username"`
	Password string `json:"password"`
	From     string `json:"from"`
}

func (a *smtpAdapter) Descriptor() ConnectorDescriptor {
	return ConnectorDescriptor{
		ID:       "smtp",
		Name:     "SMTP Mail Server",
		Version:  "1.0.0",
		Source:   "builtin",
		Provides: []string{"email"},
		SettingsSchemaJSON: json.RawMessage(`{
			"type": "object",
			"required": ["host", "port", "from"],
			"properties": {
				"host": { "type": "string", "title": "SMTP Host" },
				"port": { "type": "number", "title": "Port", "default": 587 },
				"username": { "type": "string", "title": "Username" },
				"password": { "type": "string", "title": "Password", "format": "password" },
				"from": { "type": "string", "title": "From Address" }
			}
		}`),
	}
}

func (a *smtpAdapter) Test(_ context.Context, raw json.RawMessage) error {
	var cfg smtpConnSettings
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return err
	}
	if cfg.Host == "" || cfg.From == "" {
		return errors.New("host and from are required")
	}
	return nil
}

func (a *smtpAdapter) SendEmail(ctx context.Context, raw json.RawMessage, email sdk.Email) (string, error) {
	var cfg smtpConnSettings
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return "", err
	}
	msg := mail.NewMsg()
	if err := msg.From(cfg.From); err != nil {
		return "", err
	}
	if err := msg.To(email.To); err != nil {
		return "", err
	}
	msg.Subject(email.Subject)
	if email.Text != "" {
		msg.SetBodyString(mail.TypeTextPlain, email.Text)
	}
	if email.HTML != "" {
		msg.AddAlternativeString(mail.TypeTextHTML, email.HTML)
	}
	port := cfg.Port
	if port <= 0 {
		port = 587
	}
	opts := []mail.Option{mail.WithPort(port)}
	if cfg.Username != "" {
		opts = append(opts, mail.WithSMTPAuth(mail.SMTPAuthPlain), mail.WithUsername(cfg.Username), mail.WithPassword(cfg.Password))
	}
	c, err := mail.NewClient(cfg.Host, opts...)
	if err != nil {
		return "", err
	}
	if err := c.DialAndSendWithContext(ctx, msg); err != nil {
		return "", err
	}
	return "smtp-" + fmt.Sprintf("%d", time.Now().UnixNano()), nil
}

// --- 4. HTTP Email API Adapter (Resend / Postmark / Generic REST) ---

type httpEmailAdapter struct {
	baseUnsupported
	client *http.Client
}

type httpEmailSettings struct {
	Endpoint string `json:"endpoint"`
	APIKey   string `json:"apiKey"`
	From     string `json:"from"`
}

func (a *httpEmailAdapter) Descriptor() ConnectorDescriptor {
	return ConnectorDescriptor{
		ID:       "http_email",
		Name:     "HTTP Email API (Resend / REST)",
		Version:  "1.0.0",
		Source:   "builtin",
		Provides: []string{"email"},
		SettingsSchemaJSON: json.RawMessage(`{
			"type": "object",
			"required": ["endpoint", "apiKey", "from"],
			"properties": {
				"endpoint": { "type": "string", "title": "API Endpoint", "default": "https://api.resend.com/emails" },
				"apiKey": { "type": "string", "title": "API Key / Bearer Token", "format": "password" },
				"from": { "type": "string", "title": "From Address" }
			}
		}`),
	}
}

func (a *httpEmailAdapter) Test(_ context.Context, raw json.RawMessage) error {
	var cfg httpEmailSettings
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return err
	}
	if cfg.Endpoint == "" || cfg.APIKey == "" || cfg.From == "" {
		return errors.New("endpoint, apiKey, and from are required")
	}
	return nil
}

func (a *httpEmailAdapter) SendEmail(ctx context.Context, raw json.RawMessage, email sdk.Email) (string, error) {
	var cfg httpEmailSettings
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return "", err
	}
	payload, _ := json.Marshal(map[string]any{
		"from":    cfg.From,
		"to":      []string{email.To},
		"subject": email.Subject,
		"html":    email.HTML,
		"text":    email.Text,
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, cfg.Endpoint, bytes.NewReader(payload))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	resp, err := a.client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("http email API returned HTTP %d", resp.StatusCode)
	}
	return fmt.Sprintf("http-email-%d", time.Now().UnixNano()), nil
}

// --- 5. Webhook / HTTP Messaging Adapter (SMS, Push, Slack, Teams) ---

type webhookMessagingAdapter struct {
	baseUnsupported
	client *http.Client
}

type webhookMsgSettings struct {
	Endpoint    string `json:"endpoint"`
	BearerToken string `json:"bearerToken"`
}

func (a *webhookMessagingAdapter) Descriptor() ConnectorDescriptor {
	return ConnectorDescriptor{
		ID:       "webhook_messaging",
		Name:     "HTTP Messaging / SMS / Chat",
		Version:  "1.0.0",
		Source:   "builtin",
		Provides: []string{"messaging"},
		SettingsSchemaJSON: json.RawMessage(`{
			"type": "object",
			"required": ["endpoint"],
			"properties": {
				"endpoint": { "type": "string", "title": "Webhook / Gateway URL" },
				"bearerToken": { "type": "string", "title": "Bearer Token (Optional)", "format": "password" }
			}
		}`),
	}
}

func (a *webhookMessagingAdapter) Test(_ context.Context, raw json.RawMessage) error {
	var cfg webhookMsgSettings
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return err
	}
	if strings.TrimSpace(cfg.Endpoint) == "" {
		return errors.New("endpoint is required")
	}
	return nil
}

func (a *webhookMessagingAdapter) SendMessage(ctx context.Context, raw json.RawMessage, msg sdk.OutboundMessage) (string, error) {
	var cfg webhookMsgSettings
	if err := json.Unmarshal(raw, &cfg); err != nil {
		return "", err
	}
	payload, _ := json.Marshal(map[string]any{
		"channel":   msg.Channel,
		"recipient": msg.Recipient,
		"title":     msg.Title,
		"body":      msg.Body,
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, cfg.Endpoint, bytes.NewReader(payload))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	if cfg.BearerToken != "" {
		req.Header.Set("Authorization", "Bearer "+cfg.BearerToken)
	}
	resp, err := a.client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("messaging webhook returned HTTP %d", resp.StatusCode)
	}
	return fmt.Sprintf("msg-%d", time.Now().UnixNano()), nil
}
