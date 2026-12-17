import { useEffect, useMemo } from "react";
import {
  Link,
  RichTextEditor,
  TwitterEmbed,
  YouTubeEmbed,
} from "@/components/editor";
import { Callout } from "@/components/extensions/callout";
import { CalloutToolbar } from "@/components/extensions/callout/toolbar";
import { CodeBlock } from "@/components/extensions/code-block";
import {
  ImagePlaceholder,
  ResizableImage,
} from "@/components/extensions/image-placeholder";
import { ImagePlaceholderToolbar } from "@/components/extensions/image-placeholder/toolbar";
import { Markdown } from "@/components/extensions/markdown";
import { MarkdownToolbar } from "@/components/extensions/markdown/toolbar";
import { Mermaid } from "@/components/extensions/mermaid";
import { MermaidToolbar } from "@/components/extensions/mermaid/toolbar";
import { PasteCleanup } from "@/components/extensions/paste-cleanup";
import { Table } from "@/components/extensions/table";
import { TableHoverOverlay } from "@/components/extensions/table/table-hover-overlay";
import { TableToolbar } from "@/components/extensions/table/toolbar";
import { CharacterCount } from "@tiptap/extension-character-count";
import { Color } from "@tiptap/extension-color";
import { Highlight } from "@tiptap/extension-highlight";
import { Placeholder } from "@tiptap/extension-placeholder";
import { Subscript } from "@tiptap/extension-subscript";
import { Superscript } from "@tiptap/extension-superscript";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import { Underline } from "@tiptap/extension-underline";
import { useEditor, type Editor, type Extensions } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { cn } from "@/lib/utils";

import "@/components/editor/style.css";
import "@/components/extensions/callout/style.css";
import "@/components/extensions/code-block/style.css";
import "@/components/extensions/image-placeholder/style.css";
import "@/components/extensions/table/style.css";

export type WysiwygEditorPreset = "minimal" | "standard" | "comprehensive";

export interface WysiwygEditorFieldProps {
  id?: string;
  value: string | undefined;
  onChange: (html: string) => void;
  preset?: WysiwygEditorPreset;
  placeholder?: string;
  readOnly?: boolean;
  disabled?: boolean;
  className?: string;
}

function buildExtensions(
  preset: WysiwygEditorPreset,
  placeholder: string,
): Extensions {
  const base: Extensions = [
    StarterKit.configure({
      codeBlock: preset === "minimal" ? undefined : false,
      heading: {
        levels: preset === "comprehensive" ? [1, 2, 3, 4, 5, 6] : [1, 2, 3],
      },
      link: false,
      underline: false,
    }),
    Link,
    Underline,
    Placeholder.configure({ placeholder }),
    CharacterCount,
    PasteCleanup,
  ];

  if (preset === "minimal") {
    return base;
  }

  const standard: Extensions = [
    ...base,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ["heading", "paragraph"] }),
    CodeBlock,
  ];

  if (preset === "standard") {
    return standard;
  }

  return [
    ...standard,
    TextStyle,
    Color.configure({ types: ["textStyle"] }),
    Subscript,
    Superscript,
    TwitterEmbed,
    YouTubeEmbed,
    Callout,
    Mermaid,
    Table.configure({ resizable: true }),
    ResizableImage,
    ImagePlaceholder,
    Markdown.configure({ pasteMarkdown: true }),
  ];
}

function PresetToolbar({
  preset,
  editor,
}: {
  preset: WysiwygEditorPreset;
  editor: Editor | null;
}) {
  if (preset === "minimal") {
    return (
      <RichTextEditor.Toolbar>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.Bold />
          <RichTextEditor.Italic />
          <RichTextEditor.Underline />
          <RichTextEditor.Strikethrough />
        </RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.BulletList />
          <RichTextEditor.OrderedList />
        </RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.Link />
          <RichTextEditor.Unlink />
        </RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.Undo />
          <RichTextEditor.Redo />
        </RichTextEditor.ControlsGroup>
      </RichTextEditor.Toolbar>
    );
  }

  if (preset === "standard") {
    return (
      <RichTextEditor.Toolbar>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.Bold />
          <RichTextEditor.Italic />
          <RichTextEditor.Underline />
          <RichTextEditor.Strikethrough />
          <RichTextEditor.Code />
          <RichTextEditor.ClearFormatting />
        </RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.H1 />
          <RichTextEditor.H2 />
          <RichTextEditor.H3 />
        </RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.BulletList />
          <RichTextEditor.OrderedList />
          <RichTextEditor.Blockquote />
          <RichTextEditor.Hr />
        </RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.AlignLeft />
          <RichTextEditor.AlignCenter />
          <RichTextEditor.AlignRight />
        </RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.Link />
          <RichTextEditor.Unlink />
          <RichTextEditor.CodeBlock />
        </RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.Undo />
          <RichTextEditor.Redo />
        </RichTextEditor.ControlsGroup>
      </RichTextEditor.Toolbar>
    );
  }

  return (
    <RichTextEditor.Toolbar>
      <RichTextEditor.ControlsGroup>
        <RichTextEditor.Bold />
        <RichTextEditor.Italic />
        <RichTextEditor.Underline />
        <RichTextEditor.Strikethrough />
        <RichTextEditor.Code />
        <RichTextEditor.ClearFormatting />
      </RichTextEditor.ControlsGroup>
      <RichTextEditor.ControlsGroup>
        <RichTextEditor.H1 />
        <RichTextEditor.H2 />
        <RichTextEditor.H3 />
        <RichTextEditor.H4 />
        <RichTextEditor.H5 />
        <RichTextEditor.H6 />
      </RichTextEditor.ControlsGroup>
      <RichTextEditor.ControlsGroup>
        <RichTextEditor.BulletList />
        <RichTextEditor.OrderedList />
        <RichTextEditor.Blockquote />
        <RichTextEditor.Hr />
      </RichTextEditor.ControlsGroup>
      <RichTextEditor.ControlsGroup>
        <RichTextEditor.AlignLeft />
        <RichTextEditor.AlignCenter />
        <RichTextEditor.AlignRight />
        <RichTextEditor.AlignJustify />
      </RichTextEditor.ControlsGroup>
      <RichTextEditor.ControlsGroup>
        <RichTextEditor.Link />
        <RichTextEditor.Unlink />
      </RichTextEditor.ControlsGroup>
      <RichTextEditor.ControlsGroup>
        <RichTextEditor.Highlight />
        <RichTextEditor.Subscript />
        <RichTextEditor.Superscript />
        <RichTextEditor.CodeBlock />
      </RichTextEditor.ControlsGroup>
      <RichTextEditor.ControlsGroup>
        <RichTextEditor.YouTubeEmbed />
        <RichTextEditor.TwitterEmbed />
      </RichTextEditor.ControlsGroup>
      <RichTextEditor.ControlsGroup>
        <CalloutToolbar editor={editor} />
        <ImagePlaceholderToolbar editor={editor} />
        <TableToolbar editor={editor} />
        <MermaidToolbar editor={editor} />
        <MarkdownToolbar editor={editor} filename="document.md" />
      </RichTextEditor.ControlsGroup>
      <RichTextEditor.ControlsGroup>
        <RichTextEditor.Undo />
        <RichTextEditor.Redo />
      </RichTextEditor.ControlsGroup>
    </RichTextEditor.Toolbar>
  );
}

export function WysiwygEditorField({
  id,
  value = "",
  onChange,
  preset = "standard",
  placeholder = "Start typing...",
  readOnly = false,
  disabled = false,
  className,
}: WysiwygEditorFieldProps) {
  const extensions = useMemo(
    () => buildExtensions(preset, placeholder),
    [preset, placeholder],
  );

  const editor = useEditor({
    content: value || "",
    extensions,
    editable: !readOnly && !disabled,
    immediatelyRender: false,
    onUpdate: ({ editor: current }) => {
      onChange(current.getHTML());
    },
    shouldRerenderOnTransaction: false,
  });

  useEffect(() => {
    if (!editor) return;
    const nextEditable = !readOnly && !disabled;
    if (editor.isEditable !== nextEditable) {
      editor.setEditable(nextEditable);
    }
  }, [editor, readOnly, disabled]);

  useEffect(() => {
    if (!editor) return;
    const nextValue = value || "";
    if (!editor.isFocused && editor.getHTML() !== nextValue) {
      editor.commands.setContent(nextValue, { emitUpdate: false });
    }
  }, [editor, value]);

  return (
    <div id={id} className={cn("relative min-w-0", className)}>
      <RichTextEditor
        editor={editor}
        variant={preset === "minimal" ? "compact" : "default"}
        editable={!readOnly && !disabled}
      >
        <PresetToolbar preset={preset} editor={editor} />
        {preset !== "minimal" && <RichTextEditor.BubbleMenu editor={editor} />}
        <RichTextEditor.Content
          className={cn(
            "px-2",
            preset === "minimal" && "min-h-24",
            preset === "standard" && "min-h-36",
            preset === "comprehensive" && "min-h-56",
          )}
        />
        <RichTextEditor.Footer showWordCount />
      </RichTextEditor>
      {preset === "comprehensive" && <TableHoverOverlay editor={editor} />}
    </div>
  );
}
