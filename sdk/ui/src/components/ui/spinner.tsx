import { cn } from "cn"
import { SpinnerGap as Loader2Icon } from "@phosphor-icons/react"
import { AppIcon, type AppIconProps } from "@/components/ui/icon"

function Spinner({ className, ...props }: Omit<AppIconProps, "icon">) {
  return (
    <AppIcon
      icon={Loader2Icon}
      size="md"
      color="inherit"
      data-slot="spinner"
      role="status"
      aria-label="Loading"
      className={cn("animate-spin", className)}
      {...props}
    />
  )
}

export { Spinner }
