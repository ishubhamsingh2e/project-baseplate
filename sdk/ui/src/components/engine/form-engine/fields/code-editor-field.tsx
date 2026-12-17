import { useEffect, useMemo, useRef, useState } from "react";
import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { json } from "@codemirror/lang-json";
import { javascript } from "@codemirror/lang-javascript";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { PostgreSQL, sql } from "@codemirror/lang-sql";
import { markdown } from "@codemirror/lang-markdown";
import { oneDark } from "@codemirror/theme-one-dark";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ArrowsOut,
  Check,
  Copy,
  Sparkle as FormatIcon,
} from "@phosphor-icons/react";
import { toast } from "@/components/ui/toast-api";
import { cn } from "@/lib/utils";

export type CodeLanguage =
  "json" | "javascript" | "html" | "css" | "sql" | "markdown";

export interface CodeEditorFieldProps {
  id?: string;
  value: string | undefined;
  onChange: (value: string) => void;
  language?: CodeLanguage;
  sqlSchema?: Record<string, readonly string[]>;
  readOnly?: boolean;
  disabled?: boolean;
  height?: string;
  hideToolbar?: boolean;
  onRunShortcut?: () => void;
  onInsertReady?: (insertFn: (snippet: string) => void) => void;
  className?: string;
}

const LANG_OPTIONS: { value: CodeLanguage; label: string }[] = [
  { value: "json", label: "JSON" },
  { value: "javascript", label: "JavaScript" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
  { value: "sql", label: "SQL" },
  { value: "markdown", label: "Markdown" },
];

function getLanguageExtension(
  lang: CodeLanguage,
  sqlSchema?: Record<string, readonly string[]>,
) {
  switch (lang) {
    case "json":
      return json();
    case "javascript":
      return javascript({ jsx: true, typescript: true });
    case "html":
      return html();
    case "css":
      return css();
    case "sql":
      return sql({
        dialect: PostgreSQL,
        schema: sqlSchema,
        upperCaseKeywords: true,
      });
    case "markdown":
      return markdown();
  }
}

function useIsDarkTheme(): boolean {
  const [isDark, setIsDark] = useState(() =>
    typeof document !== "undefined"
      ? document.documentElement.classList.contains("dark")
      : false,
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    const el = document.documentElement;
    const observer = new MutationObserver(() => {
      setIsDark(el.classList.contains("dark"));
    });
    observer.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

function CodeEditorSurface({
  id,
  value,
  onChange,
  lang,
  sqlSchema,
  isDark,
  readOnly,
  disabled,
  height,
  onRunShortcut,
  onInsertReady,
}: {
  id?: string;
  value: string;
  onChange: (val: string) => void;
  lang: CodeLanguage;
  sqlSchema?: Record<string, readonly string[]>;
  isDark: boolean;
  readOnly: boolean;
  disabled: boolean;
  height: string;
  onRunShortcut?: () => void;
  onInsertReady?: (insertFn: (snippet: string) => void) => void;
}) {
  const cmRef = useRef<ReactCodeMirrorRef>(null);
  const onRunRef = useRef(onRunShortcut);
  const onInsertRef = useRef(onInsertReady);

  useEffect(() => {
    onRunRef.current = onRunShortcut;
    onInsertRef.current = onInsertReady;
  }, [onRunShortcut, onInsertReady]);

  const extensions = useMemo(
    () => [getLanguageExtension(lang, sqlSchema)],
    [lang, sqlSchema],
  );

  return (
    <CodeMirror
      ref={cmRef}
      id={id}
      value={value}
      height={height}
      theme={isDark ? oneDark : "light"}
      extensions={extensions}
      editable={!readOnly && !disabled}
      readOnly={readOnly || disabled}
      basicSetup={{ autocompletion: true }}
      onCreateEditor={(view) => {
        onInsertRef.current?.((snippet: string) => {
          const { from, to } = view.state.selection.main;
          view.dispatch({
            changes: { from, to, insert: snippet },
            selection: { anchor: from + snippet.length },
          });
          view.focus();
        });
      }}
      onChange={onChange}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && onRunRef.current) {
          e.preventDefault();
          onRunRef.current();
          return;
        }
        if (e.key === "Escape") {
          (e.currentTarget as HTMLElement).blur();
        }
      }}
      className={cn(
        "text-xs font-mono",
        height === "100%" &&
          "h-full [&_.cm-editor]:h-full [&_.cm-scroller]:h-full",
      )}
    />
  );
}

export function CodeEditorField({
  id,
  value = "",
  onChange,
  language = "json",
  sqlSchema,
  readOnly = false,
  disabled = false,
  height = "200px",
  hideToolbar = false,
  onRunShortcut,
  onInsertReady,
  className,
}: CodeEditorFieldProps) {
  const [lang, setLang] = useState<CodeLanguage>(language);
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const isDark = useIsDarkTheme();

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(value || "{}");
      onChange(JSON.stringify(parsed, null, 2));
    } catch {
      toast.error("Invalid JSON — unable to format");
    }
  };

  return (
    <div
      className={cn(
        "overflow-hidden rounded-md border border-input bg-background font-sans",
        disabled && "opacity-60 pointer-events-none",
        className,
      )}
    >
      {!hideToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-2.5 py-1.5">
          <div className="flex items-center gap-2">
            <Select
              value={lang}
              onValueChange={(val) => val && setLang(val as CodeLanguage)}
              disabled={disabled}
            >
              <SelectTrigger
                aria-label="Code language"
                size="sm"
                className="h-6 w-28 bg-background font-mono text-[11px]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANG_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Badge variant="outline" className="font-mono text-[9px]">
              Esc to exit focus
            </Badge>
          </div>

          <div className="flex items-center gap-1">
            {lang === "json" && !readOnly && !disabled && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={handleFormatJson}
                className="h-6 gap-1 px-1.5 text-[11px] cursor-pointer"
                title="Format JSON"
              >
                <FormatIcon className="size-3" />
                <span>Format</span>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={handleCopy}
              aria-label="Copy code"
              title="Copy code"
              className="size-6 cursor-pointer"
            >
              {copied ? (
                <Check className="size-3 text-emerald-500" />
              ) : (
                <Copy className="size-3 text-muted-foreground" />
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setFullscreen(true)}
              aria-label="Open fullscreen code editor"
              title="Fullscreen"
              className="size-6 cursor-pointer"
            >
              <ArrowsOut className="size-3 text-muted-foreground" />
            </Button>
          </div>
        </div>
      )}

      <CodeEditorSurface
        id={id}
        value={value}
        onChange={onChange}
        lang={lang}
        sqlSchema={sqlSchema}
        isDark={isDark}
        readOnly={readOnly}
        disabled={disabled}
        height={height}
        onRunShortcut={onRunShortcut}
        onInsertReady={onInsertReady}
      />

      <Dialog open={fullscreen} onOpenChange={setFullscreen}>
        <DialogContent className="sm:max-w-4xl p-0 gap-0 overflow-hidden">
          <DialogHeader className="border-b border-border bg-muted/30 px-4 py-3">
            <DialogTitle className="font-mono text-xs">
              Code Editor ({lang.toUpperCase()})
            </DialogTitle>
          </DialogHeader>
          <div className="p-2">
            <CodeEditorSurface
              value={value}
              onChange={onChange}
              lang={lang}
              isDark={isDark}
              readOnly={readOnly}
              disabled={disabled}
              height="65vh"
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
