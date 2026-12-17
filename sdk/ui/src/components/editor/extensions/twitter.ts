import {
  createAtomBlockMarkdownSpec,
  Node,
  nodeInputRule,
  parseAttributes,
} from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { TwitterNodeView } from "../controls/twitter-control";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    twitter: {
      setTwitterEmbed: (tweetId: string) => ReturnType;
    };
  }
}

export const TwitterEmbed = Node.create({
  ...createAtomBlockMarkdownSpec({
    allowedAttributes: ["tweetId", "width", "height", "align"],
    nodeName: "twitter",
    parseAttributes: (text) => {
      const attrs = parseAttributes(text);
      for (const key of ["width", "height"]) {
        if (key in attrs) {
          attrs[key] = Number(attrs[key]);
        }
      }
      return attrs;
    },
    requiredAttributes: ["tweetId"],
  }),
  addAttributes() {
    return {
      align: {
        default: "center",
        parseHTML: (el: HTMLElement) => el.dataset.align || "center",
        renderHTML: (attrs: Record<string, unknown>) => ({
          "data-align": attrs.align,
        }),
      },
      height: {
        default: 400,
        parseHTML: (el: HTMLElement) =>
          el.dataset.height ? Number(el.dataset.height) : 400,
        renderHTML: (attrs: Record<string, unknown>) => ({
          "data-height": attrs.height,
        }),
      },
      tweetId: {
        default: null,
        parseHTML: (el: HTMLElement) => el.dataset.tweetId,
        renderHTML: (attrs: Record<string, unknown>) => ({
          "data-tweet-id": attrs.tweetId,
        }),
      },
      width: {
        default: 550,
        parseHTML: (el: HTMLElement) =>
          el.dataset.width ? Number(el.dataset.width) : 550,
        renderHTML: (attrs: Record<string, unknown>) => ({
          "data-width": attrs.width,
        }),
      },
    };
  },
  addCommands() {
    return {
      setTwitterEmbed:
        (tweetId: string) =>
        ({ commands }) =>
          commands.insertContent({
            attrs: { tweetId },
            type: "twitter",
          }),
    };
  },
  addInputRules() {
    return [
      nodeInputRule({
        find: /https?:\/\/(?:www\.)?(?:twitter\.com|x\.com)\/\w+\/status\/(\d+)/,
        getAttributes: (match: RegExpMatchArray) => ({ tweetId: match[1] }),
        type: this.type,
      }),
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(TwitterNodeView);
  },
  atom: true,
  draggable: true,
  group: "block",
  name: "twitter",
  parseHTML() {
    return [{ tag: 'div[data-type="twitter"]' }];
  },
  renderHTML({ node }: { node: { attrs: Record<string, unknown> } }) {
    return [
      "div",
      {
        "data-align": node.attrs.align,
        "data-height": node.attrs.height,
        "data-tweet-id": node.attrs.tweetId,
        "data-type": "twitter",
        "data-width": node.attrs.width,
      },
    ];
  },
});
