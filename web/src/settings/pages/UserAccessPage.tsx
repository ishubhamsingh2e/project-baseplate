import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AppIcon,
  Badge,
  Button,
  DockedSidePanel,
  DockedSidePanelBody,
  DockedSidePanelDescription,
  DockedSidePanelHeader,
  DockedSidePanelTitle,
  FormEngine,
  toast,
  type ColumnDef,
  type FilterDefinition,
  type FormFieldConfig,
} from "@platform/ui";
import { useAuth, useCan } from "@platform/web-sdk";
import { PlusCircle, Trash } from "@phosphor-icons/react";
import { SettingsTablePage } from "../components/SettingsTablePage";
import { systemGraphQL, type RoleRecord, type UserAccessView } from "../api";

const USER_FILTERS: FilterDefinition[] = [
  { id: "isSuperAdmin", type: "boolean", label: "Privilege", trueLabel: "Super admins only" },
  { id: "isActive", type: "boolean", label: "Status", trueLabel: "Active users only" },
];

const USER_TYPE_OPTIONS = [
  { label: "Staff", value: "staff" },
  { label: "Portal", value: "portal" },
  { label: "Service", value: "service" },
];

interface UserFormValues {
  email: string;
  password: string;
  userType: string;
  isSuperAdmin: boolean;
  isActive: boolean;
  roleIds: string[];
}

function buildUserAccessColumns({
  currentUserId,
  canWrite,
  roleNameById,
  onDelete,
}: {
  currentUserId?: string;
  canWrite: boolean;
  roleNameById: Map<string, string>;
  onDelete: (user: UserAccessView) => void;
}): ColumnDef<UserAccessView>[] {
  return [
    {
      accessorKey: "email",
      header: "User",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">
            {row.original.email}
          </span>
          {currentUserId === row.original.id && (
            <span className="text-[11px] text-muted-foreground">(you)</span>
          )}
          {row.original.isSuperAdmin && (
            <Badge variant="default" className="text-[10px]">
              Super Admin
            </Badge>
          )}
        </div>
      ),
    },
    {
      accessorKey: "userType",
      header: "Type",
      cell: ({ row }) => (
        <Badge variant="outline" className="text-[11px]">
          {row.original.userType}
        </Badge>
      ),
    },
    {
      accessorKey: "roleIds",
      header: "Assigned Roles",
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {row.original.isSuperAdmin ? (
            <Badge variant="secondary" className="text-[10px]">
              All Permissions
            </Badge>
          ) : row.original.roleIds.length === 0 ? (
            <span className="text-xs text-muted-foreground">None</span>
          ) : (
            row.original.roleIds.map((rid) => (
              <Badge key={rid} variant="secondary" className="text-[10px]">
                {roleNameById.get(rid) ?? rid}
              </Badge>
            ))
          )}
        </div>
      ),
    },
    {
      accessorKey: "isActive",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? "secondary" : "destructive"}>
          {row.original.isActive ? "Active" : "Disabled"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => {
        const isSelf = currentUserId === row.original.id;
        if (!canWrite || isSelf) return null;
        return (
          <div className="flex items-center justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Delete user"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(row.original);
              }}
            >
              <AppIcon icon={Trash} size="sm" color="muted" />
            </Button>
          </div>
        );
      },
    },
  ];
}

function UserAccessSidePanel({
  editing,
  isNew,
  canWrite,
  isEditingSelf,
  fields,
  isSaving,
  onClose,
  onSubmit,
  onRequestDelete,
}: {
  editing: UserAccessView | null;
  isNew: boolean;
  canWrite: boolean;
  isEditingSelf: boolean;
  fields: FormFieldConfig<UserFormValues>[];
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (values: UserFormValues) => Promise<void>;
  onRequestDelete: (user: UserAccessView) => void;
}) {
  return (
    <DockedSidePanel>
      <DockedSidePanelHeader onClose={onClose}>
        <DockedSidePanelTitle>
          {isNew ? "New User" : editing?.email || "User Access"}
        </DockedSidePanelTitle>
        <DockedSidePanelDescription>
          {isNew
            ? "Create a new workspace member and assign initial roles"
            : "Manage account details, status, and role assignments"}
        </DockedSidePanelDescription>
      </DockedSidePanelHeader>
      <DockedSidePanelBody className="p-4">
        {editing && (
          <FormEngine<any, UserFormValues>
            key={isNew ? "new-user" : editing.id}
            fields={fields}
            defaultValues={{
              email: editing.email,
              password: "",
              userType: editing.userType || "staff",
              isSuperAdmin: editing.isSuperAdmin,
              isActive: editing.isActive,
              roleIds: editing.roleIds,
            }}
            view="plain"
            orientation="vertical"
            density="compact"
            syncWithUrl={false}
            onSubmit={async ({ data: values }) => onSubmit(values)}
            footer={({ isSubmitting }) =>
              canWrite ? (
                <div className="flex items-center justify-between gap-2 pt-2">
                  <div>
                    {!isNew && !isEditingSelf && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => onRequestDelete(editing)}
                      >
                        Remove User
                      </Button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onClose}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={isSubmitting || isSaving}
                    >
                      {isSaving
                        ? isNew
                          ? "Creating..."
                          : "Updating..."
                        : isNew
                          ? "Create User"
                          : "Update"}
                    </Button>
                  </div>
                </div>
              ) : null
            }
          />
        )}
      </DockedSidePanelBody>
    </DockedSidePanel>
  );
}

function RemoveUserDialog({
  deleteTarget,
  isDeleting,
  isDisabling,
  onClose,
  onDisable,
  onDelete,
}: {
  deleteTarget: UserAccessView | null;
  isDeleting: boolean;
  isDisabling: boolean;
  onClose: () => void;
  onDisable: (user: UserAccessView) => void;
  onDelete: (id: string) => void;
}) {
  const busy = isDeleting || isDisabling;
  return (
    <AlertDialog
      open={Boolean(deleteTarget)}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {deleteTarget?.email}?</AlertDialogTitle>
          <AlertDialogDescription>
            Choose whether to disable this user account (blocking sign-in while
            preserving history) or permanently delete it from active workspace
            access.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          {deleteTarget?.isActive && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onDisable(deleteTarget)}
            >
              {isDisabling ? "Disabling..." : "Disable"}
            </Button>
          )}
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            onClick={() => {
              if (deleteTarget) onDelete(deleteTarget.id);
            }}
          >
            {isDeleting ? "Deleting..." : "Delete"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function useUserAccessController() {
  const canWrite = useCan("auth.roles.write");
  const isSuperAdminActor = useCan("*");
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<UserAccessView | null>(null);
  const [isNew, setIsNew] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<UserAccessView | null>(null);

  const { data: users = [], isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["system", "rbac-users"],
    queryFn: async () => {
      const res = await systemGraphQL<{ users: UserAccessView[] }>(
        `query SystemUsers {
          users {
            id
            email
            userType
            isSuperAdmin
            isActive
            roleIds
          }
        }`,
      );
      return res.users;
    },
  });

  const { data: roles = [] } = useQuery({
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

  const roleNameById = React.useMemo(
    () => new Map(roles.map((r) => [r.id, r.name])),
    [roles],
  );

  const saveMutation = useMutation({
    mutationFn: async (values: UserFormValues) => {
      if (isNew) {
        return systemGraphQL<{ createUser: UserAccessView }>(
          `mutation CreateUser($input: CreateUserInput!) {
            createUser(input: $input) {
              id
              email
              userType
              isSuperAdmin
              isActive
              roleIds
            }
          }`,
          {
            input: {
              email: values.email.trim(),
              password: values.password,
              userType: values.userType || "staff",
              isSuperAdmin: Boolean(values.isSuperAdmin),
              isActive: Boolean(values.isActive),
              roleIds: values.roleIds ?? [],
            },
          },
        );
      }
      if (!editing) return null;
      return systemGraphQL<{ updateUser: UserAccessView }>(
        `mutation UpdateUser($id: ID!, $input: UpdateUserInput!) {
          updateUser(id: $id, input: $input) {
            id
            email
            userType
            isSuperAdmin
            isActive
            roleIds
          }
        }`,
        {
          id: editing.id,
          input: {
            email: values.email.trim(),
            password: values.password.trim() ? values.password : null,
            userType: values.userType || "staff",
            isSuperAdmin: Boolean(values.isSuperAdmin),
            isActive: Boolean(values.isActive),
            roleIds: values.roleIds ?? [],
          },
        },
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["system", "rbac-users"] });
      toast.success(isNew ? "User created" : "User updated");
      setEditing(null);
      setIsNew(false);
    },
    onError: (err) => {
      toast.error(isNew ? "Failed to create user" : "Failed to update user", {
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const disableMutation = useMutation({
    mutationFn: (target: UserAccessView) =>
      systemGraphQL<{ updateUser: UserAccessView }>(
        `mutation DisableUser($id: ID!, $input: UpdateUserInput!) {
          updateUser(id: $id, input: $input) {
            id
            email
            userType
            isSuperAdmin
            isActive
            roleIds
          }
        }`,
        {
          id: target.id,
          input: {
            email: target.email,
            password: null,
            userType: target.userType || "staff",
            isSuperAdmin: target.isSuperAdmin,
            isActive: false,
            roleIds: target.roleIds ?? [],
          },
        },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["system", "rbac-users"] });
      toast.success("User disabled");
      setDeleteTarget(null);
      setEditing(null);
      setIsNew(false);
    },
    onError: (err) => {
      toast.error("Failed to disable user", {
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      systemGraphQL<{ deleteUser: boolean }>(
        `mutation DeleteUser($id: ID!) {
          deleteUser(id: $id)
        }`,
        { id },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["system", "rbac-users"] });
      toast.success("User deleted");
      setDeleteTarget(null);
      setEditing(null);
      setIsNew(false);
    },
    onError: (err) => {
      toast.error("Failed to delete user", {
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const isEditingSelf = Boolean(editing && currentUser?.id === editing.id);

  const fields = React.useMemo<FormFieldConfig<UserFormValues>[]>(
    () => [
      {
        name: "email",
        label: "Email",
        type: "email",
        placeholder: "user@company.com",
        disabled: !canWrite,
        validation: {
          required: "Email is required.",
          pattern: {
            value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
            message: "Enter a valid email address.",
          },
        },
      },
      {
        name: "password",
        label: isNew ? "Password" : "Reset Password (optional)",
        type: "password",
        placeholder: isNew
          ? "Minimum 8 characters"
          : "Leave blank to keep current password",
        disabled: !canWrite,
        validation: isNew
          ? {
              required: "Password is required.",
              minLength: {
                value: 8,
                message: "Password must be at least 8 characters.",
              },
            }
          : {
              validate: (val: string) => {
                if (!val || val.trim() === "") return true;
                return (
                  val.length >= 8 || "Password must be at least 8 characters."
                );
              },
            },
      },
      {
        name: "userType",
        label: "Account Type",
        type: "select",
        options: USER_TYPE_OPTIONS,
        disabled: !canWrite,
        validation: { required: "Account type is required." },
      },
      {
        name: "isActive",
        label: "Active Account",
        description: isEditingSelf
          ? "You cannot disable your own account."
          : "Disabled users cannot sign in or use API keys.",
        type: "switch",
        disabled: !canWrite || isEditingSelf,
      },
      {
        name: "isSuperAdmin",
        label: "Super Admin",
        description: isSuperAdminActor
          ? "Grants full wildcard permissions across the workspace."
          : "Only super admins can grant or revoke super admin privileges.",
        type: "switch",
        disabled: !canWrite || !isSuperAdminActor,
      },
      {
        name: "roleIds",
        label: "Assigned Roles",
        type: "checkbox-group",
        disabled: !canWrite,
        options: roles.map((r) => ({
          label: r.name,
          value: r.id,
          description: r.description,
        })),
      },
    ],
    [canWrite, isEditingSelf, isNew, isSuperAdminActor, roles],
  );

  const closePanel = () => {
    setEditing(null);
    setIsNew(false);
  };

  return {
    canWrite,
    currentUser,
    editing,
    setEditing,
    isNew,
    setIsNew,
    deleteTarget,
    setDeleteTarget,
    users,
    isLoading,
    error,
    refetch,
    isFetching,
    roleNameById,
    isEditingSelf,
    fields,
    closePanel,
    saveMutation,
    disableMutation,
    deleteMutation,
  };
}

export function UserAccessPage() {
  const c = useUserAccessController();
  const columns = buildUserAccessColumns({
    currentUserId: c.currentUser?.id,
    canWrite: c.canWrite,
    roleNameById: c.roleNameById,
    onDelete: c.setDeleteTarget,
  });

  return (
    <>
      <SettingsTablePage<UserAccessView>
        title="User Access"
        description="Create workspace users, manage account status, and assign roles"
        data={c.users}
        columns={columns}
        filters={USER_FILTERS}
        getRowId={(r) => r.id}
        isLoading={c.isLoading}
        isError={Boolean(c.error)}
        errorMessage={c.error instanceof Error ? c.error.message : undefined}
        onRefresh={() => void c.refetch()}
        isRefreshing={c.isFetching}
        searchPlaceholder="Search users..."
        onRowClick={(row) => {
          c.setIsNew(false);
          c.setEditing(row);
        }}
        primaryAction={
          c.canWrite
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
                  c.setIsNew(true);
                  c.setEditing({
                    id: "",
                    email: "",
                    userType: "staff",
                    isSuperAdmin: false,
                    isActive: true,
                    roleIds: [],
                  });
                },
              }
            : undefined
        }
        sidePanelOpen={Boolean(c.editing)}
        sidePanel={
          <UserAccessSidePanel
            editing={c.editing}
            isNew={c.isNew}
            canWrite={c.canWrite}
            isEditingSelf={c.isEditingSelf}
            fields={c.fields}
            isSaving={c.saveMutation.isPending}
            onClose={c.closePanel}
            onSubmit={async (values) => {
              if (!c.canWrite) return;
              await c.saveMutation.mutateAsync(values);
            }}
            onRequestDelete={c.setDeleteTarget}
          />
        }
      />

      <RemoveUserDialog
        deleteTarget={c.deleteTarget}
        isDeleting={c.deleteMutation.isPending}
        isDisabling={c.disableMutation.isPending}
        onClose={() => c.setDeleteTarget(null)}
        onDisable={(target) => c.disableMutation.mutate(target)}
        onDelete={(id) => c.deleteMutation.mutate(id)}
      />
    </>
  );
}
