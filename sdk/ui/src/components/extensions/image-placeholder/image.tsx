"use client";

import { Image as TiptapImage } from "@tiptap/extension-image";
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
} from "@tiptap/react";
import type { NodeViewProps } from "@tiptap/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Copy,
  Maximize2,
  MoreHorizontal,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useToolbar } from "../core/context";
import { Button } from "../ui/button";
import { DropdownMenuContent } from "../ui/dropdown-content";
import { DropdownMenuItem } from "../ui/dropdown-item";
import { DropdownMenu } from "../ui/dropdown-menu";
import { DropdownMenuSeparator } from "../ui/dropdown-separator";
import { Separator } from "../ui/separator";

const RESIZE_CLASS =
  "ext-image-resize absolute inset-y-0 z-20 flex w-4 cursor-col-resize touch-none items-center";

const RESIZE_BAR_CLASS =
  "ext-image-resize-bar h-16 w-1 rounded-full bg-foreground/30 opacity-0 [transition:opacity_150ms_ease-out] group-hover/image:opacity-100 group-[.ext-image-view--resizing]/image:opacity-100";

const ResizableImageNode = ({
  node,
  editor,
  selected,
  deleteNode,
  updateAttributes,
  getPos,
}: NodeViewProps) => {
  const { labels } = useToolbar();
  const imageRef = useRef<HTMLImageElement | null>(null);
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const [resizing, setResizing] = useState(false);
  const resizeMetaRef = useRef<{
    position: "left" | "right";
    initialWidth: number;
    initialMouseX: number;
  }>({ position: "left", initialWidth: 0, initialMouseX: 0 });
  const [openedMore, setOpenedMore] = useState(false);
  const [actionBarRect, setActionBarRect] = useState<{
    top: number;
    right: number;
  } | null>(null);

  useEffect(() => {
    if (!selected || resizing) {
      return;
    }
    let frame = 0;
    const loop = () => {
      const el = nodeRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        setActionBarRect({ right: rect.right, top: rect.bottom + 12 });
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [selected, resizing]);

  const applyResizeDelta = (clientX: number) => {
    if (!resizing) return;
    const { position, initialMouseX, initialWidth } = resizeMetaRef.current;
    const dx =
      position === "left" ? initialMouseX - clientX : clientX - initialMouseX;
    const newWidth = Math.max(initialWidth + dx, 150);
    const parentWidth = nodeRef.current?.parentElement?.offsetWidth || 0;
    if (newWidth < parentWidth) {
      updateAttributes({ width: newWidth });
    }
  };

  const resize = (event: MouseEvent) => applyResizeDelta(event.clientX);

  const endResize = () => {
    setResizing(false);
    resizeMetaRef.current.initialMouseX = 0;
    resizeMetaRef.current.initialWidth = 0;
  };

  const beginResize = (position: "left" | "right", clientX: number) => {
    setResizing(true);
    resizeMetaRef.current = {
      position,
      initialMouseX: clientX,
      initialWidth: imageRef.current ? imageRef.current.offsetWidth : 0,
    };
  };

  const handleMouseDown =
    (position: "left" | "right") =>
    (event: React.MouseEvent<HTMLDivElement>) => {
      event.preventDefault();
      beginResize(position, event.clientX);
    };

  const handleTouchStart =
    (position: "left" | "right") => (event: React.TouchEvent) => {
      event.preventDefault();
      const touch = event.touches.item(0);
      if (touch) beginResize(position, touch.clientX);
    };

  const handleTouchMove = (event: TouchEvent) => {
    const touch = event.touches.item(0);
    if (touch) applyResizeDelta(touch.clientX);
  };

  const handleTouchEnd = endResize;

  const handlersRef = useRef({
    resize,
    endResize,
    handleTouchMove,
    handleTouchEnd,
  });
  useEffect(() => {
    handlersRef.current = {
      resize,
      endResize,
      handleTouchMove,
      handleTouchEnd,
    };
  });

  useEffect(() => {
    if (!resizing) return;
    const onMouseMove = (e: MouseEvent) => handlersRef.current.resize(e);
    const onMouseUp = () => handlersRef.current.endResize();
    const onTouchMove = (e: TouchEvent) =>
      handlersRef.current.handleTouchMove(e);
    const onTouchEnd = () => handlersRef.current.handleTouchEnd();

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd);
    window.addEventListener("touchcancel", onTouchEnd);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [resizing]);

  const duplicate = () => {
    const pos = getPos();
    if (typeof pos !== "number" || !editor || editor.isDestroyed) {
      return;
    }
    editor
      .chain()
      .focus()
      .insertContentAt(pos + node.nodeSize, node.toJSON())
      .run();
  };

  const viewClass = [
    "ext-image-view group/image",
    node.attrs.align === "left" ? "ext-image-view--left" : "",
    node.attrs.align === "center" ? "ext-image-view--center" : "",
    node.attrs.align === "right" ? "ext-image-view--right" : "",
    selected ? "ext-image-view--selected" : "",
    resizing ? "ext-image-view--resizing" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <NodeViewWrapper
        ref={nodeRef}
        className={viewClass}
        style={{ width: node.attrs.width }}
      >
        <img
          ref={imageRef}
          className="ext-image-view-img"
          src={node.attrs.src}
          alt={node.attrs.alt}
          title={node.attrs.title}
        />
        {node.attrs.title ? (
          <NodeViewContent className="ext-image-view-caption">
            {node.attrs.title}
          </NodeViewContent>
        ) : null}

        {editor?.isEditable && (
          <>
            <div
              role="presentation"
              className={`${RESIZE_CLASS} ext-image-resize--left left-0 justify-start`}
              onMouseDown={handleMouseDown("left")}
              onTouchStart={handleTouchStart("left")}
            >
              <div className={RESIZE_BAR_CLASS} />
            </div>
            <div
              role="presentation"
              className={`${RESIZE_CLASS} ext-image-resize--right right-0 justify-end`}
              onMouseDown={handleMouseDown("right")}
              onTouchStart={handleTouchStart("right")}
            >
              <div className={RESIZE_BAR_CLASS} />
            </div>
          </>
        )}
      </NodeViewWrapper>

      {editor?.isEditable &&
        selected &&
        actionBarRect &&
        !resizing &&
        createPortal(
          <div
            className="ext-image-actions ext-image-actions--floating fixed z-60 mt-0 gap-1 rounded-lg bg-popover p-1 text-popover-foreground opacity-100 shadow-[0_8px_30px_-12px_rgb(0_0_0/0.15)] ring-1 ring-border/60 flex items-center"
            style={{
              right: window.innerWidth - actionBarRect.right,
              top: actionBarRect.top,
            }}
          >
            <Button
              active={node.attrs.align === "left"}
              aria-label={labels.alignLeft}
              tooltip={labels.alignLeft}
              className="ext-image-action-btn"
              size="icon-sm"
              onClick={() => updateAttributes({ align: "left" })}
            >
              <AlignLeft />
            </Button>
            <Button
              active={node.attrs.align === "center"}
              aria-label={labels.alignCenter}
              tooltip={labels.alignCenter}
              className="ext-image-action-btn"
              size="icon-sm"
              onClick={() => updateAttributes({ align: "center" })}
            >
              <AlignCenter />
            </Button>
            <Button
              active={node.attrs.align === "right"}
              aria-label={labels.alignRight}
              tooltip={labels.alignRight}
              className="ext-image-action-btn"
              size="icon-sm"
              onClick={() => updateAttributes({ align: "right" })}
            >
              <AlignRight />
            </Button>
            <Separator orientation="vertical" />
            <DropdownMenu
              open={openedMore}
              onOpenChange={setOpenedMore}
              trigger={
                <Button
                  tooltip={labels.imageOptions}
                  className="ext-image-action-btn"
                  size="icon-sm"
                >
                  <MoreHorizontal />
                </Button>
              }
            >
              <DropdownMenuContent className="ext-image-more-content">
                <DropdownMenuItem onClick={duplicate}>
                  <Copy />
                  {labels.duplicate}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => updateAttributes({ width: "fit-content" })}
                >
                  <Maximize2 />
                  {labels.fullWidth}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  danger
                  onClick={() => {
                    setOpenedMore(false);
                    deleteNode();
                  }}
                >
                  <Trash2 />
                  {labels.deleteImage}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>,
          document.body,
        )}
    </>
  );
};

export const ResizableImage = TiptapImage.extend({
  addAttributes() {
    return {
      align: { default: "center" },
      alt: { default: null },
      height: { default: null },
      src: { default: null },
      title: { default: null },
      width: { default: "100%" },
    };
  },
  addNodeView: () => ReactNodeViewRenderer(ResizableImageNode),
}).configure({ allowBase64: true });
