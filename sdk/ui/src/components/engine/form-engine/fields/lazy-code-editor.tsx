import * as React from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { CodeEditorFieldProps } from "./code-editor-field";

const CodeEditorImpl = React.lazy(() =>
  import("./code-editor-field").then((m) => ({ default: m.CodeEditorField })),
);

export function LazyCodeEditorField(props: CodeEditorFieldProps) {
  return (
    <React.Suspense
      fallback={<Skeleton className="h-[236px] w-full rounded-md" />}
    >
      <CodeEditorImpl {...props} />
    </React.Suspense>
  );
}
