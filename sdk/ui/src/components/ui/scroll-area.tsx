import * as React from "react"
import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area"
import { cn } from "@/lib/utils"
import { useTouchPrimary } from "@/hooks/use-has-primary-touch"

type Mask = {
  top: boolean
  bottom: boolean
  left: boolean
  right: boolean
}

export type ScrollAreaContextProps = {
  isTouch: boolean
  type: "auto" | "always" | "scroll" | "hover"
}

const ScrollAreaContext = React.createContext<ScrollAreaContextProps>({
  isTouch: false,
  type: "hover",
})

export interface ScrollAreaProps
  extends React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Root> {
  type?: "auto" | "always" | "scroll" | "hover"
  orientation?: "vertical" | "horizontal" | "both"
  viewportClassName?: string
  viewportStyle?: React.CSSProperties
  /**
   * `maskHeight` is the height of the mask in pixels.
   * pass `0` to disable the mask
   * @default 30
   */
  maskHeight?: number
  maskClassName?: string
  scrollBarClassName?: string
}

function getViewportDirectionClasses(
  orientation: ScrollAreaProps["orientation"],
  viewportClassName?: string,
  isTouch?: boolean,
) {
  if (isTouch) {
    return cn(
      "size-full",
      orientation === "horizontal"
        ? "overflow-x-auto !overflow-y-hidden"
        : orientation === "vertical"
          ? "overflow-y-auto !overflow-x-hidden"
          : "overflow-auto",
      viewportClassName,
    );
  }
  return cn(
    "focus-ring size-full rounded-[inherit]",
    orientation === "horizontal" && "!overflow-y-hidden",
    orientation === "vertical" && "!overflow-x-hidden",
    viewportClassName,
  );
}

function getViewportOverflowStyle(
  orientation: ScrollAreaProps["orientation"],
  viewportStyle?: React.CSSProperties,
): React.CSSProperties {
  return {
    ...(orientation === "horizontal" ? { overflowY: "hidden" } : undefined),
    ...(orientation === "vertical" ? { overflowX: "hidden" } : undefined),
    ...viewportStyle,
  };
}

function TouchScrollArea({
  forwardedRef,
  viewportRef,
  className,
  style,
  orientation,
  viewportStyle,
  viewportClassName,
  maskHeight,
  showMask,
  maskClassName,
  children,
  props,
}: {
  forwardedRef: React.ForwardedRef<HTMLDivElement>;
  viewportRef: React.RefObject<HTMLDivElement | null>;
  className?: React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Root>["className"];
  style?: React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Root>["style"];
  orientation: ScrollAreaProps["orientation"];
  viewportStyle?: React.CSSProperties;
  viewportClassName?: string;
  maskHeight: number;
  showMask: Mask;
  maskClassName?: string;
  children: React.ReactNode;
  props: React.HTMLAttributes<HTMLDivElement>;
}) {
  const divStyle = typeof style === "function" ? undefined : style;
  const divClassName = typeof className === "function" ? undefined : className;
  return (
    <div
      ref={forwardedRef}
      {...props}
      style={divStyle}
      role="group"
      data-slot="scroll-area"
      aria-roledescription="scroll area"
      className={cn("relative overflow-hidden", divClassName)}
    >
      <div
        ref={viewportRef}
        style={getViewportOverflowStyle(orientation, viewportStyle)}
        className={getViewportDirectionClasses(orientation, viewportClassName, true)}
      >
        {children}
      </div>
      {maskHeight > 0 && (
        <ScrollMask showMask={showMask} className={maskClassName} maskHeight={maskHeight} />
      )}
    </div>
  );
}

const ScrollArea = React.forwardRef<
  React.ComponentRef<typeof ScrollAreaPrimitive.Root>,
  ScrollAreaProps
>(
  (
    {
      className,
      children,
      type = "hover",
      orientation = "vertical",
      maskHeight = 30,
      maskClassName,
      viewportClassName,
      viewportStyle,
      scrollBarClassName,
      ...props
    },
    ref
  ) => {
    const [showMask, setShowMask] = React.useState<Mask>({
      top: false,
      bottom: false,
      left: false,
      right: false,
    })

    const viewportRef = React.useRef<HTMLDivElement>(null)
    const isTouch = useTouchPrimary()

    const checkScrollability = React.useCallback(() => {
      const element = viewportRef.current
      if (!element) return

      const {
        scrollTop,
        scrollLeft,
        scrollWidth,
        clientWidth,
        scrollHeight,
        clientHeight,
      } = element
      setShowMask((prev) => ({
        ...prev,
        top: scrollTop > 0,
        bottom: scrollTop + clientHeight < scrollHeight - 1,
        left: scrollLeft > 0,
        right: scrollLeft + clientWidth < scrollWidth - 1,
      }))
    }, [])

    React.useEffect(() => {
      if (typeof window === "undefined") return

      const element = viewportRef.current
      if (!element) return

      const controller = new AbortController()
      const { signal } = controller

      const resizeObserver = new ResizeObserver(checkScrollability)
      resizeObserver.observe(element)

      element.addEventListener("scroll", checkScrollability, { signal })
      window.addEventListener("resize", checkScrollability, { signal })

      checkScrollability()

      return () => {
        controller.abort()
        resizeObserver.disconnect()
      }
    }, [checkScrollability, isTouch])

    const contextValue = React.useMemo(
      () => ({ isTouch, type }),
      [isTouch, type],
    )

    const { style, ...touchProps } = props
    const showVertical = orientation === "vertical" || orientation === "both"
    const showHorizontal = orientation === "horizontal" || orientation === "both"

    return (
      <ScrollAreaContext.Provider value={contextValue}>
        {isTouch ? (
          <TouchScrollArea
            forwardedRef={ref as React.ForwardedRef<HTMLDivElement>}
            viewportRef={viewportRef}
            className={className}
            style={style}
            orientation={orientation}
            viewportStyle={viewportStyle}
            viewportClassName={viewportClassName}
            maskHeight={maskHeight}
            showMask={showMask}
            maskClassName={maskClassName}
            props={touchProps}
          >
            {children}
          </TouchScrollArea>
        ) : (
          <ScrollAreaPrimitive.Root
            ref={ref}
            data-slot="scroll-area"
            className={cn("relative overflow-hidden", className)}
            {...props}
          >
            <ScrollAreaPrimitive.Viewport
              ref={viewportRef}
              data-slot="scroll-area-viewport"
              style={getViewportOverflowStyle(orientation, viewportStyle)}
              className={getViewportDirectionClasses(orientation, viewportClassName)}
            >
              {children}
            </ScrollAreaPrimitive.Viewport>
            {showVertical && (
              <ScrollBar orientation="vertical" className={scrollBarClassName} />
            )}
            {showHorizontal && (
              <ScrollBar orientation="horizontal" className={scrollBarClassName} />
            )}
            {orientation === "both" && <ScrollAreaPrimitive.Corner />}
            {maskHeight > 0 && (
              <ScrollMask
                showMask={showMask}
                className={maskClassName}
                maskHeight={maskHeight}
              />
            )}
          </ScrollAreaPrimitive.Root>
        )}
      </ScrollAreaContext.Provider>
    )
  }
)

ScrollArea.displayName = "ScrollArea"

export interface ScrollBarProps
  extends React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Scrollbar> {
  thumbClassName?: string
}

const ScrollBar = React.forwardRef<
  React.ComponentRef<typeof ScrollAreaPrimitive.Scrollbar>,
  ScrollBarProps
>(({ className, thumbClassName, orientation = "vertical", ...props }, ref) => {
  const { isTouch, type } = React.useContext(ScrollAreaContext)

  if (isTouch) return null

  return (
    <ScrollAreaPrimitive.Scrollbar
      ref={ref}
      orientation={orientation}
      data-slot="scroll-area-scrollbar"
      className={cn(
        "hover:bg-muted dark:hover:bg-muted/50 flex touch-none p-px transition-[colors,opacity] duration-150 ease-out select-none",
        orientation === "vertical" && "h-full w-2.5 border-l border-l-transparent",
        orientation === "horizontal" &&
          "h-2.5 flex-col border-t border-t-transparent px-1 pr-1.25",
        type === "hover" && "opacity-0 data-[hovering]:opacity-100",
        type === "scroll" && "opacity-0 data-[scrolling]:opacity-100",
        className
      )}
      {...props}
    >
      <ScrollAreaPrimitive.Thumb
        data-slot="scroll-area-thumb"
        className={cn(
          "bg-border relative flex-1 rounded-full transition-[scale]",
          orientation === "vertical" && "my-1 active:scale-y-95",
          orientation === "horizontal" && "active:scale-x-98",
          thumbClassName
        )}
      />
    </ScrollAreaPrimitive.Scrollbar>
  )
})

ScrollBar.displayName = "ScrollBar"

const ScrollMask = ({
  showMask,
  maskHeight,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  showMask: Mask
  maskHeight: number
}) => {
  return (
    <>
      <div
        {...props}
        aria-hidden="true"
        style={
          {
            "--top-fade-height": showMask.top ? `${maskHeight}px` : "0px",
            "--bottom-fade-height": showMask.bottom ? `${maskHeight}px` : "0px",
          } as React.CSSProperties
        }
        className={cn(
          "pointer-events-none absolute inset-0 z-10",
          "before:absolute before:inset-x-0 before:top-0 before:transition-[height,opacity] before:duration-300 before:content-['']",
          "after:absolute after:inset-x-0 after:bottom-0 after:transition-[height,opacity] after:duration-300 after:content-['']",
          "before:h-(--top-fade-height) after:h-(--bottom-fade-height)",
          showMask.top ? "before:opacity-100" : "before:opacity-0",
          showMask.bottom ? "after:opacity-100" : "after:opacity-0",
          "before:from-background before:bg-gradient-to-b before:to-transparent",
          "after:from-background after:bg-gradient-to-t after:to-transparent",
          className
        )}
      />
      <div
        {...props}
        aria-hidden="true"
        style={
          {
            "--left-fade-width": showMask.left ? `${maskHeight}px` : "0px",
            "--right-fade-width": showMask.right ? `${maskHeight}px` : "0px",
          } as React.CSSProperties
        }
        className={cn(
          "pointer-events-none absolute inset-0 z-10",
          "before:absolute before:inset-y-0 before:left-0 before:transition-[width,opacity] before:duration-300 before:content-['']",
          "after:absolute after:inset-y-0 after:right-0 after:transition-[width,opacity] after:duration-300 after:content-['']",
          "before:w-(--left-fade-width) after:w-(--right-fade-width)",
          showMask.left ? "before:opacity-100" : "before:opacity-0",
          showMask.right ? "after:opacity-100" : "after:opacity-0",
          "before:from-background before:bg-gradient-to-r before:to-transparent",
          "after:from-background after:bg-gradient-to-l after:to-transparent",
          className
        )}
      />
    </>
  )
}

export { ScrollArea, ScrollBar }
