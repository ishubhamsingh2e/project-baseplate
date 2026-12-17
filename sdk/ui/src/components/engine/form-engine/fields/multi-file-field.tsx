import { useRef, useState } from "react";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "@/components/ui/toast-api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  UploadSimple as Upload,
  FileText,
  FileXls as FileSpreadsheet,
  FileImage,
  FileArchive,
  FileCode,
  File,
  ArrowUp,
  ArrowDown,
  Trash as Trash2,
  SortAscending as ArrowDownAZ,
  ArrowsDownUp as ArrowUpDown,
  DotsSixVertical as GripVertical,
  Check,
} from "@phosphor-icons/react";
import {
  formatBytes,
  uploadSelectedFile,
  validateFileCandidate,
  type UploadedFileEntry,
} from "./file-validation";
import { cn } from "@/lib/utils";

type MultiFileItem = File | UploadedFileEntry;

export interface MultiFileSortableFieldProps {
  id?: string;
  value: MultiFileItem[] | FileList | any[] | undefined;
  onChange: (files: MultiFileItem[]) => void;
  onError?: (message: string | null) => void;
  error?: string;
  accept?: string;
  maxFiles?: number;
  maxSizeBytes?: number;
  uploadMode?: "on-submit" | "on-select";
  onUpload?: (file: File) => Promise<unknown>;
  disabled?: boolean;
  readOnly?: boolean;
  className?: string;
}

function getFileIcon(filename: string) {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  if (["png", "jpg", "jpeg", "webp", "gif", "svg"].includes(ext)) {
    return <FileImage className="size-3.5 text-blue-500 shrink-0" />;
  }
  if (["xlsx", "xls", "csv"].includes(ext)) {
    return <FileSpreadsheet className="size-3.5 text-emerald-500 shrink-0" />;
  }
  if (["zip", "tar", "gz", "7z", "rar"].includes(ext)) {
    return <FileArchive className="size-3.5 text-amber-500 shrink-0" />;
  }
  if (["json", "xml", "html", "js", "ts", "tsx"].includes(ext)) {
    return <FileCode className="size-3.5 text-purple-500 shrink-0" />;
  }
  if (["pdf", "doc", "docx", "txt", "md"].includes(ext)) {
    return <FileText className="size-3.5 text-primary shrink-0" />;
  }
  return <File className="size-3.5 text-muted-foreground shrink-0" />;
}

const fileKeyCache = new WeakMap<object, string>();
let fileKeyCounter = 0;

function getFileKey(file: MultiFileItem): string {
  const cached = fileKeyCache.get(file);
  if (cached) return cached;
  const lastMod = "lastModified" in file ? file.lastModified : 0;
  const key = `${file.name}-${file.size}-${lastMod}-${++fileKeyCounter}`;
  fileKeyCache.set(file, key);
  return key;
}

function SortableFileRow({
  file,
  idx,
  total,
  readOnly,
  disabled,
  onMove,
  onRemove,
}: {
  file: MultiFileItem;
  idx: number;
  total: number;
  readOnly: boolean;
  disabled: boolean;
  onMove: (from: number, to: number) => void;
  onRemove: (idx: number) => void;
}) {
  const id = getFileKey(file);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: readOnly || disabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <Card
      ref={setNodeRef}
      style={style}
      size="sm"
      className={cn(
        "flex-row items-center justify-between gap-2 px-2.5 py-1.5 text-xs shadow-none",
        isDragging && "opacity-75 ring-2 ring-primary/40",
      )}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <button
          type="button"
          aria-label={`Drag to reorder ${file.name}`}
          disabled={readOnly || disabled}
          className="flex items-center gap-1 text-muted-foreground/70 hover:text-foreground shrink-0 cursor-grab active:cursor-grabbing"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-3.5" />
          <span className="font-mono text-[10px] font-semibold text-muted-foreground w-4 text-center">
            #{idx + 1}
          </span>
        </button>

        {getFileIcon(file.name)}

        <span className="font-mono text-xs font-medium text-foreground truncate min-w-0">
          {file.name}
        </span>

        <span className="font-mono text-[10px] text-muted-foreground shrink-0">
          ({formatBytes(file.size)})
        </span>
        {"uploaded" in file && file.uploaded && (
          <Badge
            variant="outline"
            className="gap-0.5 font-mono text-[9px] px-1 py-0 text-emerald-600 dark:text-emerald-400 border-emerald-500/40 shrink-0"
          >
            <Check className="size-2.5" />
            <span>Uploaded</span>
          </Badge>
        )}
      </div>

      {!readOnly && !disabled && (
        <div className="flex items-center gap-0.5 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={idx === 0}
            onClick={() => onMove(idx, idx - 1)}
            className="size-6 text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
            title="Move up in order"
            aria-label={`Move ${file.name} up`}
          >
            <ArrowUp className="size-3" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={idx === total - 1}
            onClick={() => onMove(idx, idx + 1)}
            className="size-6 text-muted-foreground hover:text-foreground disabled:opacity-30 cursor-pointer"
            title="Move down in order"
            aria-label={`Move ${file.name} down`}
          >
            <ArrowDown className="size-3" />
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => onRemove(idx)}
            className="size-6 text-muted-foreground hover:text-destructive cursor-pointer ml-1"
            title="Remove file"
            aria-label={`Remove ${file.name}`}
          >
            <Trash2 className="size-3" />
          </Button>
        </div>
      )}
    </Card>
  );
}

export function MultiFileSortableField({
  id,
  value,
  onChange,
  onError,
  error,
  accept,
  maxFiles,
  maxSizeBytes,
  uploadMode = "on-submit",
  onUpload,
  disabled = false,
  readOnly = false,
  className,
}: MultiFileSortableFieldProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const files: MultiFileItem[] = (() => {
    if (!value) return [];
    if (value instanceof FileList) return Array.from(value);
    if (Array.isArray(value)) {
      return value.filter(
        (f) => f instanceof File || (f && typeof f === "object" && "name" in f),
      );
    }
    if ((value as unknown) instanceof File) return [value as File];
    return [];
  })();

  const handleFilesAdded = async (newFileList: FileList | File[]) => {
    const valid: File[] = [];
    const errors: string[] = [];
    for (const file of Array.from(newFileList)) {
      const err = validateFileCandidate(file, { accept, maxSizeBytes });
      if (err) {
        errors.push(err);
        toast.error(err);
      } else {
        valid.push(file);
      }
    }
    if (errors.length > 0) {
      onError?.(errors[0]);
    }
    if (valid.length === 0) return;

    const remainingSlots = maxFiles
      ? Math.max(0, maxFiles - files.length)
      : valid.length;
    if (maxFiles && valid.length > remainingSlots) {
      const limitMsg = `Maximum ${maxFiles} files allowed`;
      onError?.(limitMsg);
      toast.warning(limitMsg);
    } else if (errors.length === 0) {
      onError?.(null);
    }
    const candidates = valid.slice(0, remainingSlots);
    if (candidates.length === 0) return;

    if (uploadMode === "on-select") {
      setIsUploading(true);
      try {
        const uploaded = await Promise.all(
          candidates.map((file) => uploadSelectedFile(file, onUpload)),
        );
        onChange([...files, ...uploaded]);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "File upload failed";
        onError?.(message);
        toast.error(message);
      } finally {
        setIsUploading(false);
      }
      return;
    }

    onChange([...files, ...candidates]);
  };

  const moveItem = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= files.length) return;
    onChange(arrayMove(files, fromIndex, toIndex));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = files.findIndex((f) => getFileKey(f) === active.id);
    const newIndex = files.findIndex((f) => getFileKey(f) === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      onChange(arrayMove(files, oldIndex, newIndex));
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (disabled || readOnly) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFilesAdded(e.dataTransfer.files);
    }
  };

  return (
    <div className={cn("space-y-3 font-sans min-w-0", className)}>
      <input
        ref={fileInputRef}
        id={id}
        type="file"
        multiple
        accept={accept}
        disabled={disabled || readOnly}
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleFilesAdded(e.target.files);
          }
          e.target.value = "";
        }}
        tabIndex={-1}
      />

      <div
        role="button"
        tabIndex={disabled || readOnly ? -1 : 0}
        aria-invalid={Boolean(error)}
        aria-label="Upload multiple attachments"
        onKeyDown={(e) => {
          if (disabled || readOnly) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onClick={() => !disabled && !readOnly && fileInputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={cn(
          "flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border/80 bg-muted/20 px-4 py-3.5 text-center cursor-pointer transition-colors outline-none",
          "hover:border-primary/50 hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-ring",
          error && "border-destructive bg-destructive/5",
          isDragOver && "border-primary bg-primary/5 ring-2 ring-primary/20",
          disabled && "opacity-50 cursor-not-allowed",
        )}
      >
        <Upload className="size-4 text-muted-foreground" />
        <p className="text-xs text-foreground font-medium">
          {isUploading
            ? "Uploading selected files..."
            : "Click to upload multiple attachments or drag & drop"}
        </p>
        <p className="text-[10px] text-muted-foreground font-mono">
          {accept
            ? `Accepted: ${accept}`
            : "PDF, Images, Spreadsheets, XML, JSON"}
          {maxFiles ? ` • Up to ${maxFiles} files` : ""}
          {maxSizeBytes ? ` • Max ${formatBytes(maxSizeBytes)} each` : ""}
          {uploadMode === "on-select"
            ? " • Uploads on select"
            : " • Uploads on submit"}
        </p>
      </div>

      {files.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs px-1">
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
              <span className="font-semibold text-foreground">
                {files.length}
              </span>
              <span>
                {files.length === 1
                  ? "file selected"
                  : "files selected (Drag or use arrows to reorder)"}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() =>
                  onChange(
                    [...files].sort((a, b) => a.name.localeCompare(b.name)),
                  )
                }
                className="h-6 px-1.5 text-[10px] gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
                title="Sort files alphabetically (A-Z)"
              >
                <ArrowDownAZ className="size-3" />
                <span>Sort A-Z</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() =>
                  onChange([...files].sort((a, b) => a.size - b.size))
                }
                className="h-6 px-1.5 text-[10px] gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
                title="Sort by file size (Smallest first)"
              >
                <ArrowUpDown className="size-3" />
                <span>By Size</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => {
                  onChange([]);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="h-6 px-1.5 text-[10px] text-destructive hover:bg-destructive/10 cursor-pointer"
                title="Clear all uploaded files"
              >
                <span>Clear All</span>
              </Button>
            </div>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={files.map(getFileKey)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-1.5">
                {files.map((file, idx) => (
                  <SortableFileRow
                    key={getFileKey(file)}
                    file={file}
                    idx={idx}
                    total={files.length}
                    readOnly={readOnly}
                    disabled={disabled}
                    onMove={moveItem}
                    onRemove={(index) =>
                      onChange(files.filter((_, i) => i !== index))
                    }
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </div>
      )}
    </div>
  );
}
