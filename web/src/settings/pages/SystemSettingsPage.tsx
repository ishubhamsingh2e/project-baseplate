import { fetchSettingsNamespace, saveSettingsNamespace } from "../api";
import { SettingsFormPage } from "../components/SettingsFormPage";

interface SystemSettingsData {
  appName: string;
  supportEmail: string;
  timezone: string;
  dateFormat: string;
  maintenance: boolean;
  runtime: {
    bindAddr: string;
    environment: string;
    logLevel: string;
    modulesDir: string;
    devMode: boolean;
    databaseSet: boolean;
    redisSet: boolean;
  };
}

export function SystemSettingsPage() {
  return (
    <SettingsFormPage<SystemSettingsData>
      title="System & Runtime"
      description="Workspace identity, regional defaults, and process boot configuration"
      queryKey="settings-system"
      load={() => fetchSettingsNamespace<SystemSettingsData>("system")}
      save={(payload) => saveSettingsNamespace("system", payload)}
      writePermission="system.config.write"
      transformSave={(values) => ({
        appName: values.appName,
        supportEmail: values.supportEmail,
        timezone: values.timezone,
        dateFormat: values.dateFormat,
        maintenance: values.maintenance,
      })}
      buildFieldsets={(_data, canWrite) => [
        {
          id: "general",
          title: "General & Branding",
          description: "Stored in PostgreSQL and audited on every change.",
          fields: [
            {
              name: "appName",
              label: "Application Name",
              type: "text",
              disabled: !canWrite,
              validation: { required: "Application name is required." },
            },
            {
              name: "supportEmail",
              label: "Support Email",
              type: "email",
              disabled: !canWrite,
              validation: { email: "Enter a valid support email." },
            },
            {
              name: "timezone",
              label: "Default Timezone",
              type: "select",
              disabled: !canWrite,
              options: [
                { label: "UTC", value: "UTC" },
                { label: "America/New_York", value: "America/New_York" },
                { label: "Europe/London", value: "Europe/London" },
                { label: "Asia/Kolkata", value: "Asia/Kolkata" },
                { label: "Asia/Tokyo", value: "Asia/Tokyo" },
              ],
            },
            {
              name: "dateFormat",
              label: "Date Format",
              type: "select",
              disabled: !canWrite,
              options: [
                { label: "YYYY-MM-DD", value: "YYYY-MM-DD" },
                { label: "DD/MM/YYYY", value: "DD/MM/YYYY" },
                { label: "MM/DD/YYYY", value: "MM/DD/YYYY" },
              ],
            },
            {
              name: "maintenance",
              label: "Maintenance Mode",
              description: "Show maintenance banner to non-admin users.",
              type: "switch",
              disabled: !canWrite,
            },
          ],
        },
        {
          id: "runtime",
          title: "Runtime & Infrastructure (Read-Only)",
          description:
            "Loaded from environment & baseplate.yaml at process startup.",
          fields: [
            { name: "runtime.environment", label: "Environment", type: "readonly" },
            { name: "runtime.bindAddr", label: "Bind Address", type: "readonly" },
            { name: "runtime.logLevel", label: "Log Level", type: "readonly" },
            { name: "runtime.modulesDir", label: "Modules Directory", type: "readonly" },
            { name: "runtime.databaseSet", label: "PostgreSQL Configured", type: "readonly" },
            { name: "runtime.redisSet", label: "Redis/Valkey Configured", type: "readonly" },
          ],
        },
      ]}
    />
  );
}
