package auth

import (
	"regexp"
	"strings"
)

const (
	ProtocolOIDC   = "oidc"
	ProtocolOAuth2 = "oauth2"
)

// ProviderPreset describes a built-in OAuth2 or OIDC identity provider template
// surfaced in disabled/unconfigured state for every tenant until configured.
type ProviderPreset struct {
	Slug             string
	Kind             string
	Name             string
	Category         string
	Protocol         string
	IssuerURL        string
	AuthorizationURL string
	TokenURL         string
	UserinfoURL      string
	Scopes           string
	SetupHint        string
}

var builtinPresets = []ProviderPreset{
	// Social & Consumer
	{
		Slug:      "google",
		Kind:      "google",
		Name:      "Google",
		Category:  "Social & Consumer",
		Protocol:  ProtocolOIDC,
		IssuerURL: "https://accounts.google.com",
		Scopes:    "openid email profile",
		SetupHint: "Create an OAuth 2.0 Web Client in Google Cloud Console and add the Callback URL below.",
	},
	{
		Slug:             "github",
		Kind:             "github",
		Name:             "GitHub",
		Category:         "Social & Consumer",
		Protocol:         ProtocolOAuth2,
		AuthorizationURL: "https://github.com/login/oauth/authorize",
		TokenURL:         "https://github.com/login/oauth/access_token",
		UserinfoURL:      "https://api.github.com/user",
		Scopes:           "read:user user:email",
		SetupHint:        "Register a GitHub OAuth App under Developer Settings and paste the Callback URL below.",
	},
	{
		Slug:      "apple",
		Kind:      "apple",
		Name:      "Apple (Sign in with Apple)",
		Category:  "Social & Consumer",
		Protocol:  ProtocolOIDC,
		IssuerURL: "https://appleid.apple.com",
		Scopes:    "name email",
		SetupHint: "Requires Services ID as Client ID and a signed ES256 client secret JWT (Team ID + Key ID + private key).",
	},
	{
		Slug:      "microsoft",
		Kind:      "microsoft",
		Name:      "Microsoft (Personal / Live)",
		Category:  "Social & Consumer",
		Protocol:  ProtocolOIDC,
		IssuerURL: "https://login.microsoftonline.com/common/v2.0",
		Scopes:    "openid email profile",
		SetupHint: "Use 'common' or 'consumers' in the Issuer URL for personal Microsoft accounts.",
	},
	{
		Slug:             "facebook",
		Kind:             "facebook",
		Name:             "Facebook / Meta",
		Category:         "Social & Consumer",
		Protocol:         ProtocolOAuth2,
		AuthorizationURL: "https://www.facebook.com/v19.0/dialog/oauth",
		TokenURL:         "https://graph.facebook.com/v19.0/oauth/access_token",
		UserinfoURL:      "https://graph.facebook.com/me?fields=id,name,email",
		Scopes:           "email public_profile",
		SetupHint:        "Create a Meta App with Facebook Login and add the Callback URL to Valid OAuth Redirect URIs.",
	},
	{
		Slug:             "discord",
		Kind:             "discord",
		Name:             "Discord",
		Category:         "Social & Consumer",
		Protocol:         ProtocolOAuth2,
		AuthorizationURL: "https://discord.com/api/oauth2/authorize",
		TokenURL:         "https://discord.com/api/oauth2/token",
		UserinfoURL:      "https://discord.com/api/users/@me",
		Scopes:           "identify email",
		SetupHint:        "Create a Discord Application under OAuth2 and add the Callback URL to Redirects.",
	},
	{
		Slug:      "gitlab",
		Kind:      "gitlab",
		Name:      "GitLab",
		Category:  "Social & Consumer",
		Protocol:  ProtocolOIDC,
		IssuerURL: "https://gitlab.com",
		Scopes:    "openid email profile",
		SetupHint: "Update Issuer URL for self-hosted GitLab instances and enable openid, email, and profile scopes.",
	},
	{
		Slug:             "bitbucket",
		Kind:             "bitbucket",
		Name:             "Bitbucket",
		Category:         "Social & Consumer",
		Protocol:         ProtocolOAuth2,
		AuthorizationURL: "https://bitbucket.org/site/oauth2/authorize",
		TokenURL:         "https://bitbucket.org/site/oauth2/access_token",
		UserinfoURL:      "https://api.bitbucket.org/2.0/user/emails",
		Scopes:           "account email",
		SetupHint:        "Create a Bitbucket OAuth consumer under Workspace Settings and paste the Callback URL.",
	},
	{
		Slug:      "linkedin",
		Kind:      "linkedin",
		Name:      "LinkedIn",
		Category:  "Social & Consumer",
		Protocol:  ProtocolOIDC,
		IssuerURL: "https://www.linkedin.com/oauth",
		Scopes:    "openid profile email",
		SetupHint: "Enable 'Sign In with LinkedIn using OpenID Connect' in the LinkedIn Developer Portal.",
	},
	{
		Slug:             "x",
		Kind:             "x",
		Name:             "X (Twitter)",
		Category:         "Social & Consumer",
		Protocol:         ProtocolOAuth2,
		AuthorizationURL: "https://twitter.com/i/oauth2/authorize",
		TokenURL:         "https://api.twitter.com/2/oauth2/token",
		UserinfoURL:      "https://api.twitter.com/2/users/me",
		Scopes:           "users.read tweet.read",
		SetupHint:        "Enable OAuth 2.0 with PKCE in the X Developer Portal and add the Callback URL.",
	},
	{
		Slug:      "twitch",
		Kind:      "twitch",
		Name:      "Twitch",
		Category:  "Social & Consumer",
		Protocol:  ProtocolOIDC,
		IssuerURL: "https://id.twitch.tv/oauth2",
		Scopes:    "openid user:read:email",
		SetupHint: "Register a Twitch Application in the Twitch Dev Console and register the Callback URL.",
	},
	{
		Slug:             "spotify",
		Kind:             "spotify",
		Name:             "Spotify",
		Category:         "Social & Consumer",
		Protocol:         ProtocolOAuth2,
		AuthorizationURL: "https://accounts.spotify.com/authorize",
		TokenURL:         "https://accounts.spotify.com/api/token",
		UserinfoURL:      "https://api.spotify.com/v1/me",
		Scopes:           "user-read-email user-read-private",
		SetupHint:        "Create a Spotify App in the Spotify Developer Dashboard and add the Callback URL.",
	},
	{
		Slug:      "slack",
		Kind:      "slack",
		Name:      "Slack",
		Category:  "Social & Consumer",
		Protocol:  ProtocolOIDC,
		IssuerURL: "https://slack.com",
		Scopes:    "openid email profile",
		SetupHint: "Create a Slack App with Sign in with Slack (OpenID Connect) and register the Callback URL.",
	},
	{
		Slug:             "amazon",
		Kind:             "amazon",
		Name:             "Amazon",
		Category:         "Social & Consumer",
		Protocol:         ProtocolOAuth2,
		AuthorizationURL: "https://www.amazon.com/ap/oa",
		TokenURL:         "https://api.amazon.com/auth/o2/token",
		UserinfoURL:      "https://api.amazon.com/user/profile",
		Scopes:           "profile",
		SetupHint:        "Create a Login with Amazon Security Profile and add the Callback URL to Allowed Return URLs.",
	},
	{
		Slug:             "yahoo",
		Kind:             "yahoo",
		Name:             "Yahoo!",
		Category:         "Social & Consumer",
		Protocol:         ProtocolOAuth2,
		AuthorizationURL: "https://api.login.yahoo.com/oauth2/request_auth",
		TokenURL:         "https://api.login.yahoo.com/oauth2/get_token",
		UserinfoURL:      "https://api.login.yahoo.com/openid/v1/userinfo",
		Scopes:           "openid email profile",
		SetupHint:        "Register an app in the Yahoo Developer Network with OpenID Connect / OAuth2 permissions.",
	},
	{
		Slug:             "dropbox",
		Kind:             "dropbox",
		Name:             "Dropbox",
		Category:         "Social & Consumer",
		Protocol:         ProtocolOAuth2,
		AuthorizationURL: "https://www.dropbox.com/oauth2/authorize",
		TokenURL:         "https://api.dropboxapi.com/oauth2/token",
		UserinfoURL:      "https://api.dropboxapi.com/2/users/get_current_account",
		Scopes:           "account_info.read",
		SetupHint:        "Create a Dropbox App in the App Console and register the Callback URL as Redirect URI.",
	},
	{
		Slug:      "paypal",
		Kind:      "paypal",
		Name:      "PayPal",
		Category:  "Social & Consumer",
		Protocol:  ProtocolOIDC,
		IssuerURL: "https://www.paypalobjects.com",
		Scopes:    "openid email profile",
		SetupHint: "Enable 'Log in with PayPal' in the PayPal Developer Dashboard and configure the Callback URL.",
	},
	{
		Slug:             "reddit",
		Kind:             "reddit",
		Name:             "Reddit",
		Category:         "Social & Consumer",
		Protocol:         ProtocolOAuth2,
		AuthorizationURL: "https://www.reddit.com/api/v1/authorize",
		TokenURL:         "https://www.reddit.com/api/v1/access_token",
		UserinfoURL:      "https://oauth.reddit.com/api/v1/me",
		Scopes:           "identity",
		SetupHint:        "Create a Reddit Web App under Preferences → Apps and paste the Callback URL.",
	},

	// Enterprise / Workforce IdPs
	{
		Slug:      "okta",
		Kind:      "okta",
		Name:      "Okta (Workforce Identity)",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your Okta domain (e.g. https://your-org.okta.com/oauth2/default).",
	},
	{
		Slug:      "microsoft-entra",
		Kind:      "microsoft-entra",
		Name:      "Microsoft Entra ID / AD FS",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "https://login.microsoftonline.com/<tenant-id>/v2.0",
		Scopes:    "openid email profile",
		SetupHint: "Replace <tenant-id> with your Microsoft Entra Tenant ID (or use your AD FS /adfs Issuer URL).",
	},
	{
		Slug:      "google-workspace",
		Kind:      "google-workspace",
		Name:      "Google Workspace / Cloud Identity",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "https://accounts.google.com",
		Scopes:    "openid email profile",
		SetupHint: "Create an Internal OAuth Web Client in Google Cloud Console for your Google Workspace org.",
	},
	{
		Slug:      "ping-identity",
		Kind:      "ping-identity",
		Name:      "Ping Identity (PingOne / PingFederate / PingAM)",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your PingOne environment or PingFederate OIDC issuer endpoint.",
	},
	{
		Slug:      "onelogin",
		Kind:      "onelogin",
		Name:      "OneLogin",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to https://<subdomain>.onelogin.com/oidc/2.",
	},
	{
		Slug:      "jumpcloud",
		Kind:      "jumpcloud",
		Name:      "JumpCloud",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "https://oauth.id.jumpcloud.com/",
		Scopes:    "openid email profile",
		SetupHint: "Create an OIDC SSO Application in JumpCloud Admin Portal and paste the Callback URL.",
	},
	{
		Slug:      "aws-iam",
		Kind:      "aws-iam",
		Name:      "AWS IAM Identity Center",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your AWS IAM Identity Center OIDC issuer URL.",
	},
	{
		Slug:      "cyberark",
		Kind:      "cyberark",
		Name:      "CyberArk Identity",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your CyberArk Identity tenant OIDC app issuer URL.",
	},
	{
		Slug:      "ibm-verify",
		Kind:      "ibm-verify",
		Name:      "IBM Security Verify",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to https://<tenant>.verify.ibm.com/oidc/endpoint/default.",
	},
	{
		Slug:      "oci-iam",
		Kind:      "oci-iam",
		Name:      "Oracle Cloud Infrastructure IAM / IDCS",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your OCI IAM Identity Domain URL.",
	},
	{
		Slug:      "sap-ias",
		Kind:      "sap-ias",
		Name:      "SAP Cloud Identity Services (IAS)",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to https://<tenant>.accounts.ondemand.com.",
	},
	{
		Slug:      "salesforce",
		Kind:      "salesforce",
		Name:      "Salesforce Identity",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "https://login.salesforce.com",
		Scopes:    "openid email profile",
		SetupHint: "Use your Salesforce My Domain URL for enterprise/sandbox orgs and enable OpenID Connect.",
	},
	{
		Slug:      "cisco-duo",
		Kind:      "cisco-duo",
		Name:      "Cisco Duo",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your Duo Single Sign-On OIDC issuer URL.",
	},
	{
		Slug:      "cloudflare-access",
		Kind:      "cloudflare-access",
		Name:      "Cloudflare Access (Zero Trust)",
		Category:  "Enterprise / Workforce IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to https://<team-domain>.cloudflareaccess.com/cdn-cgi/access/sso/oidc/<app-id>.",
	},

	// Open-Source / Self-Hosted IdPs
	{
		Slug:      "keycloak",
		Kind:      "keycloak",
		Name:      "Keycloak",
		Category:  "Open-Source / Self-Hosted IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to https://<host>/realms/<realm-name>.",
	},
	{
		Slug:      "authentik",
		Kind:      "authentik",
		Name:      "authentik",
		Category:  "Open-Source / Self-Hosted IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to https://<host>/application/o/<app-slug>/.",
	},
	{
		Slug:      "zitadel",
		Kind:      "zitadel",
		Name:      "ZITADEL",
		Category:  "Open-Source / Self-Hosted IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your ZITADEL instance URL (e.g. https://your-instance.zitadel.cloud).",
	},
	{
		Slug:      "authelia",
		Kind:      "authelia",
		Name:      "Authelia",
		Category:  "Open-Source / Self-Hosted IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your Authelia base URL (e.g. https://auth.example.com).",
	},
	{
		Slug:      "ory",
		Kind:      "ory",
		Name:      "Ory Hydra / Kratos",
		Category:  "Open-Source / Self-Hosted IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your Ory Hydra / Ory Network project OIDC issuer URL.",
	},
	{
		Slug:      "casdoor",
		Kind:      "casdoor",
		Name:      "Casdoor",
		Category:  "Open-Source / Self-Hosted IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your Casdoor server URL.",
	},
	{
		Slug:      "supertokens",
		Kind:      "supertokens",
		Name:      "SuperTokens",
		Category:  "Open-Source / Self-Hosted IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your SuperTokens OAuth2/OIDC provider endpoint.",
	},
	{
		Slug:      "apereo-cas",
		Kind:      "apereo-cas",
		Name:      "Apereo CAS",
		Category:  "Open-Source / Self-Hosted IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to https://<cas-host>/cas/oidc.",
	},
	{
		Slug:      "wso2",
		Kind:      "wso2",
		Name:      "WSO2 Identity Server",
		Category:  "Open-Source / Self-Hosted IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to https://<wso2-host>/oauth2/oidcdiscovery (or /t/<tenant>/oauth2/token).",
	},
	{
		Slug:      "shibboleth",
		Kind:      "shibboleth",
		Name:      "Shibboleth IdP / SimpleSAMLphp",
		Category:  "Open-Source / Self-Hosted IdPs",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your Shibboleth OIDC OP or SimpleSAMLphp OIDC module issuer URL.",
	},

	// Managed Developer Platforms
	{
		Slug:      "auth0",
		Kind:      "auth0",
		Name:      "Auth0 (by Okta)",
		Category:  "Managed Developer Platforms",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to https://<your-tenant>.us.auth0.com (or region domain).",
	},
	{
		Slug:      "amazon-cognito",
		Kind:      "amazon-cognito",
		Name:      "Amazon Cognito",
		Category:  "Managed Developer Platforms",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to https://cognito-idp.<region>.amazonaws.com/<user-pool-id>.",
	},
	{
		Slug:      "workos",
		Kind:      "workos",
		Name:      "WorkOS / AuthKit",
		Category:  "Managed Developer Platforms",
		Protocol:  ProtocolOIDC,
		IssuerURL: "https://api.workos.com",
		Scopes:    "openid email profile",
		SetupHint: "Use your WorkOS AuthKit / OIDC issuer URL and paste the Callback URL into WorkOS Redirects.",
	},
	{
		Slug:      "clerk",
		Kind:      "clerk",
		Name:      "Clerk",
		Category:  "Managed Developer Platforms",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your Clerk Frontend API domain (https://<your-app>.clerk.accounts.dev).",
	},
	{
		Slug:      "descope",
		Kind:      "descope",
		Name:      "Descope",
		Category:  "Managed Developer Platforms",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to https://api.descope.com/<project-id>.",
	},
	{
		Slug:      "stytch",
		Kind:      "stytch",
		Name:      "Stytch",
		Category:  "Managed Developer Platforms",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your Stytch Connected Apps OIDC issuer URL.",
	},
	{
		Slug:      "frontegg",
		Kind:      "frontegg",
		Name:      "Frontegg",
		Category:  "Managed Developer Platforms",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your Frontegg tenant OIDC issuer URL.",
	},
	{
		Slug:      "fusionauth",
		Kind:      "fusionauth",
		Name:      "FusionAuth",
		Category:  "Managed Developer Platforms",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your FusionAuth instance URL (e.g. https://auth.example.com).",
	},
	{
		Slug:      "loginradius",
		Kind:      "loginradius",
		Name:      "LoginRadius",
		Category:  "Managed Developer Platforms",
		Protocol:  ProtocolOIDC,
		IssuerURL: "",
		Scopes:    "openid email profile",
		SetupHint: "Set Issuer URL to your LoginRadius OIDC issuer endpoint.",
	},
}

// BuiltinProviderPresets returns a copy of all major vendor presets (disabled by default).
func BuiltinProviderPresets() []ProviderPreset {
	out := make([]ProviderPreset, len(builtinPresets))
	copy(out, builtinPresets)
	return out
}

// FindProviderPreset looks up a built-in preset by slug or kind.
func FindProviderPreset(slugOrKind string) (ProviderPreset, bool) {
	key := strings.ToLower(strings.TrimSpace(slugOrKind))
	for _, p := range builtinPresets {
		if p.Slug == key || p.Kind == key {
			return p, true
		}
	}
	return ProviderPreset{}, false
}

// NormalizeProtocol returns "oauth2" or "oidc" (defaulting to "oidc").
func NormalizeProtocol(raw string) string {
	if strings.EqualFold(strings.TrimSpace(raw), ProtocolOAuth2) {
		return ProtocolOAuth2
	}
	return ProtocolOIDC
}

// IsProviderConfigured reports whether a provider has the minimum required
// credentials and endpoints for its protocol.
func IsProviderConfigured(protocol, issuerURL, authorizationURL, tokenURL, userinfoURL, clientID string) bool {
	if strings.TrimSpace(clientID) == "" {
		return false
	}
	if NormalizeProtocol(protocol) == ProtocolOAuth2 {
		return strings.TrimSpace(authorizationURL) != "" &&
			strings.TrimSpace(tokenURL) != "" &&
			strings.TrimSpace(userinfoURL) != ""
	}
	return strings.TrimSpace(issuerURL) != ""
}

var nonSlugRe = regexp.MustCompile(`[^a-z0-9-]+`)

// SanitizeProviderSlug normalizes an arbitrary string into a URL-safe slug.
func SanitizeProviderSlug(raw string) string {
	s := strings.ToLower(strings.TrimSpace(raw))
	s = nonSlugRe.ReplaceAllString(s, "-")
	s = strings.Trim(s, "-")
	return s
}
