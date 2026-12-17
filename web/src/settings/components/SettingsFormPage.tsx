import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AppIcon,
  Badge,
  FormEngine,
  StickyActionBar,
  toast,
  type FormEngineHandle,
  type FormFieldset,
} from "@platform/ui";
import { useCan } from "@platform/web-sdk";
import { CheckCircle, FloppyDisk, Lock } from "@phosphor-icons/react";

export function RequirePermission({
  permission,
  children,
}: {
  permission?: string;
  children: React.ReactNode;
}) {
  const allowed = useCan(permission);
  if (!allowed) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <Alert className="max-w-md">
          <AppIcon icon={Lock} size="md" color="muted" />
          <AlertDescription className="text-xs">
            You do not have permission ({permission}) to view this settings
            section.
          </AlertDescription>
        </Alert>
      </div>
    );
  }
  return <>{children}</>;
}

export interface SettingsFormPageProps<
  TData extends Record<string, any> = Record<string, any>,
> {
  title: string;
  description: string;
  queryKey: string;
  load: () => Promise<TData>;
  save: (payload: Record<string, any>) => Promise<unknown>;
  writePermission: string;
  buildFieldsets: (
    data: TData,
    canWrite: boolean,
  ) => FormFieldset<TData>[];
  transformSave?: (values: TData) => Record<string, any>;
  extraActions?: React.ReactNode;
}

export function SettingsFormPage<TData extends Record<string, any>>({
  title,
  description,
  queryKey,
  load,
  save,
  writePermission,
  buildFieldsets,
  transformSave,
  extraActions,
}: SettingsFormPageProps<TData>) {
  const canWrite = useCan(writePermission);
  const queryClient = useQueryClient();
  const formRef = React.useRef<FormEngineHandle<TData>>(null);
  const [savedNotice, setSavedNotice] = React.useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["system", queryKey],
    queryFn: load,
  });

  const mutation = useMutation({
    mutationFn: (payload: Record<string, any>) => save(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["system", queryKey] });
      toast.success(`${title} saved`);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    },
  });

  React.useEffect(() => {
    if (!error) return;
    const msg =
      error instanceof Error ? error.message : "Failed to load settings";
    toast.error(msg, { id: `settings-load-error:${queryKey}` });
  }, [error, queryKey]);

  if (isLoading) {
    return (
      <div className="p-6 text-xs text-muted-foreground">
        Loading {title.toLowerCase()}...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 text-xs text-muted-foreground">
        Unable to load {title.toLowerCase()}.
      </div>
    );
  }

  const fieldsets = buildFieldsets(data, canWrite);

  return (
    <div className="h-full animate-page-enter">
      <FormEngine<any, TData>
      key={JSON.stringify(data)}
      formRef={formRef}
      fieldsets={fieldsets}
      defaultValues={
        data as NonNullable<
          React.ComponentProps<typeof FormEngine<any, TData>>["defaultValues"]
        >
      }
      view="master"
      columns={1}
      density="relaxed"
      syncWithUrl={false}
      header={
        <StickyActionBar
          title={title}
          subtitle={description}
          statusBadge={
            !canWrite
              ? { label: "Read-only", variant: "secondary" }
              : savedNotice
                ? { label: "Saved", variant: "secondary" }
                : undefined
          }
          primaryAction={
            canWrite
              ? {
                  id: "save-settings",
                  label: mutation.isPending
                    ? "Saving..."
                    : savedNotice
                      ? "Saved"
                      : "Save",
                  icon: savedNotice ? (
                    <AppIcon
                      icon={CheckCircle}
                      size="sm"
                      weight="fill"
                      color="inherit"
                    />
                  ) : (
                    <AppIcon
                      icon={FloppyDisk}
                      size="sm"
                      weight="fill"
                      color="inherit"
                    />
                  ),
                  loading: mutation.isPending,
                  disabled: mutation.isPending,
                  onClick: () => formRef.current?.submit(),
                }
              : undefined
          }
          rightContent={
            !canWrite ? (
              <Badge variant="outline" className="gap-1 text-[11px]">
                <AppIcon icon={Lock} size="xs" color="muted" />
                <span>View only</span>
              </Badge>
            ) : (
              extraActions
            )
          }
        />
      }
      onSubmit={async ({ data: values }) => {
        if (!canWrite) return;
        const payload = transformSave ? transformSave(values) : values;
        await mutation.mutateAsync(payload);
      }}
      />
    </div>
  );
}
