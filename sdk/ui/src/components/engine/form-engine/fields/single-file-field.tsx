import { useRef, useState } from "react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
} from "@/components/ui/input-group";
import { Badge } from "@/components/ui/badge";
import {
  FileText,
  X,
  UploadSimple as Upload,
  Check,
} from "@phosphor-icons/react";
import { toast } from "@/components/ui/toast-api";
import {
  formatBytes,
  uploadSelectedFile,
  validateFileCandidate,
} from "./file-validation";
import { cn } from "@/lib/utils";

export interface SingleFileInputProps {
  id?: string;
  value: File | Record<string, any> | string | null | undefined;
  onChange: (file: unknown) => void;
  onError?: (message: string | null) => void;
  error?: string;
  accept?: string;
  maxSizeBytes?: number;
  uploadMode?: "on-submit" | "on-select";
  onUpload?: (file: File) => Promise<unknown>;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  className?: string;
  inputHeight?: string;
}

function formatFileMeta(
  value: File | Record<string, any> | string | null | undefined,
) {
  if (value instanceof File) {
    return {
      fileName: value.name,
      fileSizeStr: formatBytes(value.size),
      isUploaded: false,
    };
  }
  if (value && typeof value === "object") {
    const name = typeof value.name === "string" ? value.name : "Uploaded file";
    const size =
      typeof value.size === "number" ? formatBytes(value.size) : null;
    return {
      fileName: name,
      fileSizeStr: size,
      isUploaded: Boolean(value.uploaded),
    };
  }
  if (typeof value === "string" && value.length > 0) {
    return { fileName: value, fileSizeStr: null, isUploaded: true };
  }
  return { fileName: null, fileSizeStr: null, isUploaded: false };
}

function SingleFileDisplay({
  fileName,
  fileSizeStr,
  isUploading,
  isUploaded,
  placeholder,
}: {
  fileName: string | null;
  fileSizeStr: string | null;
  isUploading: boolean;
  isUploaded: boolean;
  placeholder: string;
}) {
  if (isUploading) {
    return (
      <span className="text-muted-foreground font-mono text-xs truncate">
        Uploading...
      </span>
    );
  }
  if (!fileName) {
    return (
      <span className="text-muted-foreground/80 font-sans truncate">
        {placeholder}
      </span>
    );
  }

  return (
    <div className="flex items-center gap-1.5 min-w-0 truncate">
      <FileText className="size-3.5 text-primary shrink-0" />
      <span className="font-mono text-xs font-medium text-foreground truncate">
        {fileName}
      </span>
      {fileSizeStr && (
        <Badge
          variant="secondary"
          className="font-mono text-[9px] px-1 py-0 shrink-0"
        >
          {fileSizeStr}
        </Badge>
      )}
      {isUploaded && (
        <Badge
          variant="outline"
          className="gap-0.5 font-mono text-[9px] px-1 py-0 text-emerald-600 dark:text-emerald-400 border-emerald-500/40 shrink-0"
        >
          <Check className="size-2.5" />
          <span>Uploaded</span>
        </Badge>
      )}
    </div>
  );
}

export function SingleFileInput({
  id,
  value,
  onChange,
  onError,
  error,
  accept,
  maxSizeBytes,
  uploadMode = "on-submit",
  onUpload,
  placeholder = "Choose a file...",
  disabled = false,
  readOnly = false,
  className,
  inputHeight = "h-8",
}: SingleFileInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const isInteractive = !disabled && !readOnly && !isUploading;
  const { fileName, fileSizeStr, isUploaded } = formatFileMeta(value);

  const openPicker = () => {
    if (isInteractive) inputRef.current?.click();
  };

  const applySelectedFile = async (file: File | null) => {
    if (!file) {
      onError?.(null);
      onChange(null);
      return;
    }
    const err = validateFileCandidate(file, { accept, maxSizeBytes });
    if (err) {
      onError?.(err);
      toast.error(err);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    onError?.(null);
    if (uploadMode === "on-select") {
      setIsUploading(true);
      try {
        const uploaded = await uploadSelectedFile(file, onUpload);
        onChange(uploaded);
      } catch (uploadErr) {
        const message =
          uploadErr instanceof Error ? uploadErr.message : "File upload failed";
        onError?.(message);
        toast.error(message);
        if (inputRef.current) inputRef.current.value = "";
      } finally {
        setIsUploading(false);
      }
      return;
    }
    onChange(file);
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] || null;
    e.target.value = "";
    void applySelectedFile(picked);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onError?.(null);
    onChange(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (!isInteractive) return;
    const file = e.dataTransfer.files?.[0];
    if (file) applySelectedFile(file);
  };

  return (
    <div className={cn("relative min-w-0 font-sans", className)}>
      <input
        id={id}
        ref={inputRef}
        type="file"
        multiple={false}
        accept={accept}
        disabled={!isInteractive}
        onChange={handleFileSelected}
        className="hidden"
        tabIndex={-1}
      />

      <InputGroup
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-invalid={Boolean(error)}
        aria-label={fileName ? `Selected file: ${fileName}` : placeholder}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openPicker();
          }
        }}
        onClick={openPicker}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={cn(
          inputHeight,
          "bg-background transition-colors cursor-pointer select-none",
          isDragOver && "ring-2 ring-primary border-primary",
          disabled && "opacity-50 cursor-not-allowed pointer-events-none",
        )}
      >
        <div className="flex-1 min-w-0 flex items-center gap-2 px-2.5 select-none overflow-hidden text-xs">
          <SingleFileDisplay
            fileName={fileName}
            fileSizeStr={fileSizeStr}
            isUploading={isUploading}
            isUploaded={isUploaded}
            placeholder={placeholder}
          />
        </div>

        <InputGroupAddon align="inline-end" className="gap-0.5">
          {fileName && isInteractive && (
            <InputGroupButton
              size="icon-xs"
              onClick={handleClear}
              className="cursor-pointer text-muted-foreground hover:text-destructive"
              title="Remove file"
              aria-label="Remove file"
            >
              <X className="size-3" />
            </InputGroupButton>
          )}

          <InputGroupButton
            size="icon-xs"
            disabled={!isInteractive}
            onClick={(e) => {
              e.stopPropagation();
              openPicker();
            }}
            className="cursor-pointer"
            title="Browse file"
            aria-label="Browse file"
          >
            <Upload className="size-3 text-muted-foreground" />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}
