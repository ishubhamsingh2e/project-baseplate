import { fetchSettingsNamespace, saveSettingsNamespace } from "../api";
import { SettingsFormPage } from "../components/SettingsFormPage";

interface NotificationsSettingsData {
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  fromAddress: string;
  useTLS: boolean;
}

export function NotificationsSettingsPage() {
  return (
    <SettingsFormPage<NotificationsSettingsData>
      title="Notifications & SMTP"
      description="Outbound email transport and notification sender defaults"
      queryKey="settings-notifications"
      load={() =>
        fetchSettingsNamespace<NotificationsSettingsData>("notifications")
      }
      save={(payload) => saveSettingsNamespace("notifications", payload)}
      writePermission="platform.notifications.manage"
      buildFieldsets={(_data, canWrite) => [
        {
          id: "smtp",
          title: "SMTP Server",
          fields: [
            {
              name: "smtpHost",
              label: "SMTP Host",
              type: "text",
              disabled: !canWrite,
              validation: { required: "SMTP host is required." },
            },
            {
              name: "smtpPort",
              label: "SMTP Port",
              type: "number",
              min: 1,
              max: 65535,
              disabled: !canWrite,
            },
            {
              name: "smtpUser",
              label: "SMTP Username",
              type: "text",
              disabled: !canWrite,
            },
            {
              name: "smtpPass",
              label: "SMTP Password",
              type: "password",
              disabled: !canWrite,
            },
            {
              name: "fromAddress",
              label: "From Address",
              type: "email",
              disabled: !canWrite,
              validation: { email: "Enter a valid sender email." },
            },
            {
              name: "useTLS",
              label: "Use TLS",
              type: "switch",
              disabled: !canWrite,
            },
          ],
        },
      ]}
    />
  );
}
