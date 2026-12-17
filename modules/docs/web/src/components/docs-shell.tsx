import * as React from "react";
import { Link } from "react-router";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
  Alert,
  AlertDescription,
  AlertTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Badge,
  Button,
  ScrollArea,
  Separator,
  highlightCode,
  cn,
} from "@platform/ui";
import {
  ArrowLeft,
  ArrowRight,
  Code,
  Eye,
  FileTs,
  Info,
} from "@phosphor-icons/react";

export interface TocItem {
  id: string;
  label: string;
  depth?: 1 | 2;
}

function DocsTocSidebar({ toc }: { toc: TocItem[] }) {
  const [activeId, setActiveId] = React.useState<string>(toc[0]?.id ?? "");

  React.useEffect(() => {
    if (toc.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        }
      },
      { rootMargin: "-15% 0px -70% 0px", threshold: 0 },
    );

    for (const item of toc) {
      const el = document.getElementById(item.id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [toc]);

  const scrollToSection = (id: string) => {
    setActiveId(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <aside className="hidden w-48 shrink-0 xl:block">
      <div className="sticky top-6 space-y-3">
        <p className="text-xs font-semibold tracking-tight text-foreground">
          On This Page
        </p>
        <nav aria-label="On this page" className="flex flex-col gap-1">
          {toc.map((item) => {
            const isActive = activeId === item.id;
            return (
              <Button
                key={item.id}
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => scrollToSection(item.id)}
                className={cn(
                  "h-auto w-full justify-start whitespace-nowrap py-1 px-2 text-left text-xs cursor-pointer",
                  isActive
                    ? "font-medium text-foreground"
                    : "font-normal text-muted-foreground hover:text-foreground",
                  item.depth === 2 && "pl-5 text-[11px]",
                )}
              >
                {item.label}
              </Button>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}

export function DocsPageLayout({
  children,
  toc,
  className,
}: {
  children: React.ReactNode;
  toc: TocItem[];
  className?: string;
}) {
  return (
    <ScrollArea
      maskHeight={0}
      className={cn("h-full w-full overflow-x-hidden bg-background font-sans", className)}
    >
      <div className="mx-auto flex w-full max-w-5xl min-w-0 items-start gap-8 px-6 py-8 sm:px-8">
        <main className="min-w-0 flex-1 space-y-10 pb-16">{children}</main>
        <DocsTocSidebar toc={toc} />
      </div>
    </ScrollArea>
  );
}

export function DocsSteps({ children }: { children: React.ReactNode }) {
  return (
    <div className="ml-3.5 space-y-6 border-l border-border pl-6">
      {children}
    </div>
  );
}

export function DocsStep({
  step,
  title,
  description,
  children,
}: {
  step: number;
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="relative space-y-3">
      <span className="absolute -left-9.25 flex size-6 items-center justify-center rounded-full border border-border bg-muted font-mono text-xs font-semibold text-foreground">
        {step}
      </span>
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {description && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

export function DocsCallout({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <Alert className="bg-muted/30">
      <Info className="size-4 text-foreground" />
      {title && (
        <AlertTitle className="text-xs font-semibold">{title}</AlertTitle>
      )}
      <AlertDescription className="text-xs text-muted-foreground">
        {children}
      </AlertDescription>
    </Alert>
  );
}

export function DocsPager({
  prev,
  next,
}: {
  prev?: { label: string; to: string };
  next?: { label: string; to: string };
}) {
  return (
    <div className="flex items-center justify-between border-t border-border/60 pt-6">
      <div>
        {prev && (
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link to={prev.to} />}
            className="gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="size-3.5" />
            <span>{prev.label}</span>
          </Button>
        )}
      </div>
      <div>
        {next && (
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link to={next.to} />}
            className="gap-1.5 cursor-pointer"
          >
            <span>{next.label}</span>
            <ArrowRight className="size-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
}

export function DocsPageHeader({
  category = "Components",
  title,
  description,
  badges = [],
}: {
  category?: string;
  title: string;
  description: string;
  badges?: string[];
}) {
  return (
    <header className="space-y-3 border-b border-border/60 pb-6">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span>Docs</span>
        <span>/</span>
        <span className="font-medium text-foreground">{category}</span>
      </div>
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          {title}
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
      {badges.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {badges.map((badge) => (
            <Badge
              key={badge}
              variant="secondary"
              className="font-mono text-[10px]"
            >
              {badge}
            </Badge>
          ))}
        </div>
      )}
    </header>
  );
}

export const DocsSection = React.memo(function DocsSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 520px",
      }}
      className="scroll-mt-6 space-y-4"
    >
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          {title}
        </h2>
        {description && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      <Separator className="bg-border/60" />
      <div className="space-y-4">{children}</div>
    </section>
  );
});

export function DocsCodeBlock({
  code,
  language = "tsx",
  title,
  lineNumbers = true,
  className,
}: {
  code: string;
  language?: string;
  title?: string;
  lineNumbers?: boolean;
  className?: string;
}) {
  const [highlightedLines, setHighlightedLines] = React.useState<
    React.ReactNode[] | null
  >(null);

  React.useEffect(() => {
    let cancelled = false;
    highlightCode(code.trim(), language)
      .then((lines) => {
        if (!cancelled && lines) {
          setHighlightedLines(lines);
        }
      })
      .catch(() => {
        // Fallback to plain text if highlighter fails
      });
    return () => {
      cancelled = true;
    };
  }, [code, language]);

  const rawEntries = React.useMemo(() => {
    const counts = new Map<string, number>();
    return code
      .trim()
      .split("\n")
      .map((line, i) => {
        const seen = (counts.get(line) ?? 0) + 1;
        counts.set(line, seen);
        return {
          key: `${line.slice(0, 24)}#${seen}`,
          line,
          lineNumber: i + 1,
        };
      });
  }, [code]);

  return (
    <CodeBlock className={cn("bg-card", className)}>
      <CodeBlockHeader className="border-b border-border/50 bg-muted/30 pb-2.5">
        <CodeBlockTitle className="flex items-center gap-1.5 font-mono text-xs">
          <FileTs className="size-3.5 text-muted-foreground" />
          <span>{title || `${language}`}</span>
        </CodeBlockTitle>
        <CodeBlockActions className="static opacity-100">
          <CodeBlockCopyButton value={code.trim()} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent
        lineNumbers={false}
        className="max-h-115 text-xs leading-relaxed"
      >
        {highlightedLines
          ? rawEntries.map((entry, idx) => (
              <div key={`hl-${entry.key}`} className="flex gap-4">
                {lineNumbers && (
                  <span className="w-6 shrink-0 select-none text-right font-mono text-[11px] text-muted-foreground/50">
                    {entry.lineNumber}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  {highlightedLines[idx] ?? entry.line}
                </span>
              </div>
            ))
          : rawEntries.map((entry) => (
              <div key={`plain-${entry.key}`} className="flex gap-4">
                {lineNumbers && (
                  <span className="w-6 shrink-0 select-none text-right font-mono text-[11px] text-muted-foreground/50">
                    {entry.lineNumber}
                  </span>
                )}
                <span className="min-w-0 flex-1">{entry.line}</span>
              </div>
            ))}
      </CodeBlockContent>
    </CodeBlock>
  );
}

function DeferredPreview({ children }: { children: React.ReactNode }) {
  const hostRef = React.useRef<HTMLDivElement>(null);
  const [hasEntered, setHasEntered] = React.useState(false);

  React.useEffect(() => {
    if (hasEntered) return;
    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setHasEntered(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setHasEntered(true);
          observer.disconnect();
        }
      },
      { rootMargin: "450px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasEntered]);

  return (
    <div ref={hostRef} className="min-h-65">
      {hasEntered ? (
        children
      ) : (
        <div className="flex h-65 items-center justify-center text-xs text-muted-foreground">
          Loading preview...
        </div>
      )}
    </div>
  );
}

export const ComponentPreview = React.memo(function ComponentPreview({
  code,
  codeTitle = "example.tsx",
  language = "tsx",
  toolbar,
  submittedPayload,
  children,
}: {
  code: string;
  codeTitle?: string;
  language?: string;
  toolbar?: React.ReactNode;
  submittedPayload?: unknown;
  children: React.ReactNode;
}) {
  const [activeTab, setActiveTab] = React.useState("preview");
  const [codeMounted, setCodeMounted] = React.useState(false);

  const handleTabChange = (next: string) => {
    setActiveTab(next);
    if (next === "code" && !codeMounted) {
      setCodeMounted(true);
    }
  };

  return (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <TabsList>
          <TabsTrigger value="preview" className="gap-1.5 cursor-pointer">
            <Eye className="size-3.5" />
            <span>Preview</span>
          </TabsTrigger>
          <TabsTrigger value="code" className="gap-1.5 cursor-pointer">
            <Code className="size-3.5" />
            <span>Code</span>
          </TabsTrigger>
        </TabsList>
        {toolbar && activeTab === "preview" && (
          <div className="flex items-center gap-2">{toolbar}</div>
        )}
      </div>

      <TabsContent value="preview" className="space-y-3">
        <div className="overflow-hidden rounded-lg border border-border bg-muted/20 p-4 sm:p-6">
          <DeferredPreview>{children}</DeferredPreview>
        </div>
        {submittedPayload !== undefined && submittedPayload !== null && (
          <div className="rounded-lg border border-border bg-card p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Submitted Backend Payload (JSON)
              </span>
              <Badge variant="outline" className="font-mono text-[10px]">
                Verified Clean
              </Badge>
            </div>
            <pre className="overflow-x-auto rounded-md bg-muted/50 p-2.5 font-mono text-xs text-foreground">
              {JSON.stringify(
                submittedPayload,
                (_key, val) =>
                  val instanceof File
                    ? { name: val.name, size: val.size, type: val.type }
                    : val,
                2,
              )}
            </pre>
          </div>
        )}
      </TabsContent>

      <TabsContent value="code">
        {codeMounted ? (
          <DocsCodeBlock code={code} language={language} title={codeTitle} />
        ) : null}
      </TabsContent>
    </Tabs>
  );
});
