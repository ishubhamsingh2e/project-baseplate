import * as React from "react";
import {
  Alert,
  AlertDescription,
  AppIcon,
  Badge,
  Button,
  Input,
  toast,
} from "@platform/ui";
import { ShieldCheck, Trash, UploadSimple } from "@phosphor-icons/react";
import { buildAuthHeaders } from "../../lib/user-presence";

export function ProfileAvatarControl({
  avatarUrl,
  initials,
  displayName,
  onUpdated,
}: {
  avatarUrl?: string;
  initials: string;
  displayName: string;
  onUpdated: () => Promise<void>;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/auth/me/avatar", {
        method: "POST",
        credentials: "include",
        headers: buildAuthHeaders(false),
        body: formData,
      });
      if (!res.ok) {
        const msg = (await res.text()).trim();
        throw new Error(msg || `Failed to upload profile image (${res.status})`);
      }
      await onUpdated();
      toast.success("Profile picture updated");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to upload profile image",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/auth/me/avatar", {
        method: "DELETE",
        credentials: "include",
        headers: buildAuthHeaders(false),
      });
      if (!res.ok) {
        const msg = (await res.text()).trim();
        throw new Error(msg || `Failed to upload profile image (${res.status})`);
      }
      await onUpdated();
      toast.success("Profile picture removed");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to remove profile image",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-primary/10 text-base font-semibold text-primary">
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={displayName}
            className="size-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => void handleFileChange(e)}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="gap-1.5"
          >
            <AppIcon icon={UploadSimple} size="sm" color="inherit" />
            <span>{avatarUrl ? "Change Photo" : "Upload Photo"}</span>
          </Button>
          {avatarUrl && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => void handleRemove()}
              className="gap-1.5 text-destructive hover:text-destructive"
            >
              <AppIcon icon={Trash} size="sm" color="danger" />
              <span>Remove</span>
            </Button>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground">
          JPEG, PNG, WebP, or GIF up to 5 MB.
        </p>
      </div>
    </div>
  );
}

export function UpdateEmailButton({
  onSubmitEmail,
}: {
  onSubmitEmail: () => Promise<void>;
}) {
  const [busy, setBusy] = React.useState(false);

  const handleClick = async () => {
    setBusy(true);
    try {
      await onSubmitEmail();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update email",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      type="button"
      size="sm"
      disabled={busy}
      onClick={() => void handleClick()}
    >
      {busy ? "Updating..." : "Update Email"}
    </Button>
  );
}

export function UpdatePasswordButton({
  onSubmitPassword,
}: {
  onSubmitPassword: () => Promise<void>;
}) {
  const [busy, setBusy] = React.useState(false);

  const handleClick = async () => {
    setBusy(true);
    try {
      await onSubmitPassword();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update password",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      type="button"
      size="sm"
      disabled={busy}
      onClick={() => void handleClick()}
    >
      {busy ? "Updating..." : "Change Password"}
    </Button>
  );
}

export function TotpMfaSection({
  mfaEnabled,
  mfaRequired,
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
  mfaRequired: boolean;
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
      {mfaRequired && !mfaEnabled && (
        <Alert>
          <AppIcon icon={ShieldCheck} size="md" color="default" />
          <AlertDescription className="text-xs">
            Two-factor authentication is required by your administrator. Enroll
            an authenticator app to continue accessing the workspace.
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={mfaEnabled ? "default" : "secondary"}>
          {mfaEnabled ? "Enabled" : "Not Enabled"}
        </Badge>
        {mfaRequired && (
          <Badge variant="outline" className="text-[11px]">
            Enforced by administrator
          </Badge>
        )}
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

      {mfaEnabled && !mfaRequired && (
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
