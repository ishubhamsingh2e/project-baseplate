import * as React from "react";
import { isRouteErrorResponse, useNavigate, useRouteError } from "react-router";
import {
  AppIcon,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@platform/ui";
import {
  ArrowCounterClockwise,
  Check,
  Copy,
  House,
  WarningCircle,
} from "@phosphor-icons/react";

export function RouteErrorPage() {
  const error = useRouteError();
  const navigate = useNavigate();
  const [copied, setCopied] = React.useState(false);

  let statusLabel = "Application Error";
  let title = "Something went wrong";
  let message = "An unexpected error occurred while rendering this view.";
  let stack = "";

  if (isRouteErrorResponse(error)) {
    statusLabel = `${error.status} ${error.statusText || "Error"}`;
    title = error.status === 404 ? "Page not found" : "Request failed";
    message =
      typeof error.data === "string"
        ? error.data
        : (error.data as { message?: string } | undefined)?.message ?? message;
  } else if (error instanceof Error) {
    statusLabel = error.name || "Error";
    title = error.message || title;
    message = error.message;
    stack = error.stack ?? "";
  } else if (typeof error === "string") {
    title = error;
    message = error;
  }

  const detailsText = [statusLabel, message, stack].filter(Boolean).join("\n\n");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(detailsText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex h-full min-h-[420px] w-full items-center justify-center p-6">
      <Card className="w-full max-w-2xl border-destructive/30 shadow-sm">
        <CardHeader className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-destructive">
              <AppIcon
                icon={WarningCircle}
                size="lg"
                weight="duotone"
                color="danger"
              />
              <Badge variant="destructive" className="font-mono text-[11px]">
                {statusLabel}
              </Badge>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => void handleCopy()}
              className="gap-1.5 text-muted-foreground"
            >
              <AppIcon
                icon={copied ? Check : Copy}
                size={13}
                color="inherit"
              />
              <span>{copied ? "Copied" : "Copy details"}</span>
            </Button>
          </div>
          <CardTitle className="text-base font-semibold text-foreground break-words">
            {title}
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          {stack && (
            <pre className="max-h-64 overflow-auto rounded-lg border border-border bg-muted/60 p-3 font-mono text-[11px] leading-relaxed text-muted-foreground whitespace-pre-wrap break-all">
              {stack}
            </pre>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              onClick={() => window.location.reload()}
              className="gap-1.5"
            >
              <AppIcon icon={ArrowCounterClockwise} size="sm" color="inherit" />
              <span>Reload Page</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => navigate("/")}
              className="gap-1.5"
            >
              <AppIcon icon={House} size="sm" color="inherit" />
              <span>Back to Workspace</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <div className="flex h-full min-h-[420px] w-full items-center justify-center p-6">
      <Card className="w-full max-w-md text-center shadow-sm">
        <CardHeader className="space-y-2">
          <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <AppIcon
              icon={WarningCircle}
              size="lg"
              weight="duotone"
              color="muted"
            />
          </div>
          <CardTitle className="text-base font-semibold text-foreground">
            404 — Page Not Found
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">
            The requested route does not exist or its module is not enabled.
          </p>
          <Button
            type="button"
            size="sm"
            onClick={() => navigate("/")}
            className="gap-1.5"
          >
            <AppIcon icon={House} size="sm" color="inherit" />
            <span>Return to Workspace</span>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
