import * as React from "react"
import { Toast as ToastPrimitive } from "@base-ui/react/toast"
import { cva, type VariantProps } from "class-variance-authority"

export const baseToastManager = ToastPrimitive.createToastManager()

type ToastAddOptions = Parameters<typeof baseToastManager.add>[0]

export type ToastVariant =
  | "default"
  | "success"
  | "info"
  | "warning"
  | "error"
  | "loading"

export type ToastOptions = Omit<ToastAddOptions, "title" | "type">

function showToast(
  title: React.ReactNode,
  options?: Omit<ToastAddOptions, "title">
) {
  return baseToastManager.add({
    title,
    ...options,
  })
}

function createTypedToast(type: Exclude<ToastVariant, "default">) {
  return (title: React.ReactNode, options?: ToastOptions) =>
    baseToastManager.add({
      title,
      type,
      ...options,
    })
}

export const toast = Object.assign(showToast, {
  success: createTypedToast("success"),
  warning: createTypedToast("warning"),
  error: createTypedToast("error"),
  info: createTypedToast("info"),
  loading: createTypedToast("loading"),
  add: baseToastManager.add,
  close: baseToastManager.close,
  update: baseToastManager.update,
  promise: baseToastManager.promise,
})

export const toastVariants = cva(
  "group/toast pointer-events-auto absolute right-0 top-0 z-[calc(1000-var(--toast-index))] w-full origin-top rounded-md border bg-popover text-popover-foreground shadow-lg will-change-transform outline-none select-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
  {
    variants: {
      variant: {
        default: "border-border",
        success: "border-border",
        warning: "border-border",
        error: "border-border",
        info: "border-border",
        loading: "border-border",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export function resolveToastVariant(
  type: string | undefined
): NonNullable<VariantProps<typeof toastVariants>["variant"]> {
  if (
    type === "success" ||
    type === "warning" ||
    type === "error" ||
    type === "info" ||
    type === "loading"
  ) {
    return type
  }
  return "default"
}

export const createToastManager = ToastPrimitive.createToastManager
export const useToastManager = ToastPrimitive.useToastManager
export const toastManager = baseToastManager
