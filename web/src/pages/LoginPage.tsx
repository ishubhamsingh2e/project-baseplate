import { Link, Navigate, useLocation } from "react-router";
import { PlatformIcon } from "@platform/ui";
import { useAuth } from "@platform/web-sdk";
import { themeConfig } from "@theme-config";
import { LoginForm } from "../components/login-form";
import { SignupForm } from "../components/signup-form";
import { usePublicAuthPolicy } from "../lib/auth-policy";

export function LoginPage({ mode = "login" }: { mode?: "login" | "signup" }) {
  const { loading, user } = useAuth();
  const { data: authPolicy, isLoading: policyLoading } = usePublicAuthPolicy();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || "/";

  if (loading || (mode === "signup" && policyLoading)) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
        Loading {themeConfig.appName}...
      </div>
    );
  }

  if (user) {
    return <Navigate to={from} replace />;
  }

  if (mode === "signup" && !authPolicy?.allowSelfSignup) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="grid min-h-dvh bg-background text-foreground pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex justify-center gap-2 md:justify-start">
          <Link
            to="/"
            className="flex items-center gap-2 font-medium text-foreground"
          >
            <PlatformIcon className="size-6 rounded-md" />
            {themeConfig.appName}
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-xs">
            {mode === "login" ? <LoginForm /> : <SignupForm />}
          </div>
        </div>
      </div>
      <div className="relative hidden border-border bg-muted lg:block m-2 rounded-lg" />
    </div>
  );
}

export default LoginPage;
