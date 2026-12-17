import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AppIcon,
  Badge,
  Button,
  DockedSidePanel,
  DockedSidePanelBody,
  DockedSidePanelDescription,
  DockedSidePanelHeader,
  DockedSidePanelTitle,
  FormEngine,
  type ColumnDef,
  type FilterDefinition,
  type FormFieldset,
} from "@platform/ui";
import { useCan } from "@platform/web-sdk";
import { PlusCircle, Trash } from "@phosphor-icons/react";
import { SettingsTablePage } from "../components/SettingsTablePage";
import { systemGraphQL, type PermissionSpec, type RoleRecord } from "../api";

const ROLE_FILTERS: FilterDefinition[] = [
  { id: "isSystem", type: "boolean", label: "Role Type", trueLabel: "System roles only" },
];

export function RolesPermissionsPage() {
  const canWrite = useCan("auth.roles.write");
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<RoleRecord | null>(null);
  const [isNew, setIsNew] = React.useState(false);

  const { data: roles = [], isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["system", "rbac-roles"],
    queryFn: async () => {
      const res = await systemGraphQL<{ roles: RoleRecord[] }>(
        `query SystemRoles {
          roles {
            id
            name
            description
            isSystem
            permissions
          }
        }`,
      );
      return res.roles;
    },
  });

  const { data: permissions = [] } = useQuery({
    queryKey: ["system", "rbac-permissions"],
    queryFn: async () => {
      const res = await systemGraphQL<{ permissions: PermissionSpec[] }>(
        `query SystemPermissions {
          permissions {
            key
            module
            description
          }
        }`,
      );
      return res.permissions;
    },
  });

  const saveMutation = useMutation({
    mutationFn: (payload: RoleRecord) => {
      const input = {
        name: payload.name,
        description: payload.description,
        permissions: payload.permissions,
      };
      if (isNew) {
        return systemGraphQL(
          `mutation CreateRole($input: RoleInput!) {
            createRole(input: $input) {
              id
            }
          }`,
          { input },
        );
      }
      return systemGraphQL(
        `mutation UpdateRole($id: ID!, $input: RoleInput!) {
          updateRole(id: $id, input: $input)
        }`,
        { id: payload.id, input },
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["system", "rbac-roles"] });
      setEditing(null);
      setIsNew(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      systemGraphQL(
        `mutation DeleteRole($id: ID!) {
          deleteRole(id: $id)
        }`,
        { id },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["system", "rbac-roles"] });
    },
  });

  const permOptions = React.useMemo(
    () =>
      permissions.map((p) => ({
        label: `${p.key} (${p.module})`,
        value: p.key,
        description: p.description,
      })),
    [permissions],
  );

  const columns: ColumnDef<RoleRecord>[] = [
    {
      accessorKey: "name",
      header: "Role",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">
            {row.original.name}
          </span>
          {row.original.isSystem && (
            <Badge variant="secondary" className="text-[10px]">
              System
            </Badge>
          )}
        </div>
      ),
    },
    {
      accessorKey: "description",
      header: "Description",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {row.original.description || "—"}
        </span>
      ),
    },
    {
      accessorKey: "permissions",
      header: "Permissions",
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono text-[11px]">
          {row.original.permissions.length} granted
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) =>
        canWrite && !row.original.isSystem ? (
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

  const fieldsets = React.useMemo<FormFieldset<RoleRecord>[]>(
    () => [
      {
        id: "details",
        fields: [
          {
            name: "name",
            label: "Role Name",
            type: "text",
            disabled: !canWrite,
            validation: { required: "Role name is required." },
          },
          {
            name: "description",
            label: "Description",
            type: "text",
            disabled: !canWrite,
          },
          {
            name: "permissions",
            label: "Permission Matrix",
            type: "checkbox-group",
            options: permOptions,
            disabled: !canWrite,
          },
        ],
      },
    ],
    [canWrite, permOptions],
  );

  return (
    <>
      <SettingsTablePage<RoleRecord>
        title="Roles & Permissions"
        description="Create custom roles and assign granular platform & module permissions"
        data={roles}
        columns={columns}
        filters={ROLE_FILTERS}
        getRowId={(r) => r.id}
        isLoading={isLoading}
        isError={Boolean(error)}
        errorMessage={error instanceof Error ? error.message : undefined}
        onRefresh={() => void refetch()}
        isRefreshing={isFetching}
        searchPlaceholder="Search roles..."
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
                    name: "",
                    description: "",
                    isSystem: false,
                    permissions: [],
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
                {isNew ? "Create Role" : (editing?.name ?? "Edit Role")}
              </DockedSidePanelTitle>
              <DockedSidePanelDescription>
                Select permissions granted to members of this role
              </DockedSidePanelDescription>
            </DockedSidePanelHeader>
            <DockedSidePanelBody className="p-4">
              {editing && (
                <FormEngine<any, RoleRecord>
                  key={editing.id || "new-role"}
                  fieldsets={fieldsets}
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
