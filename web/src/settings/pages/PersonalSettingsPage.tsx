import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  Button,
  FormEngine,
  Input,
  StickyActionBar,
  cn,
  setFavicon,
  toast,
  type FormFieldset,
} from "@platform/ui";
import { getCSRFCookie, useAuth } from "@platform/web-sdk";
import { themeConfig } from "@theme-config";

type ThemeMode = "light" | "dark" | "system";

interface PersonalValues {
  email: string;
  userType: string;
  tenantId: string;
  theme: ThemeMode;
}

function getStoredThemeMode(): ThemeMode {
  if (typeof window === "undefined") return "system";
  try {
    const stored = localStorage.getItem("baseplate_theme");
    if (stored === "light" || stored === "dark" || stored === "system") {
      return stored;
    }
  } catch {
    // ignore
  }
  return "system";
}

function resolveIsDark(mode: ThemeMode): boolean {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

function ThemePreviewCard({ mode }: { mode: ThemeMode }) {
  if (mode === "light") {
    return (
      <div className="flex h-full w-full flex-col justify-between bg-[#fafafa] p-2.5">
        <div className="space-y-1.5">
          <div className="h-2 w-9 rounded-full bg-[#d4d4d8]" />
          <div className="h-2 w-14 rounded-full bg-[#e4e4e7]" />
        </div>
        <div className="h-3.5 w-7 rounded bg-[#d4d4d8]" />
      </div>
    );
  }

  if (mode === "dark") {
    return (
      <div className="flex h-full w-full flex-col justify-between bg-[#222328] p-2.5">
        <div className="space-y-1.5">
          <div className="h-2 w-9 rounded-full bg-[#454752]" />
          <div className="h-2 w-14 rounded-full bg-[#353740]" />
        </div>
        <div className="h-3.5 w-7 rounded bg-[#454752]" />
      </div>
    );
  }

  return (
    <div className="grid h-full w-full grid-cols-2">
      <div className="flex h-full flex-col justify-between overflow-hidden bg-[#fafafa] py-2.5 pl-2.5">
        <div className="space-y-1.5">
          <div className="h-2 w-9 rounded-full bg-[#d4d4d8]" />
          <div className="h-2 w-14 rounded-full bg-[#e4e4e7]" />
        </div>
        <div className="h-3.5 w-7 rounded bg-[#d4d4d8]" />
      </div>
      <div className="flex h-full flex-col justify-between overflow-hidden bg-[#222328] py-2.5 pl-2.5">
        <div className="space-y-1.5">
          <div className="h-2 w-9 rounded-full bg-[#454752]" />
          <div className="h-2 w-14 rounded-full bg-[#353740]" />
        </div>
        <div className="h-3.5 w-7 rounded bg-[#454752]" />
      </div>
    </div>
  );
}

function buildAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const csrf = getCSRFCookie();
  if (csrf) headers["X-CSRF-Token"] = csrf;
  return headers;
}

function TotpMfaSection({
  mfaEnabled,
  enrollSecret,
  enrollUrl,
  mfaCode,
  setMfaCode,
  mfaBusy,
  onBeginEnroll,
  onConfirmEnroll,
  onCancelEnroll,
  onDisableTOTP,
}: {
  mfaEnabled: boolean;
  enrollSecret: string | null;
  enrollUrl: string | null;
  mfaCode: string;
  setMfaCode: (code: string) => void;
  mfaBusy: boolean;
  onBeginEnroll: () => void;
  onConfirmEnroll: () => void;
  onCancelEnroll: () => void;
  onDisableTOTP: () => void;
}) {
  return (
    <div className="space-y-3 max-w-md">
      <div className="flex items-center gap-2">
        <Badge variant={mfaEnabled ? "default" : "secondary"}>
          {mfaEnabled ? "Enabled" : "Not Enabled"}
        </Badge>
        {!mfaEnabled && !enrollSecret && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={mfaBusy}
            onClick={onBeginEnroll}
          >
            Enable TOTP
          </Button>
        )}
      </div>

      {enrollSecret && (
        <div className="space-y-2 rounded-md border border-border bg-muted/20 p-3 text-xs">
          <div className="font-medium">
            Add this secret to your authenticator app:
          </div>
          <code className="block break-all rounded bg-background px-2 py-1 font-mono text-[11px]">
            {enrollSecret}
          </code>
          {enrollUrl && (
            <div className="break-all text-[11px] text-muted-foreground">
              URI: {enrollUrl}
            </div>
          )}
          <div className="flex items-center gap-2 pt-1">
            <Input
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              placeholder="6-digit code"
              maxLength={8}
              className="h-8 w-36 font-mono text-xs"
            />
            <Button
              type="button"
              size="sm"
              disabled={mfaBusy || mfaCode.trim().length < 6}
              onClick={onConfirmEnroll}
            >
              Confirm
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onCancelEnroll}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {mfaEnabled && (
        <div className="flex items-center gap-2">
          <Input
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            placeholder="Current 6-digit code"
            maxLength={8}
            className="h-8 w-40 font-mono text-xs"
          />
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={mfaBusy || mfaCode.trim().length < 6}
            onClick={onDisableTOTP}
          >
            Disable TOTP
          </Button>
        </div>
      )}
    </div>
  );
}

function ThemeModeSelector({
  themeMode,
  onSelectTheme,
}: {
  themeMode: ThemeMode;
  onSelectTheme: (mode: ThemeMode) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Color Theme"
      className="grid w-full max-w-md grid-cols-3 gap-3"
    >
      {THEME_OPTIONS.map((option) => {
        const isSelected = themeMode === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onSelectTheme(option.value)}
            className="group flex flex-col items-start gap-1.5 text-left outline-none cursor-pointer"
          >
            <div
              className={cn(
                "h-20 w-full overflow-hidden rounded-lg transition-all",
                "group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-background",
                isSelected
                  ? "border-2 border-foreground shadow-xs"
                  : "border border-border hover:border-foreground/40",
              )}
            >
              <ThemePreviewCard mode={option.value} />
            </div>
            <span
              className={cn(
                "text-xs transition-colors",
                isSelected
                  ? "font-medium text-foreground"
                  : "font-normal text-muted-foreground group-hover:text-foreground",
              )}
            >
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function PersonalSettingsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [themeMode, setThemeMode] = React.useState<ThemeMode>(getStoredThemeMode);
  const [enrollSecret, setEnrollSecret] = React.useState<string | null>(null);
  const [enrollUrl, setEnrollUrl] = React.useState<string | null>(null);
  const [mfaCode, setMfaCode] = React.useState("");
  const [mfaBusy, setMfaBusy] = React.useState(false);

  const { data: mfaStatus } = useQuery({
    queryKey: ["auth", "mfa", "totpStatus"],
    queryFn: async () => {
      const res = await fetch("/api/auth/mfa/totp/status", {
        credentials: "include",
      });
      if (!res.ok) return { enabled: false };
      return (await res.json()) as { enabled?: boolean };
    },
    retry: false,
  });
  const mfaEnabled = Boolean(mfaStatus?.enabled);

  const handleBeginEnroll = React.useCallback(async () => {
    setMfaBusy(true);
    try {
      const res = await fetch("/api/auth/mfa/totp/enroll", {
        method: "POST",
        credentials: "include",
        headers: buildAuthHeaders(),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as {
        secret: string;
        otpauthUrl: string;
      };
      setEnrollSecret(data.secret);
      setEnrollUrl(data.otpauthUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to start TOTP setup");
    } finally {
      setMfaBusy(false);
    }
  }, []);

  const handleConfirmEnroll = React.useCallback(async () => {
    setMfaBusy(true);
    try {
      const res = await fetch("/api/auth/mfa/totp/confirm", {
        method: "POST",
        credentials: "include",
        headers: buildAuthHeaders(),
        body: JSON.stringify({ code: mfaCode.trim() }),
      });
      if (!res.ok) throw new Error(await res.text());
      qc.setQueryData(["auth", "mfa", "totpStatus"], { enabled: true });
      setEnrollSecret(null);
      setEnrollUrl(null);
      setMfaCode("");
      toast.success("Two-factor authentication enabled");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid TOTP code");
    } finally {
      setMfaBusy(false);
    }
  }, [mfaCode, qc]);

  const handleDisableTOTP = React.useCallback(async () => {
    setMfaBusy(true);
    try {
      const res = await fetch("/api/auth/mfa/totp/disable", {
        method: "POST",
        credentials: "include",
        headers: buildAuthHeaders(),
        body: JSON.stringify({ code: mfaCode.trim() }),
      });
      if (!res.ok) throw new Error(await res.text());
      qc.setQueryData(["auth", "mfa", "totpStatus"], { enabled: false });
      setMfaCode("");
      toast.success("Two-factor authentication disabled");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to disable TOTP");
    } finally {
      setMfaBusy(false);
    }
  }, [mfaCode, qc]);

  const selectTheme = React.useCallback((nextMode: ThemeMode) => {
    setThemeMode(nextMode);
    const nextDark = resolveIsDark(nextMode);
    document.documentElement.classList.toggle("dark", nextDark);
    document.documentElement.style.colorScheme = nextDark ? "dark" : "light";
    const meta = document.getElementById("app-theme-color");
    if (meta) {
      meta.setAttribute("content", nextDark ? "#09090b" : "#ffffff");
    }
    try {
      localStorage.setItem("baseplate_theme", nextMode);
    } catch {
      // ignore
    }
    setFavicon(nextDark);
  }, []);

  React.useEffect(() => {
    const syncFromStorage = () => {
      setThemeMode(getStoredThemeMode());
    };
    const observer = new MutationObserver(syncFromStorage);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    window.addEventListener("storage", syncFromStorage);
    return () => {
      observer.disconnect();
      window.removeEventListener("storage", syncFromStorage);
    };
  }, []);

  const fieldsets = React.useMemo<FormFieldset<PersonalValues>[]>(
    () => [
      {
        id: "account",
        title: "Account Profile",
        description: "Your signed-in identity and active workspace.",
        fields: [
          {
            name: "email",
            label: "Email",
            type: "readonly",
          },
          {
            name: "userType",
            label: "Account Type",
            type: "readonly",
          },
          {
            name: "tenantId",
            label: "Tenant ID",
            type: "readonly",
          },
        ],
      },
      {
        id: "security-mfa",
        title: "Two-Factor Authentication (TOTP)",
        description:
          "Protect your account with an authenticator app verification code.",
        fields: [
          {
            name: "userType",
            label: "MFA Status",
            type: "custom",
            render: () => (
              <TotpMfaSection
                mfaEnabled={mfaEnabled}
                enrollSecret={enrollSecret}
                enrollUrl={enrollUrl}
                mfaCode={mfaCode}
                setMfaCode={setMfaCode}
                mfaBusy={mfaBusy}
                onBeginEnroll={handleBeginEnroll}
                onConfirmEnroll={handleConfirmEnroll}
                onCancelEnroll={() => {
                  setEnrollSecret(null);
                  setEnrollUrl(null);
                  setMfaCode("");
                }}
                onDisableTOTP={handleDisableTOTP}
              />
            ),
          },
        ],
      },
      {
        id: "appearance",
        title: "Appearance",
        description: `Customize how ${themeConfig.appName} looks on this device.`,
        fields: [
          {
            name: "theme",
            label: "Color Theme",
            type: "custom",
            render: () => (
              <ThemeModeSelector
                themeMode={themeMode}
                onSelectTheme={selectTheme}
              />
            ),
          },
        ],
      },
    ],
    [
      themeMode,
      selectTheme,
      mfaEnabled,
      enrollSecret,
      enrollUrl,
      mfaCode,
      mfaBusy,
      handleBeginEnroll,
      handleConfirmEnroll,
      handleDisableTOTP,
    ],
  );

  return (
    <FormEngine<any, PersonalValues>
      fieldsets={fieldsets}
      defaultValues={{
        email: user?.email ?? "",
        userType: user?.userType ?? "staff",
        tenantId: user?.tenantId ?? "",
        theme: themeMode,
      }}
      view="master"
      columns={1}
      density="relaxed"
      syncWithUrl={false}
      header={
        <StickyActionBar
          title="Personal & Preferences"
          subtitle="Account identity and local workspace appearance"
        />
      }
      onSubmit={() => {}}
    />
  );
}
