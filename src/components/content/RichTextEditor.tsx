"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import CharacterCount from "@tiptap/extension-character-count";
import { cn } from "@/lib/utils";
import { Bold, Italic, List, ListOrdered, Link2, Strikethrough } from "lucide-react";

type Props = {
  content: string;
  onChange: (text: string) => void;
  maxLength?: number;
  placeholder?: string;
  className?: string;
};

export default function RichTextEditor({
  content,
  onChange,
  maxLength = 5000,
  placeholder = "What do you want to share?",
  className,
}: Props) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
      }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { class: "text-[#DA4E24] underline" },
      }),
      Placeholder.configure({ placeholder }),
      CharacterCount.configure({ limit: maxLength }),
    ],
    content,
    immediatelyRender: false,
    onUpdate: ({ editor }) => {
      onChange(editor.getText());
    },
    editorProps: {
      attributes: {
        class:
          "outline-none min-h-[160px] text-sm text-white leading-relaxed prose prose-invert prose-sm max-w-none prose-p:my-1 prose-ul:my-1 prose-ol:my-1",
      },
    },
  });

  if (!editor) return null;

  const charCount = editor.storage.characterCount.characters();
  const isOverLimit = charCount > maxLength;

  const toggleLink = () => {
    if (editor.isActive("link")) {
      editor.chain().focus().unsetLink().run();
      return;
    }
    const url = window.prompt("URL:");
    if (url) {
      editor.chain().focus().setLink({ href: url }).run();
    }
  };

  const toolbarButtons = [
    {
      icon: Bold,
      action: () => editor.chain().focus().toggleBold().run(),
      active: editor.isActive("bold"),
      label: "Bold",
    },
    {
      icon: Italic,
      action: () => editor.chain().focus().toggleItalic().run(),
      active: editor.isActive("italic"),
      label: "Italic",
    },
    {
      icon: Strikethrough,
      action: () => editor.chain().focus().toggleStrike().run(),
      active: editor.isActive("strike"),
      label: "Strikethrough",
    },
    {
      icon: List,
      action: () => editor.chain().focus().toggleBulletList().run(),
      active: editor.isActive("bulletList"),
      label: "Bullet list",
    },
    {
      icon: ListOrdered,
      action: () => editor.chain().focus().toggleOrderedList().run(),
      active: editor.isActive("orderedList"),
      label: "Numbered list",
    },
    {
      icon: Link2,
      action: toggleLink,
      active: editor.isActive("link"),
      label: "Link",
    },
  ];

  return (
    <div className={cn("space-y-2", className)}>
      {/* Toolbar */}
      <div className="flex items-center gap-0.5 px-1 py-1 rounded-lg bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.06)]">
        {toolbarButtons.map((btn) => {
          const Icon = btn.icon;
          return (
            <button
              key={btn.label}
              type="button"
              onClick={btn.action}
              title={btn.label}
              className={cn(
                "p-1.5 rounded-md transition-colors",
                btn.active
                  ? "bg-[rgba(255,255,255,0.1)] text-white"
                  : "text-[rgba(255,255,255,0.60)] hover:text-[rgba(255,255,255,0.85)] hover:bg-[rgba(255,255,255,0.05)]",
              )}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          );
        })}
        <div className="flex-1" />
        <span
          className={cn(
            "text-[10px] tabular-nums px-2",
            isOverLimit ? "text-red-400" : "text-[rgba(255,255,255,0.60)]",
          )}
        >
          {charCount}/{maxLength}
        </span>
      </div>

      {/* Editor */}
      <EditorContent editor={editor} />
    </div>
  );
}
