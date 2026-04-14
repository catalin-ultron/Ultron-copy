"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import { useEditor, EditorContent, BubbleMenu } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Link from "@tiptap/extension-link";
import CharacterCount from "@tiptap/extension-character-count";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Highlight from "@tiptap/extension-highlight";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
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
  Table as TableIcon, Highlighter, Code2, Type,
  Sparkles, Wand2, AlignLeft, AlignCenter, AlignRight,
  Loader2, ChevronRight, Pilcrow,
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
  command: (editor: any) => void;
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
    title: "Table", description: "Insert a table", category: "Blocks",
    icon: <TableIcon className="w-4 h-4" />,
    command: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    title: "Image", description: "Embed an image from URL", category: "Blocks",
    icon: <ImageIcon className="w-4 h-4" />,
    command: (e) => {
      const url = window.prompt("Image URL");
      if (url) e.chain().focus().setImage({ src: url }).run();
    },
  },
  {
    title: "Ask Ultron", description: "AI-generate content here", category: "AI",
    icon: <Sparkles className="w-4 h-4" />,
    command: () => {}, // handled specially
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
              // Only trigger at start of line or after whitespace
              if (from === 1 || textBefore === "" || textBefore === " " || textBefore === "\n") {
                // Dispatch custom event for React to catch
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

// ── Slash Command Menu Component ─────────────────────────────────────────────

function SlashCommandMenu({
  editor,
  isOpen,
  onClose,
  onAIPrompt,
}: {
  editor: any;
  isOpen: boolean;
  onClose: () => void;
  onAIPrompt: (fromSlash: boolean) => void;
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

  // Position the menu near the cursor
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

  // Track typing after /
  useEffect(() => {
    if (!isOpen || !editor) return;
    const handler = () => {
      const { from } = editor.state.selection;
      // Find the / character backwards
      const text = editor.state.doc.textBetween(1, from, "\n");
      const lastSlash = text.lastIndexOf("/");
      if (lastSlash === -1) { onClose(); return; }
      const q = text.slice(lastSlash + 1);
      if (q.includes("\n") || q.length > 30) { onClose(); return; }
      setQuery(q);
      setSelectedIndex(0);
    };
    editor.on("update", handler);
    return () => editor.off("update", handler);
  }, [isOpen, editor, onClose]);

  // Keyboard nav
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
    // Delete the /query text
    const { from } = editor.state.selection;
    const text = editor.state.doc.textBetween(1, from, "\n");
    const lastSlash = text.lastIndexOf("/");
    if (lastSlash !== -1) {
      editor.chain().focus()
        .deleteRange({ from: lastSlash + 1, to: from })
        .run();
    }
    onClose();

    if (item.title === "Ask Ultron") {
      onAIPrompt(true);
    } else {
      item.command(editor);
    }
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
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
            item.category === "AI"
              ? "bg-[rgba(139,92,246,0.15)] text-violet-400"
              : "bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.5)]"
          }`}>
            {item.icon}
          </div>
          <div className="min-w-0">
            <div className="text-[13px] text-white font-medium">{item.title}</div>
            <div className="text-[11px] text-[rgba(255,255,255,0.35)]">{item.description}</div>
          </div>
          {item.category === "AI" && (
            <ChevronRight className="w-3.5 h-3.5 text-violet-400 ml-auto shrink-0" />
          )}
        </button>
      ))}
    </div>
  );
}

// ── AI Inline Editor ─────────────────────────────────────────────────────────

function AIInlineEditor({
  editor,
  isOpen,
  onClose,
  mode,
}: {
  editor: any;
  isOpen: boolean;
  onClose: () => void;
  mode: "selection" | "generate";
}) {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [quickAction, setQuickAction] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setPrompt("");
      setQuickAction(null);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const runAction = async (action: string, instruction?: string) => {
    if (loading) return;
    setLoading(true);
    setQuickAction(action);

    try {
      let text = "";
      if (mode === "selection") {
        const { from, to } = editor.state.selection;
        text = editor.state.doc.textBetween(from, to, "\n");
      }

      const body: Record<string, string> = {
        text: text || " ",
        action,
      };
      if (instruction) body.instruction = instruction;
      if (action === "translate") body.language = instruction || "Spanish";

      const res = await fetch("/api/ai/editor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!res.ok) throw new Error("AI request failed");
      const data = await res.json();
      if (!data.result) throw new Error("Empty response");

      if (mode === "selection") {
        // Replace selected text
        const { from, to } = editor.state.selection;
        editor.chain().focus()
          .deleteRange({ from, to })
          .insertContentAt(from, data.result)
          .run();
      } else {
        // Insert at cursor
        editor.chain().focus()
          .insertContent(data.result)
          .run();
      }

      onClose();
    } catch {
      // Silently fail, user sees loading stop
    } finally {
      setLoading(false);
      setQuickAction(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    runAction("custom", prompt.trim());
  };

  if (!isOpen) return null;

  const quickActions = mode === "selection"
    ? [
        { label: "Improve", action: "improve" },
        { label: "Simplify", action: "simplify" },
        { label: "Fix grammar", action: "fix_grammar" },
        { label: "Expand", action: "expand" },
        { label: "Summarize", action: "summarize" },
      ]
    : [];

  return (
    <div className="rounded-xl border border-[rgba(139,92,246,0.3)] bg-[#1a1a1a] shadow-2xl overflow-hidden my-2 mx-1">
      {/* Quick actions for selection mode */}
      {quickActions.length > 0 && (
        <div className="flex items-center gap-1 px-3 py-2 border-b border-[rgba(255,255,255,0.06)] overflow-x-auto">
          {quickActions.map((qa) => (
            <button
              key={qa.action}
              onClick={() => runAction(qa.action)}
              disabled={loading}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-[rgba(255,255,255,0.6)] hover:text-white hover:bg-[rgba(255,255,255,0.08)] transition-colors whitespace-nowrap disabled:opacity-30"
            >
              {loading && quickAction === qa.action ? (
                <Loader2 className="w-3 h-3 animate-spin inline" />
              ) : (
                qa.label
              )}
            </button>
          ))}
        </div>
      )}

      {/* Custom prompt input */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2 px-3 py-2.5">
        <Sparkles className="w-4 h-4 text-violet-400 shrink-0" />
        <input
          ref={inputRef}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={mode === "selection" ? "Tell Ultron how to edit..." : "Tell Ultron what to write..."}
          disabled={loading}
          className="flex-1 bg-transparent text-[13px] text-white placeholder:text-[rgba(255,255,255,0.3)] outline-none disabled:opacity-50"
          onKeyDown={(e) => {
            if (e.key === "Escape") { onClose(); e.preventDefault(); }
          }}
        />
        {loading ? (
          <Loader2 className="w-4 h-4 text-violet-400 animate-spin shrink-0" />
        ) : (
          <button
            type="submit"
            disabled={!prompt.trim()}
            className="px-3 py-1 rounded-lg bg-violet-500/20 text-violet-300 text-[11px] font-medium hover:bg-violet-500/30 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Generate
          </button>
        )}
      </form>
    </div>
  );
}

// ── Main Editor ──────────────────────────────────────────────────────────────

export default function NotionEditor({
  content = "",
  onUpdate,
  placeholder = "Type '/' for commands...",
  editable = true,
  className = "",
  autoFocus = true,
}: NotionEditorProps) {
  const [slashOpen, setSlashOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMode, setAiMode] = useState<"selection" | "generate">("generate");

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        codeBlock: false,
        heading: { levels: [1, 2, 3] },
      }),
      Placeholder.configure({ placeholder }),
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
      Table,
      TableRow,
      TableCell,
      TableHeader,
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
          "[&_ul[data-type=taskList]]:pl-0 [&_ul[data-type=taskList]_li]:flex [&_ul[data-type=taskList]_li]:items-start [&_ul[data-type=taskList]_li]:gap-2",
          "[&_ul[data-type=taskList]_li_label]:mt-0.5",
          // Blockquote
          "[&_blockquote]:border-l-[3px] [&_blockquote]:border-[rgba(255,255,255,0.2)] [&_blockquote]:pl-4 [&_blockquote]:text-[rgba(255,255,255,0.6)] [&_blockquote]:italic [&_blockquote]:my-3",
          // Code
          "[&_code]:bg-[rgba(255,255,255,0.08)] [&_code]:text-[#e06c75] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-[13px] [&_code]:font-mono",
          "[&_pre]:bg-[#1e1e2e] [&_pre]:rounded-lg [&_pre]:p-4 [&_pre]:my-3 [&_pre_code]:bg-transparent [&_pre_code]:text-[rgba(255,255,255,0.85)] [&_pre_code]:p-0",
          // Table
          "[&_table]:border-collapse [&_table]:w-full [&_table]:my-3",
          "[&_th]:bg-[rgba(255,255,255,0.06)] [&_th]:border [&_th]:border-[rgba(255,255,255,0.1)] [&_th]:px-3 [&_th]:py-2 [&_th]:text-[13px] [&_th]:text-left [&_th]:font-medium",
          "[&_td]:border [&_td]:border-[rgba(255,255,255,0.08)] [&_td]:px-3 [&_td]:py-2 [&_td]:text-[13px]",
          // Image
          "[&_img]:rounded-lg [&_img]:max-w-full [&_img]:my-3",
          // HR
          "[&_hr]:border-[rgba(255,255,255,0.08)] [&_hr]:my-6",
          // Links
          "[&_a]:text-blue-400 [&_a]:no-underline [&_a]:hover:underline",
          // Placeholder
          "[&_.is-empty::before]:text-[rgba(255,255,255,0.25)] [&_.is-empty::before]:float-left [&_.is-empty::before]:h-0 [&_.is-empty::before]:pointer-events-none",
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

  // Listen for slash command events
  useEffect(() => {
    const handler = () => setSlashOpen(true);
    window.addEventListener("slash-command-open", handler);
    return () => window.removeEventListener("slash-command-open", handler);
  }, []);

  // Close slash menu on click outside
  useEffect(() => {
    if (!slashOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest(".slash-menu-container")) {
        setSlashOpen(false);
      }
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

  const openAI = useCallback((mode: "selection" | "generate") => {
    setAiMode(mode);
    setAiOpen(true);
    setSlashOpen(false);
  }, []);

  if (!editor) return null;

  const chars = editor.storage.characterCount.characters();
  const words = editor.storage.characterCount.words();

  return (
    <div className={`notion-editor-root flex flex-col h-full bg-[#0f0f0f] relative ${className}`}>
      {/* ── Bubble Menu (appears on text selection) ── */}
      {editable && (
        <BubbleMenu
          editor={editor}
          tippyOptions={{
            duration: 150,
            placement: "top",
            appendTo: "parent",
          }}
          className="flex items-center gap-0.5 px-1.5 py-1 rounded-lg border border-[rgba(255,255,255,0.12)] bg-[#1a1a1a] shadow-2xl"
        >
          <BubbleBtn
            onClick={() => editor.chain().focus().toggleBold().run()}
            active={editor.isActive("bold")}
            title="Bold"
          >
            <Bold className="w-3.5 h-3.5" />
          </BubbleBtn>
          <BubbleBtn
            onClick={() => editor.chain().focus().toggleItalic().run()}
            active={editor.isActive("italic")}
            title="Italic"
          >
            <Italic className="w-3.5 h-3.5" />
          </BubbleBtn>
          <BubbleBtn
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            active={editor.isActive("underline")}
            title="Underline"
          >
            <UnderlineIcon className="w-3.5 h-3.5" />
          </BubbleBtn>
          <BubbleBtn
            onClick={() => editor.chain().focus().toggleStrike().run()}
            active={editor.isActive("strike")}
            title="Strikethrough"
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </BubbleBtn>
          <BubbleBtn
            onClick={() => editor.chain().focus().toggleCode().run()}
            active={editor.isActive("code")}
            title="Inline code"
          >
            <Code className="w-3.5 h-3.5" />
          </BubbleBtn>
          <BubbleBtn
            onClick={() => editor.chain().focus().toggleHighlight().run()}
            active={editor.isActive("highlight")}
            title="Highlight"
          >
            <Highlighter className="w-3.5 h-3.5" />
          </BubbleBtn>
          <div className="w-px h-4 bg-[rgba(255,255,255,0.1)] mx-0.5" />
          <BubbleBtn onClick={setLink} active={editor.isActive("link")} title="Link">
            <LinkIcon className="w-3.5 h-3.5" />
          </BubbleBtn>
          <div className="w-px h-4 bg-[rgba(255,255,255,0.1)] mx-0.5" />
          <BubbleBtn
            onClick={() => editor.chain().focus().setTextAlign("left").run()}
            active={editor.isActive({ textAlign: "left" })}
            title="Align left"
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </BubbleBtn>
          <BubbleBtn
            onClick={() => editor.chain().focus().setTextAlign("center").run()}
            active={editor.isActive({ textAlign: "center" })}
            title="Align center"
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </BubbleBtn>
          <BubbleBtn
            onClick={() => editor.chain().focus().setTextAlign("right").run()}
            active={editor.isActive({ textAlign: "right" })}
            title="Align right"
          >
            <AlignRight className="w-3.5 h-3.5" />
          </BubbleBtn>
          <div className="w-px h-4 bg-[rgba(255,255,255,0.1)] mx-0.5" />
          <BubbleBtn
            onClick={() => openAI("selection")}
            active={false}
            title="Ask Ultron"
            highlight
          >
            <Sparkles className="w-3.5 h-3.5" />
          </BubbleBtn>
        </BubbleMenu>
      )}

      {/* ── Editor Content ── */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <EditorContent editor={editor} className="h-full" />

        {/* AI Inline Editor */}
        {aiOpen && (
          <div className="px-10">
            <AIInlineEditor
              editor={editor}
              isOpen={aiOpen}
              onClose={() => setAiOpen(false)}
              mode={aiMode}
            />
          </div>
        )}
      </div>

      {/* ── Slash Command Menu ── */}
      <div className="slash-menu-container">
        <SlashCommandMenu
          editor={editor}
          isOpen={slashOpen}
          onClose={() => setSlashOpen(false)}
          onAIPrompt={() => openAI("generate")}
        />
      </div>

      {/* ── Status Bar ── */}
      <div className="flex items-center justify-between px-4 py-1.5 border-t border-[rgba(255,255,255,0.06)] shrink-0">
        <span className="text-[10px] text-[rgba(255,255,255,0.2)]">
          {words} words · {chars} chars
        </span>
        <div className="flex items-center gap-3">
          {editable && (
            <button
              onClick={() => openAI("generate")}
              className="flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] text-violet-400/70 hover:text-violet-300 hover:bg-violet-500/10 transition-colors"
            >
              <Sparkles className="w-3 h-3" />
              Ask Ultron
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Bubble Menu Button ───────────────────────────────────────────────────────

function BubbleBtn({
  onClick,
  active,
  title,
  highlight,
  children,
}: {
  onClick: () => void;
  active: boolean;
  title: string;
  highlight?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`p-1.5 rounded-md transition-all ${
        highlight
          ? "text-violet-400 hover:text-violet-300 hover:bg-violet-500/15"
          : active
            ? "bg-[rgba(255,255,255,0.12)] text-white"
            : "text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.06)]"
      }`}
    >
      {children}
    </button>
  );
}
