#!/usr/bin/env python3
"""Convert a Claude Docs prose XML export into clean Markdown.

Usage (from the repo root):
  python3 tools/brief_to_md.py <input> <output.md>

<input> is either:
  - an .xml file holding the <doc> element, or
  - a saved Claude Docs `read` tool result (.json), from which data.xml is taken.

Handles headings, paragraphs with bold/italic/code/link marks, bullet, ordered
and check lists (nested), tables, code blocks, dates and mentions.
Only the standard library is used.
"""
import json
import sys
import xml.etree.ElementTree as ET

NOTE = "> Owner decisions in docs/decisions.md override this brief.\n"


def load_xml(path):
    with open(path, encoding="utf-8") as f:
        raw = f.read()
    if path.endswith(".json"):
        outer = json.loads(raw)
        if isinstance(outer, list):  # saved MCP result: [{"type": "text", "text": "<json>"}]
            outer = json.loads(outer[0]["text"])
        raw = outer["data"]["xml"]
    return ET.fromstring(raw)


def inline(el):
    """Render the inline content of a paragraph or cell."""
    out = []
    for child in el:
        tag = child.tag
        if tag == "text":
            out.append(render_text(child))
        elif tag == "date":
            out.append(child.get("value", ""))
        elif tag == "mention":
            out.append(child.get("name") or child.get("user", ""))
        elif tag == "hardBreak":
            out.append("  \n")
        else:
            out.append(inline(child))
    return "".join(out)


def render_text(el):
    """A <text> element holds plain text or one nested mark chain (bold, code, ...)."""
    if len(el) == 0:
        return el.text or ""
    parts = [el.text or ""]
    for mark in el:
        parts.append(render_mark(mark))
        parts.append(mark.tail or "")
    return "".join(parts)


def render_mark(el):
    inner = el.text or ""
    for child in el:
        inner += render_mark(child) + (child.tail or "")
    tag = el.tag
    if tag == "code":
        tick = "``" if "`" in inner else "`"
        return f"{tick}{inner}{tick}"
    if tag == "bold":
        return f"**{inner}**"
    if tag == "italic":
        return f"*{inner}*"
    if tag == "strike":
        return f"~~{inner}~~"
    if tag == "link":
        href = el.get("href", "")
        return f"[{inner}]({href})" if href else inner
    return inner


def render_list(el, depth=0):
    kind = el.get("kind", "bullet")
    lines = []
    for n, item in enumerate(el.findall("listItem"), 1):
        if kind == "ordered":
            marker = f"{n}."
        elif kind == "check":
            marker = "- [x]" if item.get("checked") == "true" else "- [ ]"
        else:
            marker = "-"
        indent = "   " * depth
        first = True
        for child in item:
            if child.tag == "paragraph":
                text = inline(child)
                if first:
                    lines.append(f"{indent}{marker} {text}")
                    first = False
                else:
                    lines.append(f"{indent}   {text}")
            elif child.tag == "list":
                if first:
                    lines.append(f"{indent}{marker}")
                    first = False
                lines.extend(render_list(child, depth + 1))
            elif child.tag == "codeBlock":
                lines.extend(indent + "   " + l for l in render_code(child).splitlines())
    return lines


def cell_text(cell):
    texts = [inline(p) for p in cell.findall("paragraph")]
    return "<br>".join(texts).replace("|", "\\|")


def render_table(el):
    rows = el.findall("row")
    if not rows:
        return ""
    matrix = [[cell_text(c) for c in r.findall("cell")] for r in rows]
    width = max(len(r) for r in matrix)
    matrix = [r + [""] * (width - len(r)) for r in matrix]
    head, body = matrix[0], matrix[1:]
    out = ["| " + " | ".join(head) + " |", "|" + "---|" * width]
    out += ["| " + " | ".join(r) + " |" for r in body]
    return "\n".join(out)


def render_code(el):
    lang = el.get("language", "")
    code = "".join(t.text or "" for t in el.iter("text"))
    fence = "````" if "```" in code else "```"
    return f"{fence}{lang}\n{code.rstrip()}\n{fence}"


def convert(doc):
    blocks = []
    for el in doc:
        tag = el.tag
        if tag == "paragraph":
            level = el.get("heading")
            text = inline(el)
            if level:
                blocks.append("#" * int(level) + " " + text)
            elif text.strip():
                blocks.append(text)
        elif tag == "list":
            blocks.append("\n".join(render_list(el)))
        elif tag == "table":
            blocks.append(render_table(el))
        elif tag == "codeBlock":
            blocks.append(render_code(el))
        elif tag == "horizontalRule":
            blocks.append("---")
        else:
            text = inline(el)
            if text.strip():
                blocks.append(text)
    return blocks


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    doc = load_xml(sys.argv[1])
    blocks = convert(doc)
    # Put the owner note straight after the title.
    if blocks and blocks[0].startswith("# "):
        blocks.insert(1, NOTE.rstrip("\n"))
    else:
        blocks.insert(0, NOTE.rstrip("\n"))
    with open(sys.argv[2], "w", encoding="utf-8") as f:
        f.write("\n\n".join(blocks) + "\n")


if __name__ == "__main__":
    main()
