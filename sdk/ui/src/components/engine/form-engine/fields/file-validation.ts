export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function validateFileCandidate(
  file: File,
  options: { accept?: string; maxSizeBytes?: number },
): string | null {
  if (options.maxSizeBytes && file.size > options.maxSizeBytes) {
    return `${file.name} exceeds max size of ${formatBytes(options.maxSizeBytes)}`;
  }

  if (options.accept) {
    const tokens = options.accept
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    if (tokens.length > 0) {
      const fileName = file.name.toLowerCase();
      const mime = (file.type || "").toLowerCase();
      const matches = tokens.some((token) => {
        if (token.startsWith(".")) {
          return fileName.endsWith(token);
        }
        if (token.endsWith("/*")) {
          const prefix = token.slice(0, -1);
          return mime.startsWith(prefix);
        }
        return mime === token;
      });
      if (!matches) {
        return `${file.name} is not an accepted file type (${options.accept})`;
      }
    }
  }

  return null;
}

export interface UploadedFileEntry {
  name: string;
  size: number;
  type: string;
  uploaded: true;
  url?: string;
  result?: unknown;
}

export async function uploadSelectedFile(
  file: File,
  onUpload?: (file: File) => Promise<unknown>,
): Promise<UploadedFileEntry> {
  if (!onUpload) {
    return {
      name: file.name,
      size: file.size,
      type: file.type,
      uploaded: true,
    };
  }
  const result = await onUpload(file);
  if (typeof result === "string") {
    return {
      name: file.name,
      size: file.size,
      type: file.type,
      uploaded: true,
      url: result,
      result,
    };
  }
  if (result && typeof result === "object") {
    const rec = result as Record<string, unknown>;
    return {
      name: typeof rec.name === "string" ? rec.name : file.name,
      size: typeof rec.size === "number" ? rec.size : file.size,
      type: file.type,
      uploaded: true,
      url: typeof rec.url === "string" ? rec.url : undefined,
      result,
    };
  }
  return {
    name: file.name,
    size: file.size,
    type: file.type,
    uploaded: true,
    result,
  };
}
