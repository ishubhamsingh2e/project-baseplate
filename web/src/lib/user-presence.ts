import { getCSRFCookie, type UserPresenceStatus } from "@platform/web-sdk";

export interface PresenceOption {
  value: UserPresenceStatus;
  label: string;
  dotClass: string;
}

export const USER_PRESENCE_OPTIONS: PresenceOption[] = [
  { value: "online", label: "Online", dotClass: "bg-emerald-500" },
  { value: "busy", label: "Busy", dotClass: "bg-rose-500" },
  { value: "away", label: "Away", dotClass: "bg-amber-500" },
  { value: "dnd", label: "Do Not Disturb", dotClass: "bg-red-600" },
  { value: "offline", label: "Offline", dotClass: "bg-muted-foreground/60" },
];

export function getPresenceOption(
  status?: UserPresenceStatus | string,
): PresenceOption {
  return (
    USER_PRESENCE_OPTIONS.find((opt) => opt.value === status) ??
    USER_PRESENCE_OPTIONS[0]
  );
}

export function buildAuthHeaders(isJson = true): Record<string, string> {
  const headers: Record<string, string> = {};
  if (isJson) {
    headers["Content-Type"] = "application/json";
  }
  const csrf = getCSRFCookie();
  if (csrf) {
    headers["X-CSRF-Token"] = csrf;
  }
  return headers;
}

export async function updateUserProfile(payload: {
  displayName?: string;
  presenceStatus?: UserPresenceStatus;
}): Promise<{ displayName: string; presenceStatus: UserPresenceStatus }> {
  const res = await fetch("/api/auth/me/profile", {
    method: "PUT",
    credentials: "include",
    headers: buildAuthHeaders(true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const msg = (await res.text()).trim();
    throw new Error(msg || `Failed to update profile (${res.status})`);
  }
  return (await res.json()) as {
    displayName: string;
    presenceStatus: UserPresenceStatus;
  };
}
