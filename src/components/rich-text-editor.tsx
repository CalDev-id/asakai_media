 "use client";

import { useEffect } from "react";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { Image } from "@tiptap/extension-image";
import { Placeholder } from "@tiptap/extension-placeholder";
import {
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";

const EMPTY_DOCUMENT: JSONContent = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export function RichTextEditor({
  value,
  onChange,
  placeholder,
}: {
  value: JSONContent;
  onChange: (value: JSONContent) => void;
  placeholder: string;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Image.configure({ allowBase64: false }),
      Placeholder.configure({ placeholder }),
    ],
    content: value ?? EMPTY_DOCUMENT,
    editorProps: {
      attributes: {
        class: "rich-editor-prose",
        "aria-label": "Article body editor",
      },
    },
    onUpdate: ({ editor: currentEditor }) => onChange(currentEditor.getJSON()),
  });

  useEffect(() => {
    if (!editor) return;
    const current = JSON.stringify(editor.getJSON());
    const next = JSON.stringify(value ?? EMPTY_DOCUMENT);
    if (current !== next) {
      editor.commands.setContent(value ?? EMPTY_DOCUMENT, { emitUpdate: false });
    }
  }, [editor, value]);

  if (!editor) {
    return <div className="rich-editor-loading">Menyiapkan editor...</div>;
  }

  function setLink() {
    if (!editor) return;
    const previous = editor.getAttributes("link").href as string | undefined;
    const input = window.prompt("Masukkan URL tautan (https:// atau /path)", previous ?? "https://");
    if (input === null) return;
    const href = input.trim();

    if (!href) {
      editor.chain().focus().unsetLink().run();
      return;
    }

    if (!href.startsWith("/") && !/^https?:\/\//i.test(href)) {
      window.alert("Tautan harus menggunakan HTTP, HTTPS, atau path internal.");
      return;
    }

    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  }

  function insertImage() {
    if (!editor) return;
    const src = window.prompt("Masukkan path gambar dari Media Library, contoh: /media/nama-file.webp");
    if (!src) return;
    if (!/^\/media\/[a-f0-9-]{20,50}\.(?:jpe?g|png|webp|avif)$/i.test(src.trim())) {
      window.alert("Gunakan path gambar yang berasal dari Media Library Asakai.");
      return;
    }
    editor.chain().focus().setImage({ src: src.trim(), alt: "" }).run();
  }

  return (
    <div className="rich-editor">
      <div className="rich-editor-toolbar" role="toolbar" aria-label="Formatting tools">
        <button type="button" title="Bold" aria-label="Bold" aria-pressed={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={15} /></button>
        <button type="button" title="Italic" aria-label="Italic" aria-pressed={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={15} /></button>
        <button type="button" title="Underline" aria-label="Underline" aria-pressed={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}><Underline size={15} /></button>
        <button type="button" title="Strikethrough" aria-label="Strikethrough" aria-pressed={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}><Strikethrough size={15} /></button>
        <span className="rich-editor-divider" />
        <button type="button" title="Heading 2" aria-label="Heading 2" aria-pressed={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 size={15} /></button>
        <button type="button" title="Heading 3" aria-label="Heading 3" aria-pressed={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><Heading3 size={15} /></button>
        <button type="button" title="Bullet list" aria-label="Bullet list" aria-pressed={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={15} /></button>
        <button type="button" title="Numbered list" aria-label="Numbered list" aria-pressed={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered size={15} /></button>
        <button type="button" title="Block quote" aria-label="Block quote" aria-pressed={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote size={15} /></button>
        <button type="button" title="Insert link" aria-label="Insert link" aria-pressed={editor.isActive("link")} onClick={setLink}><Link2 size={15} /></button>
        <button type="button" title="Insert media image" aria-label="Insert media image" onClick={insertImage}><ImagePlus size={15} /></button>
        <button type="button" title="Horizontal rule" aria-label="Horizontal rule" onClick={() => editor.chain().focus().setHorizontalRule().run()}><Minus size={15} /></button>
        <span className="rich-editor-divider" />
        <button type="button" title="Undo" aria-label="Undo" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}><Undo2 size={15} /></button>
        <button type="button" title="Redo" aria-label="Redo" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}><Redo2 size={15} /></button>
      </div>
      <EditorContent editor={editor} />
      <div className="rich-editor-footer">
        <span>Editor visual · perubahan terlihat langsung</span>
        <span>Rich text</span>
      </div>
    </div>
  );
}
