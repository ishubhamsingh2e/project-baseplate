import { fetchSettingsNamespace, saveSettingsNamespace } from "../api";
import { SettingsFormPage } from "../components/SettingsFormPage";

interface SystemSettingsData {
  appName: string;
  supportEmail: string;
  timezone: string;
  dateFormat: string;
  maintenance: boolean;
}

export function SystemSettingsPage() {
  return (
    <SettingsFormPage<SystemSettingsData>
      title="General"
      description="Workspace identity and regional defaults"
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
      ]}
    />
  );
}
