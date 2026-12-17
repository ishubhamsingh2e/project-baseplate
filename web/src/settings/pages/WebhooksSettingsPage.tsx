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
  type FormFieldConfig,
} from "@platform/ui";
import { useCan } from "@platform/web-sdk";
import { PlusCircle, Trash } from "@phosphor-icons/react";
import { SettingsTablePage } from "../components/SettingsTablePage";
import { systemGraphQL, type WebhookEndpoint } from "../api";

const WEBHOOK_FILTERS: FilterDefinition[] = [
  { id: "enabled", type: "boolean", label: "Status", trueLabel: "Enabled endpoints only" },
];

interface WebhookFormValues {
  id: string;
  url: string;
  secret: string;
  eventsText: string;
  enabled: boolean;
}

export function WebhooksSettingsPage() {
  const canManage = useCan("platform.webhooks.manage");
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<WebhookFormValues | null>(null);
  const [isNew, setIsNew] = React.useState(false);

  const { data = [], isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["system", "webhooks"],
    queryFn: async () => {
      const res = await systemGraphQL<{ webhooks: WebhookEndpoint[] }>(
        `query Webhooks {
          webhooks {
            id
            url
            events
            enabled
            failureCount
          }
        }`,
      );
      return res.webhooks;
    },
  });

  const saveMutation = useMutation({
    mutationFn: (values: WebhookFormValues) => {
      const input = {
        url: values.url,
        secret: values.secret || null,
        events: values.eventsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        enabled: values.enabled,
      };
      if (isNew) {
        return systemGraphQL(
          `mutation CreateWebhook($input: WebhookInput!) {
            createWebhook(input: $input) {
              id
            }
          }`,
          { input },
        );
      }
      return systemGraphQL(
        `mutation UpdateWebhook($id: ID!, $input: WebhookInput!) {
          updateWebhook(id: $id, input: $input)
        }`,
        { id: values.id, input },
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["system", "webhooks"] });
      setEditing(null);
      setIsNew(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      systemGraphQL(
        `mutation DeleteWebhook($id: ID!) {
          deleteWebhook(id: $id)
        }`,
        { id },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["system", "webhooks"] });
    },
  });

  const columns: ColumnDef<WebhookEndpoint>[] = [
    {
      accessorKey: "url",
      header: "Endpoint URL",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-foreground">
          {row.original.url}
        </span>
      ),
    },
    {
      accessorKey: "events",
      header: "Events",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {row.original.events.length > 0
            ? row.original.events.join(", ")
            : "All events"}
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
      accessorKey: "failureCount",
      header: "Failures",
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.failureCount}</span>
      ),
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) =>
        canManage ? (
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

  const fields: FormFieldConfig<WebhookFormValues>[] = [
    {
      name: "url",
      label: "Endpoint URL",
      type: "url",
      placeholder: "https://hooks.example.com/baseplate",
      disabled: !canManage,
      validation: { required: "Endpoint URL is required." },
    },
    {
      name: "secret",
      label: "Signing Secret",
      type: "password",
      disabled: !canManage,
    },
    {
      name: "eventsText",
      label: "Subscribed Events (comma-separated)",
      type: "text",
      placeholder: "user.created, order.paid",
      disabled: !canManage,
    },
    {
      name: "enabled",
      label: "Enabled",
      type: "switch",
      disabled: !canManage,
    },
  ];

  return (
    <>
      <SettingsTablePage<WebhookEndpoint>
        title="Webhooks"
        description="Outbound event webhook endpoints and delivery health"
        data={data}
        columns={columns}
        filters={WEBHOOK_FILTERS}
        getRowId={(r) => r.id}
        isLoading={isLoading}
        isError={Boolean(error)}
        errorMessage={error instanceof Error ? error.message : undefined}
        onRefresh={() => void refetch()}
        isRefreshing={isFetching}
        searchPlaceholder="Search endpoints..."
        onRowClick={(row) => {
          setIsNew(false);
          setEditing({
            id: row.id,
            url: row.url,
            secret: row.secret ?? "",
            eventsText: row.events.join(", "),
            enabled: row.enabled,
          });
        }}
        primaryAction={
          canManage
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
                    url: "",
                    secret: "",
                    eventsText: "",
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
                {isNew ? "Add Webhook Endpoint" : "Edit Webhook Endpoint"}
              </DockedSidePanelTitle>
              <DockedSidePanelDescription>
                Configure destination URL, signing secret, and event filters
              </DockedSidePanelDescription>
            </DockedSidePanelHeader>
            <DockedSidePanelBody className="p-4">
              {editing && (
                <FormEngine<any, WebhookFormValues>
                  key={editing.id || "new-webhook"}
                  fields={fields}
                  defaultValues={editing}
                  view="plain"
                  orientation="vertical"
                  density="compact"
                  syncWithUrl={false}
                  onSubmit={async ({ data: values }) => {
                    if (!canManage) return;
                    await saveMutation.mutateAsync({ ...values, id: editing.id });
                  }}
                  footer={({ isSubmitting }) =>
                    canManage ? (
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
