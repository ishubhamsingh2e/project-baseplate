import * as React from "react";
import {
  AppIcon,
  Button,
  DockedSidePanel,
  DockedSidePanelBody,
  DockedSidePanelDescription,
  DockedSidePanelFooter,
  DockedSidePanelHeader,
  DockedSidePanelTitle,
  FormEngine,
  toast,
  type FormEngineHandle,
  type FormFieldConfig,
} from "@platform/ui";
import { Check, Copy } from "@phosphor-icons/react";
import type { AuthProvider } from "../api";
import { PROTOCOL_OPTIONS, PROVIDER_KIND_OPTIONS } from "./auth-provider-options";

type AuthProviderFormValues = AuthProvider & {
  callbackUrl?: string;
};

function buildAuthProviderFields({
  canWrite,
  isPreset,
  isNew,
  setupHint,
  callbackUrl,
  copied,
  onCopyCallback,
  roleOptions,
}: {
  canWrite: boolean;
  isPreset: boolean;
  isNew: boolean;
  setupHint?: string;
  callbackUrl: string;
  copied: boolean;
  onCopyCallback: () => void;
  roleOptions: { label: string; value: string }[];
}): FormFieldConfig<AuthProviderFormValues>[] {
  return [
    ...(!isNew && callbackUrl
      ? [
          {
            name: "callbackUrl" as const,
            label: "Callback / Redirect URL",
            type: "readonly" as const,
            excludeFromSubmit: true,
            helpText: setupHint,
            className: "font-mono text-[11px]",
            labelAction: (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={onCopyCallback}
                className="h-5 gap-1 px-1.5 text-[11px]"
              >
                <AppIcon icon={copied ? Check : Copy} size={12} color="muted" />
                <span>{copied ? "Copied" : "Copy"}</span>
              </Button>
            ),
          },
        ]
      : []),
    {
      name: "kind",
      label: "Provider Type",
      type: "select",
      options: PROVIDER_KIND_OPTIONS,
      disabled: !canWrite || isPreset,
      validation: { required: true },
    },
    {
      name: "name",
      label: "Display Name",
      type: "text",
      placeholder: "Corporate SSO",
      disabled: !canWrite,
      validation: { required: "Display name is required." },
    },
    {
      name: "protocol",
      label: "Protocol",
      type: "select",
      options: PROTOCOL_OPTIONS,
      disabled: !canWrite,
      validation: { required: true },
    },
    {
      name: "issuerUrl",
      label: "Issuer / Discovery URL",
      type: "url",
      placeholder: "https://accounts.google.com",
      disabled: !canWrite,
      visibleWhen: (v) => v.protocol !== "oauth2",
      validation: { required: "Issuer / Discovery URL is required for OIDC." },
    },
    {
      name: "authorizationUrl",
      label: "Authorization URL",
      type: "url",
      placeholder: "https://github.com/login/oauth/authorize",
      disabled: !canWrite,
      visibleWhen: (v) => v.protocol === "oauth2",
      validation: { required: "Authorization URL is required for OAuth2." },
    },
    {
      name: "tokenUrl",
      label: "Token URL",
      type: "url",
      placeholder: "https://github.com/login/oauth/access_token",
      disabled: !canWrite,
      visibleWhen: (v) => v.protocol === "oauth2",
      validation: { required: "Token URL is required for OAuth2." },
    },
    {
      name: "userinfoUrl",
      label: "Userinfo / Profile URL",
      type: "url",
      placeholder: "https://api.github.com/user",
      disabled: !canWrite,
      visibleWhen: (v) => v.protocol === "oauth2",
      validation: { required: "Userinfo URL is required for OAuth2." },
    },
    {
      name: "scopes",
      label: "Scopes",
      type: "text",
      placeholder: "openid email profile",
      disabled: !canWrite,
    },
    {
      name: "clientId",
      label: "Client ID",
      type: "text",
      disabled: !canWrite,
      validation: { required: "Client ID is required." },
    },
    {
      name: "clientSecret",
      label: "Client Secret",
      type: "password",
      placeholder: "Leave blank to keep existing secret",
      disabled: !canWrite,
    },
    {
      name: "autoProvision",
      label: "Auto-provision (JIT) new users",
      type: "switch",
      disabled: !canWrite,
    },
    {
      name: "defaultRoleId",
      label: "Default Role for JIT Users",
      type: "select",
      options: [{ label: "No default role (standard user)", value: "" }, ...roleOptions],
      disabled: !canWrite,
      visibleWhen: (v) => Boolean(v.autoProvision),
    },
  ];
}

function AuthProviderPanelFooter({
  editing,
  isNew,
  canWrite,
  isPending,
  isTesting,
  onTest,
  onToggleEnabled,
  onSave,
}: {
  editing: AuthProvider;
  isNew: boolean;
  canWrite: boolean;
  isPending: boolean;
  isTesting: boolean;
  onTest: () => void;
  onToggleEnabled: () => void;
  onSave: () => void;
}) {
  const saveLabel = isPending
    ? "Saving..."
    : isNew || !editing.configured
      ? "Save"
      : "Update";

  return (
    <DockedSidePanelFooter className="flex items-center justify-between gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isTesting || isPending}
        onClick={onTest}
      >
        {isTesting ? "Testing..." : "Test"}
      </Button>
      {canWrite && (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending || isTesting}
            onClick={onToggleEnabled}
          >
            {editing.enabled ? "Disable" : "Enable"}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isPending || isTesting}
            onClick={onSave}
          >
            {saveLabel}
          </Button>
        </div>
      )}
    </DockedSidePanelFooter>
  );
}

export function AuthProviderSidePanel({
  editing,
  isNew,
  canWrite,
  roleOptions,
  isPending,
  isTesting,
  onClose,
  onSave,
  onTest,
}: {
  editing: AuthProvider | null;
  isNew: boolean;
  canWrite: boolean;
  roleOptions: { label: string; value: string }[];
  isPending: boolean;
  isTesting: boolean;
  onClose: () => void;
  onSave: (values: AuthProvider) => Promise<unknown>;
  onTest: (values: AuthProvider) => Promise<{ ok: boolean; message: string }>;
}) {
  const [copied, setCopied] = React.useState(false);
  const formRef = React.useRef<FormEngineHandle<AuthProviderFormValues>>(null);
  const submitEnabledRef = React.useRef<boolean | null>(null);

  const callbackUrl = React.useMemo(() => {
    if (!editing) return "";
    const slugOrId = editing.slug || editing.id || "provider";
    const path = editing.callbackPath || `/api/auth/sso/${slugOrId}/callback`;
    return typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
  }, [editing]);

  const handleCopyCallback = React.useCallback(async () => {
    if (!callbackUrl || typeof navigator === "undefined") return;
    await navigator.clipboard.writeText(callbackUrl);
    setCopied(true);
    toast.success("Callback URL copied to clipboard");
    window.setTimeout(() => setCopied(false), 1800);
  }, [callbackUrl]);

  const fields = React.useMemo(
    () =>
      buildAuthProviderFields({
        canWrite,
        isPreset: Boolean(editing?.isPreset),
        isNew,
        setupHint: editing?.setupHint,
        callbackUrl,
        copied,
        onCopyCallback: () => void handleCopyCallback(),
        roleOptions,
      }),
    [
      canWrite,
      editing?.isPreset,
      editing?.setupHint,
      isNew,
      callbackUrl,
      copied,
      handleCopyCallback,
      roleOptions,
    ],
  );

  const defaultValues = React.useMemo<AuthProviderFormValues | undefined>(
    () => (editing ? { ...editing, callbackUrl } : undefined),
    [editing, callbackUrl],
  );

  const handleTestClick = async () => {
    if (!editing) return;
    const currentValues = formRef.current?.form.getValues() ?? editing;
    const res = await onTest({
      ...editing,
      ...currentValues,
      id: editing.id,
      slug: editing.slug,
    });
    if (res.ok) {
      toast.success(res.message);
    } else {
      toast.error(res.message);
    }
  };

  const handleToggleEnabled = async () => {
    if (!editing || !canWrite) return;
    if (editing.enabled) {
      const currentValues = formRef.current?.form.getValues() ?? editing;
      await onSave({
        ...editing,
        ...currentValues,
        id: editing.id,
        slug: editing.slug,
        enabled: false,
      });
      return;
    }
    submitEnabledRef.current = true;
    formRef.current?.submit();
  };

  const handleSaveClick = () => {
    if (!editing || !canWrite) return;
    submitEnabledRef.current = editing.enabled;
    formRef.current?.submit();
  };

  return (
    <DockedSidePanel>
      <DockedSidePanelHeader onClose={onClose}>
        <DockedSidePanelTitle>
          {isNew ? "Add Custom Provider" : (editing?.name ?? "Provider")}
        </DockedSidePanelTitle>
        <DockedSidePanelDescription>
          OAuth 2.0 / OIDC credentials and provisioning policy
        </DockedSidePanelDescription>
      </DockedSidePanelHeader>
      <DockedSidePanelBody className="p-4">
        {editing && defaultValues && (
          <FormEngine<any, AuthProviderFormValues>
            key={editing.id || "new"}
            formRef={formRef}
            fields={fields}
            defaultValues={defaultValues}
            view="plain"
            orientation="vertical"
            density="compact"
            syncWithUrl={false}
            onSubmit={async ({ data: values }) => {
              if (!canWrite) return;
              const nextEnabled = submitEnabledRef.current ?? editing.enabled;
              submitEnabledRef.current = null;
              await onSave({
                ...editing,
                ...values,
                id: editing.id,
                slug: editing.slug,
                enabled: nextEnabled,
              });
            }}
          />
        )}
      </DockedSidePanelBody>
      {editing && (
        <AuthProviderPanelFooter
          editing={editing}
          isNew={isNew}
          canWrite={canWrite}
          isPending={isPending}
          isTesting={isTesting}
          onTest={() => void handleTestClick()}
          onToggleEnabled={() => void handleToggleEnabled()}
          onSave={handleSaveClick}
        />
      )}
    </DockedSidePanel>
  );
}
