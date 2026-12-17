import * as React from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { WysiwygEditorFieldProps } from "./wysiwyg-editor-field";

const WysiwygEditorImpl = React.lazy(() =>
  import("./wysiwyg-editor-field").then((m) => ({
    default: m.WysiwygEditorField,
  })),
);

export function LazyWysiwygEditorField(props: WysiwygEditorFieldProps) {
  return (
    <React.Suspense
      fallback={<Skeleton className="h-[190px] w-full rounded-md" />}
    >
      <WysiwygEditorImpl {...props} />
    </React.Suspense>
  );
}
