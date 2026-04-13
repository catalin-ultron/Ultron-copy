"use client";

import React, { useCallback } from "react";
import { useEditor, EditorContent, BubbleMenu, FloatingMenu } from "@tiptap/react";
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
import { common, createLowlight } from "lowlight";
import {
  Bold, Italic, Underline as UnderlineIcon, Strikethrough, Code,
  Heading1, Heading2, Heading3, List, ListOrdered, CheckSquare,
  Quote, Minus, Undo2, Redo2, Link as LinkIcon, Image as ImageIcon,
  AlignLeft, AlignCenter, AlignRight, AlignJustify,
  Table as TableIcon, Highlighter, Type, Pilcrow,
  ListPlus, Code2,
} from "lucide-react";

// ── Lowlight for code blocks ───────────────────────────────────────────────
const lowlight = createLowlight(common);

// ── Types ──────────────────────────────────────────────────────────────────
interface NotionEditorProps {
  content?: string;
  onUpdate?: (html: string, text: string) => void;
  placeholder?: string;
  editable?: boolean;
  className?: string;
  autoFocus?: boolean;
}

// ── Toolbar Button ─────────────────────────────────────────────────────────
function ToolbarBtn({
  onClick,
  active,
  disabled,
  title,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`p-1.5 rounded-md transition-all ${
        active
          ? "bg-[rgba(255,255,255,0.12)] text-white"
          : "text-[rgba(255,255,255,0.45)] hover:text-white hover:bg-[rgba(255,255,255,0.06)]"
      } ${disabled ? "opacity-30 cursor-not-allowed" : "cursor-pointer"}`}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <div className="w-px h-5 bg-[rgba(255,255,255,0.08)] mx-0.5 shrink-0" />;
}

// ── Main Editor ────────────────────────────────────────────────────────────
export default function NotionEditor({
  content = "",
  onUpdate,
  placeholder = "Start writing... Use '/' for commands",
  editable = true,
  className = "",
  autoFocus = true,
}: NotionEditorProps) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        codeBlock: false, // replaced by CodeBlockLowlight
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
      Table.configure({ resizable: true }),
      TableRow,
      TableCell,
      TableHeader,
      Image.configure({
        inline: false,
        allowBase64: true,
      }),
      Typography,
      CodeBlockLowlight.configure({ lowlight }),
    ],
    content,
    editable,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: {
        class:
          "prose prose-invert prose-sm max-w-none focus:outline-none min-h-[300px] px-6 py-4 " +
          "[&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-white [&_h1]:mb-3 [&_h1]:mt-6 " +
          "[&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-white [&_h2]:mb-2 [&_h2]:mt-5 " +
          "[&_h3]:text-lg [&_h3]:font-medium [&_h3]:text-white [&_h3]:mb-2 [&_h3]:mt-4 " +
          "[&_p]:text-[14px] [&_p]:text-[rgba(255,255,255,0.85)] [&_p]:leading-relaxed [&_p]:my-1 " +
          "[&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 " +
          "[&_li]:text-[14px] [&_li]:text-[rgba(255,255,255,0.85)] " +
          "[&_blockquote]:border-l-2 [&_blockquote]:border-[rgba(255,255,255,0.2)] [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-[rgba(255,255,255,0.6)] " +
          "[&_code]:bg-[rgba(255,255,255,0.08)] [&_code]:rounded [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-[13px] [&_code]:text-[#e06c75] " +
          "[&_pre]:bg-[#1e1e2e] [&_pre]:rounded-lg [&_pre]:p-4 [&_pre]:my-3 [&_pre]:overflow-x-auto " +
          "[&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-[13px] " +
          "[&_hr]:border-[rgba(255,255,255,0.1)] [&_hr]:my-4 " +
          "[&_a]:text-blue-400 [&_a]:underline " +
          "[&_table]:border-collapse [&_table]:w-full [&_table]:my-3 " +
          "[&_th]:border [&_th]:border-[rgba(255,255,255,0.15)] [&_th]:bg-[rgba(255,255,255,0.05)] [&_th]:p-2 [&_th]:text-left [&_th]:text-[13px] [&_th]:font-medium " +
          "[&_td]:border [&_td]:border-[rgba(255,255,255,0.1)] [&_td]:p-2 [&_td]:text-[13px] " +
          "[&_img]:rounded-lg [&_img]:max-w-full [&_img]:my-3 " +
          "[&_mark]:bg-yellow-500/30 [&_mark]:text-white " +
          "[&_ul[data-type=taskList]]:list-none [&_ul[data-type=taskList]]:pl-0 " +
          "[&_ul[data-type=taskList]_li]:flex [&_ul[data-type=taskList]_li]:items-start [&_ul[data-type=taskList]_li]:gap-2 " +
          "[&_ul[data-type=taskList]_li_label]:mt-0.5 " +
          "[&_ul[data-type=taskList]_li_input]:mt-1 [&_ul[data-type=taskList]_li_input]:accent-blue-500 " +
          "[&_.ProseMirror-selectednode]:outline [&_.ProseMirror-selectednode]:outline-2 [&_.ProseMirror-selectednode]:outline-blue-500/50 " +
          "[&_p.is-editor-empty:first-child::before]:text-[rgba(255,255,255,0.25)] [&_p.is-editor-empty:first-child::before]:float-left [&_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)] [&_p.is-editor-empty:first-child::before]:pointer-events-none [&_p.is-editor-empty:first-child::before]:h-0",
      },
    },
    onUpdate: ({ editor: ed }) => {
      onUpdate?.(ed.getHTML(), ed.getText());
    },
  });

  // ── Link insertion ─────────────────────────────────────────────────────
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

  // ── Image insertion ────────────────────────────────────────────────────
  const addImage = useCallback(() => {
    if (!editor) return;
    const url = window.prompt("Image URL");
    if (url) {
      editor.chain().focus().setImage({ src: url }).run();
    }
  }, [editor]);

  if (!editor) return null;

  const chars = editor.storage.characterCount.characters();
  const words = editor.storage.characterCount.words();

  return (
    <div className={`flex flex-col h-full bg-[#141414] ${className}`}>
      {/* ── Fixed Toolbar ── */}
      {editable && (
        <div className="flex items-center gap-0.5 px-3 py-1.5 border-b border-[rgba(255,255,255,0.07)] bg-[#1a1a1a] shrink-0 overflow-x-auto flex-wrap">
          {/* Text style */}
          <ToolbarBtn onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive("bold")} title="Bold">
            <Bold className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive("italic")} title="Italic">
            <Italic className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive("underline")} title="Underline">
            <UnderlineIcon className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive("strike")} title="Strikethrough">
            <Strikethrough className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleCode().run()} active={editor.isActive("code")} title="Inline code">
            <Code className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleHighlight().run()} active={editor.isActive("highlight")} title="Highlight">
            <Highlighter className="w-3.5 h-3.5" />
          </ToolbarBtn>

          <ToolbarDivider />

          {/* Headings */}
          <ToolbarBtn onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} active={editor.isActive("heading", { level: 1 })} title="Heading 1">
            <Heading1 className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive("heading", { level: 2 })} title="Heading 2">
            <Heading2 className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive("heading", { level: 3 })} title="Heading 3">
            <Heading3 className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().setParagraph().run()} active={editor.isActive("paragraph") && !editor.isActive("heading")} title="Paragraph">
            <Pilcrow className="w-3.5 h-3.5" />
          </ToolbarBtn>

          <ToolbarDivider />

          {/* Lists */}
          <ToolbarBtn onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive("bulletList")} title="Bullet list">
            <List className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive("orderedList")} title="Numbered list">
            <ListOrdered className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleTaskList().run()} active={editor.isActive("taskList")} title="Task list">
            <CheckSquare className="w-3.5 h-3.5" />
          </ToolbarBtn>

          <ToolbarDivider />

          {/* Block elements */}
          <ToolbarBtn onClick={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive("blockquote")} title="Quote">
            <Quote className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleCodeBlock().run()} active={editor.isActive("codeBlock")} title="Code block">
            <Code2 className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().setHorizontalRule().run()} title="Divider">
            <Minus className="w-3.5 h-3.5" />
          </ToolbarBtn>

          <ToolbarDivider />

          {/* Alignment */}
          <ToolbarBtn onClick={() => editor.chain().focus().setTextAlign("left").run()} active={editor.isActive({ textAlign: "left" })} title="Align left">
            <AlignLeft className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().setTextAlign("center").run()} active={editor.isActive({ textAlign: "center" })} title="Align center">
            <AlignCenter className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().setTextAlign("right").run()} active={editor.isActive({ textAlign: "right" })} title="Align right">
            <AlignRight className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().setTextAlign("justify").run()} active={editor.isActive({ textAlign: "justify" })} title="Justify">
            <AlignJustify className="w-3.5 h-3.5" />
          </ToolbarBtn>

          <ToolbarDivider />

          {/* Insert */}
          <ToolbarBtn onClick={setLink} active={editor.isActive("link")} title="Link">
            <LinkIcon className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={addImage} title="Image">
            <ImageIcon className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn
            onClick={() =>
              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
            title="Table"
          >
            <TableIcon className="w-3.5 h-3.5" />
          </ToolbarBtn>

          <ToolbarDivider />

          {/* Undo/Redo */}
          <ToolbarBtn onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} title="Undo">
            <Undo2 className="w-3.5 h-3.5" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} title="Redo">
            <Redo2 className="w-3.5 h-3.5" />
          </ToolbarBtn>
        </div>
      )}

      {/* ── Bubble Menu (appears on text selection) ── */}
      {editable && editor && (
        <BubbleMenu
          editor={editor}
          tippyOptions={{ duration: 150 }}
          className="flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-[#252525] border border-[rgba(255,255,255,0.12)] shadow-xl"
        >
          <ToolbarBtn onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive("bold")} title="Bold">
            <Bold className="w-3 h-3" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive("italic")} title="Italic">
            <Italic className="w-3 h-3" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive("underline")} title="Underline">
            <UnderlineIcon className="w-3 h-3" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive("strike")} title="Strike">
            <Strikethrough className="w-3 h-3" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleCode().run()} active={editor.isActive("code")} title="Code">
            <Code className="w-3 h-3" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleHighlight().run()} active={editor.isActive("highlight")} title="Highlight">
            <Highlighter className="w-3 h-3" />
          </ToolbarBtn>
          <div className="w-px h-4 bg-[rgba(255,255,255,0.1)] mx-0.5" />
          <ToolbarBtn onClick={setLink} active={editor.isActive("link")} title="Link">
            <LinkIcon className="w-3 h-3" />
          </ToolbarBtn>
        </BubbleMenu>
      )}

      {/* ── Floating Menu (appears on empty lines) ── */}
      {editable && editor && (
        <FloatingMenu
          editor={editor}
          tippyOptions={{ duration: 150, placement: "left" }}
          className="flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-[#252525] border border-[rgba(255,255,255,0.12)] shadow-xl"
        >
          <ToolbarBtn onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} title="Heading 1">
            <Heading1 className="w-3 h-3" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} title="Heading 2">
            <Heading2 className="w-3 h-3" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleBulletList().run()} title="Bullet list">
            <List className="w-3 h-3" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleTaskList().run()} title="Task list">
            <CheckSquare className="w-3 h-3" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleBlockquote().run()} title="Quote">
            <Quote className="w-3 h-3" />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().toggleCodeBlock().run()} title="Code block">
            <Code2 className="w-3 h-3" />
          </ToolbarBtn>
          <ToolbarBtn onClick={addImage} title="Image">
            <ImageIcon className="w-3 h-3" />
          </ToolbarBtn>
          <ToolbarBtn
            onClick={() =>
              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
            title="Table"
          >
            <TableIcon className="w-3 h-3" />
          </ToolbarBtn>
        </FloatingMenu>
      )}

      {/* ── Editor Content ── */}
      <div className="flex-1 min-h-0 overflow-y-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[rgba(255,255,255,0.12)] [&::-webkit-scrollbar-thumb]:rounded-full">
        <EditorContent editor={editor} className="h-full" />
      </div>

      {/* ── Footer with character/word count ── */}
      <div className="flex items-center justify-between px-4 py-2 border-t border-[rgba(255,255,255,0.07)] bg-[#1a1a1a] shrink-0">
        <span className="text-[10px] text-[rgba(255,255,255,0.25)]">
          {words} words · {chars} characters
        </span>
        <span className="text-[10px] text-[rgba(255,255,255,0.25)]">
          Powered by Tiptap
        </span>
      </div>
    </div>
  );
}
