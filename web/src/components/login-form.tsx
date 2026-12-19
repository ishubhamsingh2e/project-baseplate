import * as React from "react";
import { Link, useLocation } from "react-router";
import {
  Button,
  Field,
  FieldDescription,
  FormEngine,
  toast,
  type FormFieldConfig,
} from "@platform/ui";
import { useAuth } from "@platform/web-sdk";
import { usePublicAuthPolicy } from "../lib/auth-policy";
import { SSOProviderButtons } from "./sso-providers";

interface LoginValues {
  email: string;
  password: string;
  rememberMe: boolean;
}

interface MfaValues {
  code: string;
}

export function LoginForm({ className }: { className?: string }) {
  const { login, verifyMfa } = useAuth();
  const { data: authPolicy } = usePublicAuthPolicy();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || "/";
  const [mfaRequired, setMfaRequired] = React.useState(false);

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

  const mfaFields = React.useMemo<FormFieldConfig<MfaValues>[]>(
    () => [
      {
        name: "code",
        label: "Verification Code",
        type: "text",
        placeholder: "000000",
        maxLength: 8,
        required: true,
        className: "text-center font-mono tracking-widest",
        validation: {
          required: "Verification code is required.",
          minLength: { value: 6, message: "Enter the 6-digit code." },
        },
      },
    ],
    [],
  );

  if (mfaRequired) {
    return (
      <FormEngine<any, MfaValues>
        fields={mfaFields}
        defaultValues={{ code: "" }}
        view="plain"
        orientation="vertical"
        density="compact"
        syncWithUrl={false}
        showRequiredIndicator={false}
        className={className}
        onSubmit={async ({ data }) => {
          await verifyMfa(data.code.trim(), "totp");
        }}
        header={
          <div className="flex flex-col items-center gap-1 text-center">
            <h1 className="text-2xl font-bold text-foreground">
              Two-Factor Verification
            </h1>
            <p className="text-sm text-balance text-muted-foreground">
              Enter the 6-digit code from your authenticator app
            </p>
          </div>
        }
        footer={({ isSubmitting }) => (
          <div className="flex flex-col gap-2">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Verifying..." : "Verify Code"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setMfaRequired(false)}
            >
              Back to Password Login
            </Button>
          </div>
        )}
      />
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
          <SSOProviderButtons redirectTo={redirectTo} />
          {authPolicy?.allowSelfSignup && (
            <FieldDescription className="text-center">
              Don&apos;t have an account?{" "}
              <Link
                to="/signup"
                className="text-foreground underline underline-offset-4 hover:text-primary"
              >
                Sign up
              </Link>
            </FieldDescription>
          )}
        </div>
      )}
    />
  );
}
