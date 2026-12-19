import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  FormEngine,
  StickyActionBar,
  cn,
  setFavicon,
  toast,
  type FormFieldset,
} from "@platform/ui";
import { useAuth, type UserPresenceStatus } from "@platform/web-sdk";
import { themeConfig } from "@theme-config";
import {
  USER_PRESENCE_OPTIONS,
  buildAuthHeaders,
  updateUserProfile,
} from "../../lib/user-presence";
import {
  ProfileAvatarControl,
  TotpMfaSection,
  UpdateEmailButton,
  UpdatePasswordButton,
} from "../components/PersonalSecurityForms";

type ThemeMode = "light" | "dark" | "system";

interface PersonalValues {
  displayName: string;
  presenceStatus: UserPresenceStatus;
  email: string;
  userType: string;
  tenantId: string;
  newEmail: string;
  emailCurrentPassword: string;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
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

function useTotpActions(
  mfaRequired: boolean,
  refresh: () => Promise<void>,
) {
  const qc = useQueryClient();
  const [enrollSecret, setEnrollSecret] = React.useState<string | null>(null);
  const [enrollUrl, setEnrollUrl] = React.useState<string | null>(null);
  const [mfaCode, setMfaCode] = React.useState("");
  const [mfaBusy, setMfaBusy] = React.useState(false);

  const handleBeginEnroll = React.useCallback(async () => {
    setMfaBusy(true);
    try {
      const res = await fetch("/api/auth/mfa/totp/enroll", {
        method: "POST",
        credentials: "include",
        headers: buildAuthHeaders(true),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = (await res.json()) as {
        secret: string;
        otpauthUrl: string;
      };
      setEnrollSecret(data.secret);
      setEnrollUrl(data.otpauthUrl);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to start TOTP setup",
      );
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
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ code: mfaCode.trim() }),
      });
      if (!res.ok) throw new Error(await res.text());
      qc.setQueryData(["auth", "mfa", "totpStatus"], {
        enabled: true,
        required: mfaRequired,
      });
      await refresh();
      setEnrollSecret(null);
      setEnrollUrl(null);
      setMfaCode("");
      toast.success("Two-factor authentication enabled");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid TOTP code");
    } finally {
      setMfaBusy(false);
    }
  }, [mfaCode, mfaRequired, qc, refresh]);

  const handleDisableTOTP = React.useCallback(async () => {
    setMfaBusy(true);
    try {
      const res = await fetch("/api/auth/mfa/totp/disable", {
        method: "POST",
        credentials: "include",
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ code: mfaCode.trim() }),
      });
      if (!res.ok) throw new Error(await res.text());
      qc.setQueryData(["auth", "mfa", "totpStatus"], {
        enabled: false,
        required: mfaRequired,
      });
      await refresh();
      setMfaCode("");
      toast.success("Two-factor authentication disabled");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to disable TOTP",
      );
    } finally {
      setMfaBusy(false);
    }
  }, [mfaCode, mfaRequired, qc, refresh]);

  return {
    enrollSecret,
    enrollUrl,
    mfaCode,
    setMfaCode,
    mfaBusy,
    handleBeginEnroll,
    handleConfirmEnroll,
    handleDisableTOTP,
    cancelEnroll: () => {
      setEnrollSecret(null);
      setEnrollUrl(null);
      setMfaCode("");
    },
  };
}

function buildPersonalFieldsets({
  avatarUrl,
  initials,
  resolvedDisplayName,
  refresh,
  themeMode,
  selectTheme,
  mfaEnabled,
  mfaRequired,
  totp,
}: {
  avatarUrl?: string;
  initials: string;
  resolvedDisplayName: string;
  refresh: () => Promise<void>;
  themeMode: ThemeMode;
  selectTheme: (mode: ThemeMode) => void;
  mfaEnabled: boolean;
  mfaRequired: boolean;
  totp: ReturnType<typeof useTotpActions>;
}): FormFieldset<PersonalValues>[] {
  return [
      {
        id: "account",
        title: "Profile & Presence",
        description:
          "Manage your profile photo, display name, and availability status.",
        fields: [
          {
            name: "email",
            label: "Profile Photo",
            type: "custom",
            render: () => (
              <ProfileAvatarControl
                avatarUrl={avatarUrl}
                initials={initials}
                displayName={resolvedDisplayName}
                onUpdated={refresh}
              />
            ),
          },
          {
            name: "displayName",
            label: "Display Name",
            type: "text",
            placeholder: "Your name",
          },
          {
            name: "presenceStatus",
            label: "Availability Status",
            type: "select",
            options: USER_PRESENCE_OPTIONS.map((opt) => ({
              label: opt.label,
              value: opt.value,
            })),
          },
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
          {
            name: "displayName",
            label: "",
            type: "custom",
            render: ({ form }) => (
              <Button
                type="button"
                size="sm"
                onClick={async () => {
                  const vals = form.getValues();
                  try {
                    await updateUserProfile({
                      displayName: vals.displayName.trim(),
                      presenceStatus: vals.presenceStatus,
                    });
                    await refresh();
                    toast.success("Profile updated");
                  } catch (err) {
                    toast.error(
                      err instanceof Error
                        ? err.message
                        : "Failed to update profile",
                    );
                  }
                }}
              >
                Save Profile
              </Button>
            ),
          },
        ],
      },
      {
        id: "email-update",
        title: "Change Email",
        description:
          "Update your login email address. Requires your current password.",
        fields: [
          {
            name: "newEmail",
            label: "New Email Address",
            type: "email",
            placeholder: "you@example.com",
          },
          {
            name: "emailCurrentPassword",
            label: "Current Password",
            type: "password",
          },
          {
            name: "newEmail",
            label: "",
            type: "custom",
            render: ({ form }) => (
              <UpdateEmailButton
                onSubmitEmail={async () => {
                  const vals = form.getValues();
                  const nextEmail = vals.newEmail.trim();
                  if (!nextEmail || !nextEmail.includes("@")) {
                    throw new Error("Please enter a valid email address.");
                  }
                  if (!vals.emailCurrentPassword) {
                    throw new Error("Current password is required.");
                  }
                  const res = await fetch("/api/auth/me/email", {
                    method: "PUT",
                    credentials: "include",
                    headers: buildAuthHeaders(true),
                    body: JSON.stringify({
                      email: nextEmail,
                      currentPassword: vals.emailCurrentPassword,
                    }),
                  });
                  if (!res.ok) {
                    throw new Error(
                      (await res.text()).trim() || "Failed to update email",
                    );
                  }
                  form.setValue("emailCurrentPassword", "");
                  await refresh();
                  toast.success("Email address updated");
                }}
              />
            ),
          },
        ],
      },
      {
        id: "password-update",
        title: "Change Password",
        description:
          "Update your password using your current password and workspace policy requirements.",
        fields: [
          {
            name: "currentPassword",
            label: "Current Password",
            type: "password",
          },
          {
            name: "newPassword",
            label: "New Password",
            type: "password",
            showStrengthMeter: true,
          },
          {
            name: "confirmPassword",
            label: "Confirm New Password",
            type: "password",
          },
          {
            name: "newPassword",
            label: "",
            type: "custom",
            render: ({ form }) => (
              <UpdatePasswordButton
                onSubmitPassword={async () => {
                  const vals = form.getValues();
                  if (!vals.currentPassword) {
                    throw new Error("Current password is required.");
                  }
                  if (!vals.newPassword || vals.newPassword.length < 8) {
                    throw new Error(
                      "New password must be at least 8 characters.",
                    );
                  }
                  if (vals.newPassword !== vals.confirmPassword) {
                    throw new Error("New passwords do not match.");
                  }
                  const res = await fetch("/api/auth/me/password", {
                    method: "PUT",
                    credentials: "include",
                    headers: buildAuthHeaders(true),
                    body: JSON.stringify({
                      currentPassword: vals.currentPassword,
                      newPassword: vals.newPassword,
                    }),
                  });
                  if (!res.ok) {
                    throw new Error(
                      (await res.text()).trim() || "Failed to update password",
                    );
                  }
                  form.setValue("currentPassword", "");
                  form.setValue("newPassword", "");
                  form.setValue("confirmPassword", "");
                  toast.success("Password updated");
                }}
              />
            ),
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
                mfaRequired={mfaRequired}
                enrollSecret={totp.enrollSecret}
                enrollUrl={totp.enrollUrl}
                mfaCode={totp.mfaCode}
                setMfaCode={totp.setMfaCode}
                mfaBusy={totp.mfaBusy}
                onBeginEnroll={totp.handleBeginEnroll}
                onConfirmEnroll={totp.handleConfirmEnroll}
                onCancelEnroll={totp.cancelEnroll}
                onDisableTOTP={totp.handleDisableTOTP}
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
  ];
}

export function PersonalSettingsPage() {
  const { user, refresh } = useAuth();
  const [themeMode, setThemeMode] = React.useState<ThemeMode>(getStoredThemeMode);

  const { data: mfaStatus } = useQuery({
    queryKey: ["auth", "mfa", "totpStatus"],
    queryFn: async () => {
      const res = await fetch("/api/auth/mfa/totp/status", {
        credentials: "include",
      });
      if (!res.ok) return { enabled: false, required: false };
      return (await res.json()) as { enabled?: boolean; required?: boolean };
    },
    retry: false,
  });
  const mfaEnabled = Boolean(mfaStatus?.enabled ?? user?.totpEnabled);
  const mfaRequired = Boolean(mfaStatus?.required ?? user?.requireMfa);
  const totp = useTotpActions(mfaRequired, refresh);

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

  const resolvedDisplayName =
    user?.displayName?.trim() || user?.email?.split("@")[0] || "Account";
  const initials = resolvedDisplayName.slice(0, 2).toUpperCase();

  const fieldsets = React.useMemo(
    () =>
      buildPersonalFieldsets({
        avatarUrl: user?.avatarUrl,
        initials,
        resolvedDisplayName,
        refresh,
        themeMode,
        selectTheme,
        mfaEnabled,
        mfaRequired,
        totp,
      }),
    [
      user?.avatarUrl,
      initials,
      resolvedDisplayName,
      refresh,
      themeMode,
      selectTheme,
      mfaEnabled,
      mfaRequired,
      totp,
    ],
  );

  return (
    <FormEngine<any, PersonalValues>
      fieldsets={fieldsets}
      defaultValues={{
        displayName: user?.displayName ?? "",
        presenceStatus: user?.presenceStatus ?? "online",
        email: user?.email ?? "",
        userType: user?.userType ?? "staff",
        tenantId: user?.tenantId ?? "",
        newEmail: user?.email ?? "",
        emailCurrentPassword: "",
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
        theme: themeMode,
      }}
      view="master"
      columns={1}
      density="relaxed"
      syncWithUrl={false}
      header={
        <StickyActionBar
          title="Personal & Preferences"
          subtitle="Profile, security credentials, two-factor authentication, and workspace appearance"
        />
      }
      onSubmit={() => {}}
    />
  );
}
