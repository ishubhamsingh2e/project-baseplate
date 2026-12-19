import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AppIcon,
  Button,
  CompanyIcon,
  type ColumnDef,
  type FilterDefinition,
} from "@platform/ui";
import { useCan } from "@platform/web-sdk";
import {
  ArrowCounterClockwise,
  PlusCircle,
  Trash,
} from "@phosphor-icons/react";
import { SettingsTablePage } from "../components/SettingsTablePage";
import { AuthProviderSidePanel } from "../components/AuthProviderSidePanel";
import {
  PROTOCOL_OPTIONS,
  PROVIDER_CATEGORY_OPTIONS,
  PROVIDER_KIND_OPTIONS,
} from "../components/auth-provider-options";
import { systemGraphQL, type AuthProvider, type RoleRecord } from "../api";

function providerIconName(kind: string): string {
  switch (kind) {
    case "microsoft-entra":
      return "microsoft";
    case "google-workspace":
      return "google";
    case "aws-iam":
    case "amazon-cognito":
    case "amazon":
      return "aws";
    default:
      return kind;
  }
}

const PROVIDER_FILTERS: FilterDefinition[] = [
  {
    id: "category",
    type: "select",
    label: "Category",
    options: PROVIDER_CATEGORY_OPTIONS,
  },
  {
    id: "kind",
    type: "select",
    label: "Provider",
    options: PROVIDER_KIND_OPTIONS,
  },
  {
    id: "protocol",
    type: "select",
    label: "Protocol",
    options: PROTOCOL_OPTIONS,
  },
  {
    id: "enabled",
    type: "boolean",
    label: "Status",
    trueLabel: "Enabled only",
  },
];

const EMPTY_PROVIDERS: AuthProvider[] = [];
const EMPTY_ROLES: RoleRecord[] = [];

function buildAuthProviderColumns(
  canWrite: boolean,
  onDelete: (id: string) => void,
): ColumnDef<AuthProvider>[] {
  return [
    {
      accessorKey: "name",
      header: "Provider",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <CompanyIcon name={providerIconName(row.original.kind)} size={16} />
          <span className="font-medium text-foreground">
            {row.original.name}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "category",
      header: "Category",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {row.original.category}
        </span>
      ),
    },
    {
      accessorKey: "protocol",
      header: "Protocol",
      cell: ({ row }) => (
        <span className="font-mono text-xs uppercase text-muted-foreground">
          {row.original.protocol}
        </span>
      ),
    },
    {
      accessorKey: "clientId",
      header: "Client ID",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.clientId || "Not configured"}
        </span>
      ),
    },
    {
      accessorKey: "enabled",
      header: "Status",
      cell: ({ row }) => {
        const isActive = row.original.enabled && row.original.configured;
        return (
          <span
            className={
              isActive
                ? "text-xs font-medium text-emerald-600 dark:text-emerald-400"
                : "text-xs text-muted-foreground"
            }
          >
            {isActive ? "Enabled" : "Disabled"}
          </span>
        );
      },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => {
        const canResetOrDelete =
          canWrite && (!row.original.isPreset || row.original.configured);
        if (!canResetOrDelete) return null;
        return (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={
              row.original.isPreset ? "Reset preset" : "Delete provider"
            }
            title={
              row.original.isPreset
                ? "Reset to default disabled"
                : "Delete provider"
            }
            onClick={(e) => {
              e.stopPropagation();
              onDelete(row.original.id);
            }}
          >
            <AppIcon
              icon={row.original.isPreset ? ArrowCounterClockwise : Trash}
              size="sm"
              color="muted"
            />
          </Button>
        );
      },
    },
  ];
}

export function AuthProvidersPage() {
  const canWrite = useCan("auth.providers.write");
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<AuthProvider | null>(null);
  const [isNew, setIsNew] = React.useState(false);

  const {
    data = EMPTY_PROVIDERS,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["system", "auth-providers"],
    queryFn: async () => {
      const res = await systemGraphQL<{ authProviders: AuthProvider[] }>(
        `query AuthProviders {
          authProviders {
            id slug kind name category protocol
            issuerUrl authorizationUrl tokenUrl userinfoUrl scopes
            clientId enabled autoProvision defaultRoleId
            configured isPreset setupHint callbackPath
          }
        }`,
      );
      return res.authProviders;
    },
  });

  const { data: roles = EMPTY_ROLES } = useQuery({
    queryKey: ["system", "roles-options"],
    queryFn: async () => {
      const res = await systemGraphQL<{ roles: RoleRecord[] }>(
        `query RolesForAuthProviders { roles { id name } }`,
      );
      return res.roles;
    },
    enabled: canWrite,
  });

  const roleOptions = React.useMemo(
    () => roles.map((r) => ({ label: r.name, value: r.id })),
    [roles],
  );

  const saveMutation = useMutation({
    mutationFn: (payload: AuthProvider) => {
      const input = {
        slug: payload.slug || undefined,
        kind: payload.kind,
        name: payload.name,
        protocol: payload.protocol || "oidc",
        issuerUrl: payload.issuerUrl || "",
        authorizationUrl: payload.authorizationUrl || "",
        tokenUrl: payload.tokenUrl || "",
        userinfoUrl: payload.userinfoUrl || "",
        scopes: payload.scopes || "",
        clientId: payload.clientId,
        clientSecret: payload.clientSecret || undefined,
        enabled: payload.enabled,
        autoProvision: Boolean(payload.autoProvision),
        defaultRoleId: payload.defaultRoleId || undefined,
      };
      if (isNew || payload.id.startsWith("preset:")) {
        return systemGraphQL(
          `mutation UpsertAuthProvider($input: AuthProviderInput!) {
            upsertAuthProvider(input: $input) { id }
          }`,
          { input },
        );
      }
      return systemGraphQL(
        `mutation UpdateAuthProvider($id: ID!, $input: AuthProviderInput!) {
          updateAuthProvider(id: $id, input: $input)
        }`,
        { id: payload.id, input },
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["system", "auth-providers"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["auth", "ssoProviders"],
      });
      setEditing(null);
      setIsNew(false);
    },
  });

  const testMutation = useMutation({
    mutationFn: async (payload: AuthProvider) => {
      const res = await systemGraphQL<{
        testAuthProvider: { ok: boolean; message: string };
      }>(
        `mutation TestAuthProvider($input: AuthProviderInput!) {
          testAuthProvider(input: $input) { ok message }
        }`,
        {
          input: {
            slug: payload.slug || undefined,
            kind: payload.kind,
            name: payload.name,
            protocol: payload.protocol || "oidc",
            issuerUrl: payload.issuerUrl || "",
            authorizationUrl: payload.authorizationUrl || "",
            tokenUrl: payload.tokenUrl || "",
            userinfoUrl: payload.userinfoUrl || "",
            scopes: payload.scopes || "",
            clientId: payload.clientId,
            enabled: false,
          },
        },
      );
      return res.testAuthProvider;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      systemGraphQL(
        `mutation DeleteAuthProvider($id: ID!) {
          deleteAuthProvider(id: $id)
        }`,
        { id },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["system", "auth-providers"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["auth", "ssoProviders"],
      });
    },
  });

  const columns = React.useMemo(
    () => buildAuthProviderColumns(canWrite, (id) => deleteMutation.mutate(id)),
    [canWrite, deleteMutation],
  );

  return (
    <SettingsTablePage<AuthProvider>
      title="Identity Providers"
      description="Enable major OAuth 2.0 & OIDC vendors on click or add custom providers"
      data={data}
      columns={columns}
      filters={PROVIDER_FILTERS}
      getRowId={(r) => r.id}
      enableSelection={false}
      isLoading={isLoading}
      isError={Boolean(error)}
      errorMessage={error instanceof Error ? error.message : undefined}
      onRefresh={() => void refetch()}
      isRefreshing={isFetching}
      searchPlaceholder="Search providers..."
      onRowClick={(row) => {
        setIsNew(false);
        setEditing(row);
      }}
      primaryAction={
        canWrite
          ? {
              label: "Add Custom",
              icon: (
                <AppIcon
                  icon={PlusCircle}
                  size="sm"
                  weight="fill"
                  color="inherit"
                />
              ),
              onClick: () => {
                setIsNew(true);
                setEditing({
                  id: "",
                  slug: "",
                  kind: "oidc",
                  name: "",
                  category: "Custom",
                  protocol: "oidc",
                  issuerUrl: "",
                  authorizationUrl: "",
                  tokenUrl: "",
                  userinfoUrl: "",
                  scopes: "openid email profile",
                  clientId: "",
                  clientSecret: "",
                  enabled: true,
                  autoProvision: false,
                  defaultRoleId: "",
                  configured: false,
                  isPreset: false,
                });
              },
            }
          : undefined
      }
      sidePanelOpen={Boolean(editing)}
      sidePanel={
        <AuthProviderSidePanel
          editing={editing}
          isNew={isNew}
          canWrite={canWrite}
          roleOptions={roleOptions}
          isPending={saveMutation.isPending}
          isTesting={testMutation.isPending}
          onClose={() => {
            setEditing(null);
            setIsNew(false);
          }}
          onSave={(values) => saveMutation.mutateAsync(values)}
          onTest={(values) => testMutation.mutateAsync(values)}
        />
      }
    />
  );
}
