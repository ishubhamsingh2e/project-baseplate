import * as React from "react";
import { cn, highlightCode } from "@platform/ui";

export interface HighlightedCodeProps {
  code: string;
  language: string;
  className?: string;
}

/**
 * Renders syntax-highlighted code using the platform Shiki highlighter,
 * falling back to plain monospace text while the grammar loads.
 */
export function HighlightedCode({
  code,
  language,
  className,
}: HighlightedCodeProps) {
  const [lines, setLines] = React.useState<React.ReactNode[] | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    void highlightCode(code, language).then((result) => {
      if (!cancelled) {
        setLines(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [code, language]);

  return (
    <pre
      className={cn(
        "font-mono text-[11px] leading-relaxed text-foreground whitespace-pre",
        className,
      )}
    >
      <code>
        {lines
          ? lines.map((line, i) => (
              <React.Fragment key={i}>
                {line}
                {i < lines.length - 1 ? "\n" : null}
              </React.Fragment>
            ))
          : code}
      </code>
    </pre>
  );
}

export interface HighlightedCodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  language: string;
  rows?: number;
  placeholder?: string;
  className?: string;
}

/**
 * Editable monospace textarea layered over a synchronized Shiki highlight layer.
 */
export function HighlightedCodeEditor({
  value,
  onChange,
  language,
  rows = 8,
  placeholder,
  className,
}: HighlightedCodeEditorProps) {
  const preRef = React.useRef<HTMLPreElement>(null);
  const [lines, setLines] = React.useState<React.ReactNode[] | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    void highlightCode(value || " ", language).then((result) => {
      if (!cancelled) {
        setLines(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [value, language]);

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (preRef.current) {
      preRef.current.scrollTop = e.currentTarget.scrollTop;
      preRef.current.scrollLeft = e.currentTarget.scrollLeft;
    }
  };

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-md border border-input bg-surface-sunken focus-within:border-ring",
        className,
      )}
    >
      <pre
        ref={preRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden p-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-foreground"
      >
        <code>
          {lines
            ? lines.map((line, i) => (
                <React.Fragment key={i}>
                  {line}
                  {i < lines.length - 1 ? "\n" : null}
                </React.Fragment>
              ))
            : value}
          {value.endsWith("\n") ? "\n" : null}
        </code>
      </pre>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onScroll={handleScroll}
        rows={rows}
        spellCheck={false}
        placeholder={placeholder}
        className="relative z-10 block w-full resize-y bg-transparent p-2.5 font-mono text-xs leading-relaxed text-transparent caret-foreground outline-none selection:bg-primary/25"
      />
    </div>
  );
}
