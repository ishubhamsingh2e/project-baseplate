import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import {
  Button,
  CompanyIcon,
  Field,
  FieldDescription,
  FieldSeparator,
  FormEngine,
  Input,
  Label,
  toast,
  type FormFieldConfig,
} from "@platform/ui";
import { useAuth } from "@platform/web-sdk";

interface LoginValues {
  email: string;
  password: string;
  rememberMe: boolean;
}

interface SSOProviderPublic {
  id: string;
  kind: string;
  name: string;
}

const EMPTY_SSO_PROVIDERS: SSOProviderPublic[] = [];

export function LoginForm({ className }: { className?: string }) {
  const { login, verifyMfa } = useAuth();
  const [mfaRequired, setMfaRequired] = React.useState(false);
  const [mfaCode, setMfaCode] = React.useState("");
  const [mfaSubmitting, setMfaSubmitting] = React.useState(false);
  const { data: ssoProviders = EMPTY_SSO_PROVIDERS } = useQuery({
    queryKey: ["auth", "ssoProviders"],
    queryFn: async () => {
      const res = await fetch("/api/auth/sso/providers", {
        credentials: "include",
      });
      if (!res.ok) return [];
      const list = (await res.json()) as unknown;
      return Array.isArray(list) ? (list as SSOProviderPublic[]) : [];
    },
    retry: false,
  });

  const loginFields = React.useMemo<FormFieldConfig<LoginValues>[]>(
    () => [
      {
        name: "email",
        label: "Email",
        type: "email",
        placeholder: "m@example.com",
        required: true,
        validation: {
          required: "Email is required.",
          email: "Please enter a valid email address.",
        },
      },
      {
        name: "password",
        label: "Password",
        type: "password",
        required: true,
        validation: {
          required: "Password is required.",
        },
        labelAction: (
          <button
            type="button"
            onClick={() =>
              toast.info(
                "Password reset is managed by your workspace administrator.",
              )
            }
            className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline cursor-pointer"
          >
            Forgot your password?
          </button>
        ),
      },
      {
        name: "rememberMe",
        label: "Keep me signed in on this device",
        type: "checkbox",
      },
    ],
    [],
  );

  if (mfaRequired) {
    return (
      <form
        className={className ? `space-y-4 ${className}` : "space-y-4"}
        onSubmit={async (e) => {
          e.preventDefault();
          setMfaSubmitting(true);
          try {
            await verifyMfa(mfaCode.trim(), "totp");
          } catch (err) {
            toast.error(
              err instanceof Error ? err.message : "Invalid verification code",
            );
          } finally {
            setMfaSubmitting(false);
          }
        }}
      >
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-bold text-foreground">
            Two-Factor Verification
          </h1>
          <p className="text-sm text-balance text-muted-foreground">
            Enter the 6-digit code from your authenticator app
          </p>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Verification Code</Label>
          <Input
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            placeholder="000000"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={8}
            className="text-center font-mono tracking-widest"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Button
            type="submit"
            disabled={mfaSubmitting || mfaCode.trim().length < 6}
          >
            {mfaSubmitting ? "Verifying..." : "Verify Code"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setMfaRequired(false);
              setMfaCode("");
            }}
          >
            Back to Password Login
          </Button>
        </div>
      </form>
    );
  }

  return (
    <FormEngine<any, LoginValues>
      fields={loginFields}
      defaultValues={{ email: "", password: "", rememberMe: false }}
      view="plain"
      orientation="vertical"
      density="compact"
      syncWithUrl={false}
      showRequiredIndicator={false}
      className={className}
      onSubmit={async ({ data }) => {
        const res = await login(data.email, data.password);
        if (res.mfaRequired) {
          setMfaRequired(true);
        }
      }}
      header={
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-bold text-foreground">
            Login to your account
          </h1>
          <p className="text-sm text-balance text-muted-foreground">
            Enter your email below to login to your account
          </p>
        </div>
      }
      footer={({ isSubmitting }) => (
        <div className="flex flex-col gap-6">
          <Field>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Logging in..." : "Login"}
            </Button>
          </Field>
          <FieldSeparator>Or continue with</FieldSeparator>
          <Field>
            {ssoProviders.length > 0 ? (
              <div className="flex flex-col gap-2">
                {ssoProviders.map((p) => (
                  <Button
                    key={p.id}
                    variant="outline"
                    type="button"
                    onClick={() => {
                      window.location.href = `/api/auth/sso/${encodeURIComponent(p.id)}/login`;
                    }}
                  >
                    <CompanyIcon
                      name={p.kind === "github" ? "github" : "google"}
                      size={16}
                    />
                    <span>Continue with {p.name}</span>
                  </Button>
                ))}
              </div>
            ) : (
              <Button
                variant="outline"
                type="button"
                onClick={() =>
                  toast.info(
                    "No SSO provider enabled yet — configure one under Settings → Auth Providers.",
                  )
                }
              >
                <CompanyIcon name="github" size={16} />
                Login with SSO
              </Button>
            )}
            <FieldDescription className="text-center">
              Don&apos;t have an account?{" "}
              <Link
                to="/signup"
                className="text-foreground underline underline-offset-4 hover:text-primary"
              >
                Sign up
              </Link>
            </FieldDescription>
          </Field>
        </div>
      )}
    />
  );
}
