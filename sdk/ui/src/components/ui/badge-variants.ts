import { cva } from "class-variance-authority"

export const badgeVariants = cva(
  "inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-mono font-medium transition-colors focus:outline-none focus:ring-1 focus:ring-ring",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground",
        secondary:
          "bg-secondary text-secondary-foreground",
        destructive:
          "bg-destructive/10 text-destructive",
        outline:
          "border border-border text-foreground",
        subtle:
          "bg-muted/70 text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "subtle",
    },
  }
)
