import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AppIcon,
  Badge,
  Button,
  CompanyIcon,
  DockedSidePanel,
  DockedSidePanelBody,
  DockedSidePanelDescription,
  DockedSidePanelHeader,
  DockedSidePanelTitle,
  FormEngine,
  type ColumnDef,
  type FilterDefinition,
  type FormFieldConfig,
} from "@platform/ui";
import { useCan } from "@platform/web-sdk";
import { PlusCircle, Trash } from "@phosphor-icons/react";
import { SettingsTablePage } from "../components/SettingsTablePage";
import { systemGraphQL, type AuthProvider } from "../api";

const PROVIDER_KIND_OPTIONS = [
  { label: "GitHub OAuth", value: "github" },
  { label: "Google OAuth", value: "google" },
  { label: "Microsoft Entra ID", value: "microsoft" },
  { label: "Generic OIDC", value: "oidc" },
];

const PROVIDER_FILTERS: FilterDefinition[] = [
  { id: "kind", type: "select", label: "Provider Kind", options: PROVIDER_KIND_OPTIONS },
  { id: "enabled", type: "boolean", label: "Status", trueLabel: "Enabled only" },
];

export function AuthProvidersPage() {
  const canWrite = useCan("auth.providers.write");
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<AuthProvider | null>(null);
  const [isNew, setIsNew] = React.useState(false);

  const { data = [], isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["system", "auth-providers"],
    queryFn: async () => {
      const res = await systemGraphQL<{ authProviders: AuthProvider[] }>(
        `query AuthProviders {
          authProviders {
            id
            kind
            name
            issuerUrl
            clientId
            enabled
          }
        }`,
      );
      return res.authProviders;
    },
  });

  const saveMutation = useMutation({
    mutationFn: (payload: AuthProvider) => {
      const input = {
        kind: payload.kind,
        name: payload.name,
        issuerUrl: payload.issuerUrl,
        clientId: payload.clientId,
        clientSecret: payload.clientSecret ?? null,
        enabled: payload.enabled,
      };
      if (isNew) {
        return systemGraphQL(
          `mutation CreateAuthProvider($input: AuthProviderInput!) {
            createAuthProvider(input: $input) {
              id
            }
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
      setEditing(null);
      setIsNew(false);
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
    },
  });

  const columns: ColumnDef<AuthProvider>[] = [
    {
      accessorKey: "name",
      header: "Provider",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <CompanyIcon name={row.original.kind} size={16} />
          <span className="font-medium text-foreground">
            {row.original.name}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "kind",
      header: "Kind",
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono text-[11px]">
          {row.original.kind}
        </Badge>
      ),
    },
    {
      accessorKey: "clientId",
      header: "Client ID",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.clientId || "—"}
        </span>
      ),
    },
    {
      accessorKey: "enabled",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={row.original.enabled ? "default" : "secondary"}>
          {row.original.enabled ? "Enabled" : "Disabled"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) =>
        canWrite ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Delete"
            onClick={(e) => {
              e.stopPropagation();
              deleteMutation.mutate(row.original.id);
            }}
          >
            <AppIcon icon={Trash} size="sm" color="muted" />
          </Button>
        ) : null,
    },
  ];

  const fields: FormFieldConfig<AuthProvider>[] = [
    {
      name: "kind",
      label: "Provider Type",
      type: "select",
      options: PROVIDER_KIND_OPTIONS,
      disabled: !canWrite,
      validation: { required: true },
    },
    {
      name: "name",
      label: "Display Name",
      type: "text",
      placeholder: "Corporate GitHub",
      disabled: !canWrite,
      validation: { required: "Display name is required." },
    },
    {
      name: "issuerUrl",
      label: "Issuer / Discovery URL",
      type: "url",
      placeholder: "https://accounts.google.com",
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
      disabled: !canWrite,
    },
    {
      name: "enabled",
      label: "Enabled",
      type: "switch",
      disabled: !canWrite,
    },
  ];

  return (
    <>
      <SettingsTablePage<AuthProvider>
        title="Identity Providers"
        description="Configure OAuth 2.0 and OIDC single sign-on providers"
        data={data}
        columns={columns}
        filters={PROVIDER_FILTERS}
        getRowId={(r) => r.id}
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
                label: "Add",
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
                    kind: "github",
                    name: "",
                    issuerUrl: "",
                    clientId: "",
                    clientSecret: "",
                    enabled: true,
                  });
                },
              }
            : undefined
        }
        sidePanelOpen={Boolean(editing)}
        sidePanel={
          <DockedSidePanel>
            <DockedSidePanelHeader
              onClose={() => {
                setEditing(null);
                setIsNew(false);
              }}
            >
              <DockedSidePanelTitle>
                {isNew
                  ? "Add Identity Provider"
                  : (editing?.name ?? "Provider")}
              </DockedSidePanelTitle>
              <DockedSidePanelDescription>
                OAuth / OIDC client credentials and status
              </DockedSidePanelDescription>
            </DockedSidePanelHeader>
            <DockedSidePanelBody className="p-4">
              {editing && (
                <FormEngine<any, AuthProvider>
                  key={editing.id || "new"}
                  fields={fields}
                  defaultValues={editing}
                  view="plain"
                  orientation="vertical"
                  density="compact"
                  syncWithUrl={false}
                  onSubmit={async ({ data: values }) => {
                    if (!canWrite) return;
                    await saveMutation.mutateAsync({ ...values, id: editing.id });
                  }}
                  footer={({ isSubmitting }) =>
                    canWrite ? (
                      <div className="flex justify-end gap-2 pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditing(null);
                            setIsNew(false);
                          }}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={isSubmitting || saveMutation.isPending}
                        >
                          {saveMutation.isPending
                            ? "Saving..."
                            : isNew
                              ? "Save"
                              : "Update"}
                        </Button>
                      </div>
                    ) : null
                  }
                />
              )}
            </DockedSidePanelBody>
          </DockedSidePanel>
        }
      />
    </>
  );
}
