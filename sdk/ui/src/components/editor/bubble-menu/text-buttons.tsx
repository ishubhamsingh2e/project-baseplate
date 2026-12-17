import type { Editor } from "@tiptap/react";

import { Button, ButtonGroup } from "../ui";
import { getTextItems } from "./text-items";
import { useEditorState, shallowEqual } from "./utils";

export const TextButtons = ({ editor }: { editor: Editor }) => {
  const editorState = useEditorState(
    editor,
    (ed) => ({
      isBold: ed.isActive("bold"),
      isCode: ed.isActive("code"),
      isItalic: ed.isActive("italic"),
      isStrike: ed.isActive("strike"),
      isUnderline: ed.isActive("underline"),
    }),
    shallowEqual,
  );

  return (
    <ButtonGroup>
      {getTextItems(editor).map((item) => (
        <Button
          key={item.mark}
          active={item.isActive(editorState)}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => item.command(editor)}
        >
          {item.icon}
        </Button>
      ))}
    </ButtonGroup>
  );
};
