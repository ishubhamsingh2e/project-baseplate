import { fetchSettingsNamespace, saveSettingsNamespace } from "../api";
import { SettingsFormPage } from "../components/SettingsFormPage";

interface StorageSettingsData {
  storageDriver: string;
  localPath: string;
  maxFileSizeMb: number;
  allowedMimeList: string;
}

export function StorageSettingsPage() {
  return (
    <SettingsFormPage<StorageSettingsData>
      title="File Storage"
      description="Storage driver, upload size limits, and permitted MIME types"
      queryKey="settings-files"
      load={() => fetchSettingsNamespace<StorageSettingsData>("files")}
      save={(payload) => saveSettingsNamespace("files", payload)}
      writePermission="platform.files.manage"
      buildFieldsets={(_data, canWrite) => [
        {
          id: "storage",
          title: "Storage Configuration",
          fields: [
            {
              name: "storageDriver",
              label: "Storage Driver",
              type: "select",
              disabled: !canWrite,
              options: [
                { label: "Local Filesystem", value: "local" },
                { label: "S3 Compatible", value: "s3" },
              ],
            },
            {
              name: "localPath",
              label: "Local Base Path",
              type: "text",
              disabled: !canWrite,
            },
            {
              name: "maxFileSizeMb",
              label: "Max Upload Size (MB)",
              type: "number",
              min: 1,
              max: 1024,
              disabled: !canWrite,
            },
            {
              name: "allowedMimeList",
              label: "Allowed MIME Types (comma-separated)",
              type: "text",
              disabled: !canWrite,
            },
          ],
        },
      ]}
    />
  );
}
