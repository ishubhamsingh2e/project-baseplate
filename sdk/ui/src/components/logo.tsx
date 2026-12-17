import * as React from "react";
import { cn } from "@/lib/utils";
import { themeConfig } from "../theme.config";

export function PlatformIcon({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const IconComponent = themeConfig.icon;
  return (
    <div
      {...props}
      className={cn(
        "bg-primary rounded-lg aspect-square flex items-center justify-center w-full size-8",
        className,
      )}
    >
      <IconComponent
        className="text-primary-foreground"
        weight={themeConfig.iconWeight}
        size={16}
      />
    </div>
  );
}

export default PlatformIcon;
