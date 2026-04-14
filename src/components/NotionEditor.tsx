"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Link from "@tiptap/extension-link";
import CharacterCount from "@tiptap/extension-character-count";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Highlight from "@tiptap/extension-highlight";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Image from "@tiptap/extension-image";
import Typography from "@tiptap/extension-typography";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { common, createLowlight } from "lowlight";
import {
  Bold, Italic, Underline as UnderlineIcon, Strikethrough, Code,
  Heading1, Heading2, Heading3, List, ListOrdered, CheckSquare,
  Quote, Minus, Link as LinkIcon, Image as ImageIcon,
  Highlighter, Code2, Type,
  AlignLeft, AlignCenter, AlignRight,
} from "lucide-react";

const lowlight = createLowlight(common);

// ── Types ─────────────────────────────────────────────────────────────────────

interface NotionEditorProps {
  content?: string;
  onUpdate?: (html: string, text: string) => void;
  placeholder?: string;
  editable?: boolean;
  className?: string;
  autoFocus?: boolean;
}

// ── Slash Command Items ───────────────────────────────────────────────────────

interface SlashItem {
  title: string;
  description: string;
  icon: React.ReactNode;
  command: (editor: Editor) => void;
  category: string;
}

const SLASH_ITEMS: SlashItem[] = [
  {
    title: "Text", description: "Plain text block", category: "Basic",
    icon: <Type className="w-4 h-4" />,
    command: (e) => e.chain().focus().setParagraph().run(),
  },
  {
    title: "Heading 1", description: "Large section heading", category: "Basic",
    icon: <Heading1 className="w-4 h-4" />,
    command: (e) => e.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    title: "Heading 2", description: "Medium section heading", category: "Basic",
    icon: <Heading2 className="w-4 h-4" />,
    command: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    title: "Heading 3", description: "Small section heading", category: "Basic",
    icon: <Heading3 className="w-4 h-4" />,
    command: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    title: "Bullet List", description: "Unordered list", category: "Lists",
    icon: <List className="w-4 h-4" />,
    command: (e) => e.chain().focus().toggleBulletList().run(),
  },
  {
    title: "Numbered List", description: "Ordered list", category: "Lists",
    icon: <ListOrdered className="w-4 h-4" />,
    command: (e) => e.chain().focus().toggleOrderedList().run(),
  },
  {
    title: "To-do List", description: "Task checklist", category: "Lists",
    icon: <CheckSquare className="w-4 h-4" />,
    command: (e) => e.chain().focus().toggleTaskList().run(),
  },
  {
    title: "Quote", description: "Blockquote", category: "Blocks",
    icon: <Quote className="w-4 h-4" />,
    command: (e) => e.chain().focus().toggleBlockquote().run(),
  },
  {
    title: "Code Block", description: "Code with syntax highlighting", category: "Blocks",
    icon: <Code2 className="w-4 h-4" />,
    command: (e) => e.chain().focus().toggleCodeBlock().run(),
  },
  {
    title: "Divider", description: "Horizontal separator", category: "Blocks",
    icon: <Minus className="w-4 h-4" />,
    command: (e) => e.chain().focus().setHorizontalRule().run(),
  },
  {
    title: "Image", description: "Embed an image from URL", category: "Blocks",
    icon: <ImageIcon className="w-4 h-4" />,
    command: (e) => {
      const url = window.prompt("Enter image URL");
      if (url && url.trim()) {
        e.chain().focus().setImage({ src: url.trim() }).run();
      }
    },
  },
  {
    title: "Link", description: "Insert a hyperlink", category: "Blocks",
    icon: <LinkIcon className="w-4 h-4" />,
    command: (e) => {
      const url = window.prompt("Enter URL", "https://");
      if (url && url.trim() && url !== "https://") {
        const text = window.prompt("Link text", url.trim());
        e.chain().focus()
          .insertContent(`<a href="${url.trim()}">${text || url.trim()}</a>`)
          .run();
      }
    },
  },
];

// ── Slash Command Extension ──────────────────────────────────────────────────

const slashPluginKey = new PluginKey("slashCommand");

const SlashCommandExtension = Extension.create({
  name: "slashCommand",

  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin({
        key: slashPluginKey,
        props: {
          handleKeyDown(_view, event) {
            if (event.key === "/") {
              const { from } = editor.state.selection;
              const textBefore = editor.state.doc.textBetween(
                Math.max(0, from - 1), from, "\n"
              );
              if (from === 1 || textBefore === "" || textBefore === " " || textBefore === "\n") {
                setTimeout(() => {
                  window.dispatchEvent(new CustomEvent("slash-command-open", {
                    detail: { from },
                  }));
                }, 10);
              }
            }
            return false;
          },
        },
      }),
    ];
  },
});

// ── Selection Toolbar ───────────────────────────────────────────────────────

function SelectionToolbar({
  editor,
  onLink,
}: {
  editor: Editor;
  onLink: () => void;
}) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!editor) return;

    const update = () => {
      const { from, to, empty } = editor.state.selection;
      if (empty || from === to) {
        setCoords(null);
        return;
      }
      const domSel = window.getSelection();
      if (!domSel || domSel.rangeCount === 0) {
        setCoords(null);
        return;
      }
      const range = domSel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const rootEl = editor.view.dom.closest(".notion-editor-root");
      if (!rootEl) return;
      const rootRect = rootEl.getBoundingClientRect();
      const toolbarW = 340;
      let left = rect.left + rect.width / 2 - rootRect.left - toolbarW / 2;
      left = Math.max(4, Math.min(left, rootRect.width - toolbarW - 4));
      setCoords({
        top: rect.top - rootRect.top - 44,
        left,
      });
    };

    editor.on("selectionUpdate", update);
    const onBlur = () => setCoords(null);
    editor.on("blur", onBlur);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("blur", onBlur);
    };
  }, [editor]);

  if (!coords) return null;

  return (
    <div
      ref={toolbarRef}
      className="absolute z-50 flex items-center gap-0.5 px-1.5 py-1 rounded-lg border border-[rgba(255,255,255,0.12)] bg-[#1a1a1a] shadow-2xl"
      style={{ top: coords.top, left: coords.left }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <BubbleBtn onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive("bold")} title="Bold">
        <Bold className="w-3.5 h-3.5" />
      </BubbleBtn>
      <BubbleBtn onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive("italic")} title="Italic">
        <Italic className="w-3.5 h-3.5" />
      </BubbleBtn>
      <BubbleBtn onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive("underline")} title="Underline">
        <UnderlineIcon className="w-3.5 h-3.5" />
      </BubbleBtn>
      <BubbleBtn onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive("strike")} title="Strikethrough">
        <Strikethrough className="w-3.5 h-3.5" />
      </BubbleBtn>
      <BubbleBtn onClick={() => editor.chain().focus().toggleCode().run()} active={editor.isActive("code")} title="Inline code">
        <Code className="w-3.5 h-3.5" />
      </BubbleBtn>
      <BubbleBtn onClick={() => editor.chain().focus().toggleHighlight().run()} active={editor.isActive("highlight")} title="Highlight">
        <Highlighter className="w-3.5 h-3.5" />
      </BubbleBtn>
      <div className="w-px h-4 bg-[rgba(255,255,255,0.1)] mx-0.5" />
      <BubbleBtn onClick={onLink} active={editor.isActive("link")} title="Link">
        <LinkIcon className="w-3.5 h-3.5" />
      </BubbleBtn>
      <div className="w-px h-4 bg-[rgba(255,255,255,0.1)] mx-0.5" />
      <BubbleBtn onClick={() => editor.chain().focus().setTextAlign("left").run()} active={editor.isActive({ textAlign: "left" })} title="Align left">
        <AlignLeft className="w-3.5 h-3.5" />
      </BubbleBtn>
      <BubbleBtn onClick={() => editor.chain().focus().setTextAlign("center").run()} active={editor.isActive({ textAlign: "center" })} title="Align center">
        <AlignCenter className="w-3.5 h-3.5" />
      </BubbleBtn>
      <BubbleBtn onClick={() => editor.chain().focus().setTextAlign("right").run()} active={editor.isActive({ textAlign: "right" })} title="Align right">
        <AlignRight className="w-3.5 h-3.5" />
      </BubbleBtn>
    </div>
  );
}

// ── Slash Command Menu ──────────────────────────────────────────────────────

function SlashCommandMenu({
  editor,
  isOpen,
  onClose,
}: {
  editor: Editor;
  isOpen: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  const filtered = SLASH_ITEMS.filter(
    (item) =>
      item.title.toLowerCase().includes(query.toLowerCase()) ||
      item.description.toLowerCase().includes(query.toLowerCase())
  );

  useEffect(() => {
    if (!isOpen || !editor) return;
    const { view } = editor;
    const { from } = view.state.selection;
    const coords = view.coordsAtPos(from);
    const editorRect = view.dom.closest(".notion-editor-root")?.getBoundingClientRect();
    if (editorRect) {
      setPosition({
        top: coords.bottom - editorRect.top + 4,
        left: coords.left - editorRect.left,
      });
    }
  }, [isOpen, editor]);

  useEffect(() => {
    if (!isOpen || !editor) return;
    const handler = () => {
      const { from } = editor.state.selection;
      const text = editor.state.doc.textBetween(1, from, "\n");
      const lastSlash = text.lastIndexOf("/");
      if (lastSlash === -1) { onClose(); return; }
      const q = text.slice(lastSlash + 1);
      if (q.includes("\n") || q.length > 30) { onClose(); return; }
      setQuery(q);
      setSelectedIndex(0);
    };
    editor.on("update", handler);
    return () => { editor.off("update", handler); };
  }, [isOpen, editor, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); e.preventDefault(); return; }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => (i + 1) % Math.max(1, filtered.length));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) => (i - 1 + filtered.length) % Math.max(1, filtered.length));
        return;
      }
      if (e.key === "Enter" && filtered.length > 0) {
        e.preventDefault();
        selectItem(filtered[selectedIndex]);
        return;
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [isOpen, filtered, selectedIndex]);

  const selectItem = (item: SlashItem) => {
    const { from } = editor.state.selection;
    const text = editor.state.doc.textBetween(1, from, "\n");
    const lastSlash = text.lastIndexOf("/");
    if (lastSlash !== -1) {
      editor.chain().focus()
        .deleteRange({ from: lastSlash + 1, to: from })
        .run();
    }
    onClose();
    item.command(editor);
  };

  if (!isOpen || filtered.length === 0) return null;

  return (
    <div
      ref={menuRef}
      className="absolute z-50 w-[280px] max-h-[320px] overflow-y-auto rounded-xl border border-[rgba(255,255,255,0.1)] bg-[#1a1a1a] shadow-2xl py-1.5"
      style={{ top: position.top, left: Math.max(0, position.left) }}
    >
      <div className="px-3 py-1.5 text-[10px] font-medium text-[rgba(255,255,255,0.3)] uppercase tracking-wider">
        Blocks
      </div>
      {filtered.map((item, i) => (
        <button
          key={item.title}
          onClick={() => selectItem(item)}
          onMouseEnter={() => setSelectedIndex(i)}
          className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors ${
            i === selectedIndex
              ? "bg-[rgba(255,255,255,0.08)]"
              : "hover:bg-[rgba(255,255,255,0.04)]"
          }`}
        >
          <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.5)]">
            {item.icon}
          </div>
          <div className="min-w-0">
            <div className="text-[13px] text-white font-medium">{item.title}</div>
            <div className="text-[11px] text-[rgba(255,255,255,0.35)]">{item.description}</div>
          </div>
        </button>
      ))}
    </div>
  );
}

// ── Main Editor ──────────────────────────────────────────────────────────────

export default function NotionEditor({
  content = "",
  onUpdate,
  placeholder = "Start writing your note...",
  editable = true,
  className = "",
  autoFocus = true,
}: NotionEditorProps) {
  const [slashOpen, setSlashOpen] = useState(false);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        codeBlock: false,
        heading: { levels: [1, 2, 3] },
      }),
      Placeholder.configure({
        placeholder: ({ node }) => {
          if (node.type.name === "heading") return "Heading";
          return placeholder;
        },
      }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { class: "text-blue-400 underline cursor-pointer hover:text-blue-300" },
      }),
      CharacterCount,
      TaskList,
      TaskItem.configure({ nested: true }),
      Highlight.configure({ multicolor: true }),
      Underline,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Image.configure({ inline: false, allowBase64: true }),
      Typography,
      CodeBlockLowlight.configure({ lowlight }),
      SlashCommandExtension,
    ],
    content,
    editable,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: {
        class: [
          "prose prose-invert prose-sm max-w-none focus:outline-none min-h-[300px] px-10 py-6",
          // Typography
          "[&_h1]:text-[28px] [&_h1]:font-bold [&_h1]:text-white [&_h1]:mt-8 [&_h1]:mb-2 [&_h1]:leading-tight",
          "[&_h2]:text-[22px] [&_h2]:font-semibold [&_h2]:text-white [&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:leading-tight",
          "[&_h3]:text-[18px] [&_h3]:font-semibold [&_h3]:text-[rgba(255,255,255,0.9)] [&_h3]:mt-5 [&_h3]:mb-1",
          "[&_p]:text-[15px] [&_p]:leading-[1.7] [&_p]:text-[rgba(255,255,255,0.8)] [&_p]:my-1",
          // Lists
          "[&_ul]:my-1 [&_ol]:my-1 [&_li]:text-[15px] [&_li]:text-[rgba(255,255,255,0.8)] [&_li]:leading-[1.7]",
          // Task list - Notion-style checkboxes
          "[&_ul[data-type=taskList]]:list-none [&_ul[data-type=taskList]]:pl-0",
          "[&_ul[data-type=taskList]_li]:flex [&_ul[data-type=taskList]_li]:items-baseline [&_ul[data-type=taskList]_li]:gap-2",
          "[&_ul[data-type=taskList]_li_label]:flex [&_ul[data-type=taskList]_li_label]:items-center [&_ul[data-type=taskList]_li_label]:mr-1",
          "[&_ul[data-type=taskList]_li_label_input]:appearance-none [&_ul[data-type=taskList]_li_label_input]:w-4 [&_ul[data-type=taskList]_li_label_input]:h-4 [&_ul[data-type=taskList]_li_label_input]:border [&_ul[data-type=taskList]_li_label_input]:border-[rgba(255,255,255,0.3)] [&_ul[data-type=taskList]_li_label_input]:rounded [&_ul[data-type=taskList]_li_label_input]:bg-transparent [&_ul[data-type=taskList]_li_label_input]:cursor-pointer [&_ul[data-type=taskList]_li_label_input]:checked:bg-blue-500 [&_ul[data-type=taskList]_li_label_input]:checked:border-blue-500",
          "[&_ul[data-type=taskList]_li[data-checked=true]_div_p]:line-through [&_ul[data-type=taskList]_li[data-checked=true]_div_p]:text-[rgba(255,255,255,0.35)]",
          // Blockquote
          "[&_blockquote]:border-l-[3px] [&_blockquote]:border-[rgba(255,255,255,0.2)] [&_blockquote]:pl-4 [&_blockquote]:text-[rgba(255,255,255,0.6)] [&_blockquote]:italic [&_blockquote]:my-3",
          // Code
          "[&_code]:bg-[rgba(255,255,255,0.08)] [&_code]:text-[#e06c75] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-[13px] [&_code]:font-mono",
          "[&_pre]:bg-[#1e1e2e] [&_pre]:rounded-lg [&_pre]:p-4 [&_pre]:my-3 [&_pre_code]:bg-transparent [&_pre_code]:text-[rgba(255,255,255,0.85)] [&_pre_code]:p-0",
          // Image
          "[&_img]:rounded-lg [&_img]:max-w-full [&_img]:my-3",
          // HR
          "[&_hr]:border-[rgba(255,255,255,0.08)] [&_hr]:my-6",
          // Links
          "[&_a]:text-blue-400 [&_a]:no-underline [&_a]:hover:underline",
          // Mark / highlight
          "[&_mark]:bg-yellow-500/30 [&_mark]:text-white",
          // Placeholder
          "[&_p.is-editor-empty:first-child::before]:text-[rgba(255,255,255,0.25)] [&_p.is-editor-empty:first-child::before]:float-left [&_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)] [&_p.is-editor-empty:first-child::before]:pointer-events-none [&_p.is-editor-empty:first-child::before]:h-0",
          // Selection
          "[&_.ProseMirror-selectednode]:outline [&_.ProseMirror-selectednode]:outline-2 [&_.ProseMirror-selectednode]:outline-blue-500/50 [&_.ProseMirror-selectednode]:rounded",
          // Scrollbar
          "[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[rgba(255,255,255,0.1)] [&::-webkit-scrollbar-thumb]:rounded-full",
        ].join(" "),
      },
    },
    onUpdate: ({ editor: ed }) => {
      onUpdate?.(ed.getHTML(), ed.getText());
    },
  });

  useEffect(() => {
    const handler = () => setSlashOpen(true);
    window.addEventListener("slash-command-open", handler);
    return () => window.removeEventListener("slash-command-open", handler);
  }, []);

  useEffect(() => {
    if (!slashOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest(".slash-menu-container")) setSlashOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [slashOpen]);

  const setLink = useCallback(() => {
    if (!editor) return;
    const prev = editor.getAttributes("link").href;
    const url = window.prompt("URL", prev || "https://");
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }, [editor]);

  if (!editor) return null;

  const chars = editor.storage.characterCount.characters();
  const words = editor.storage.characterCount.words();
  const isEmpty = editor.isEmpty;

  return (
    <div className={`notion-editor-root flex flex-col h-full bg-[#0f0f0f] relative ${className}`}>
      {/* Selection toolbar - appears on text selection */}
      {editable && <SelectionToolbar editor={editor} onLink={setLink} />}

      {/* Editor Content */}
      <div className="flex-1 min-h-0 overflow-y-auto relative">
        <EditorContent editor={editor} className="h-full" />

        {/* Empty state hint */}
        {isEmpty && editable && (
          <div className="absolute bottom-6 left-0 right-0 flex justify-center pointer-events-none">
            <span className="text-[12px] text-[rgba(255,255,255,0.15)]">
              Press <kbd className="px-1.5 py-0.5 rounded bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.3)] font-mono text-[11px]">/</kbd> for block commands
            </span>
          </div>
        )}
      </div>

      {/* Slash Command Menu */}
      <div className="slash-menu-container">
        <SlashCommandMenu
          editor={editor}
          isOpen={slashOpen}
          onClose={() => setSlashOpen(false)}
        />
      </div>

      {/* Status Bar - minimal */}
      <div className="flex items-center justify-between px-4 py-1.5 border-t border-[rgba(255,255,255,0.06)] shrink-0">
        <span className="text-[10px] text-[rgba(255,255,255,0.2)]">
          {words} words · {chars} chars
        </span>
      </div>
    </div>
  );
}

// ── Bubble Menu Button ───────────────────────────────────────────────────────

function BubbleBtn({
  onClick,
  active,
  title,
  children,
}: {
  onClick: () => void;
  active: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`p-1.5 rounded-md transition-all ${
        active
          ? "bg-[rgba(255,255,255,0.12)] text-white"
          : "text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.06)]"
      }`}
    >
      {children}
    </button>
  );
}
