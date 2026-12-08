// A small XML reader for the files the app imports (REFI-QDA projects): elements, attributes and
// text, without namespaces resolved or a DTD. Enough for well-formed files written by programs.

export interface XmlElement {
  /** The tag name without its namespace prefix ("Code" for "qda:Code"). */
  name: string;
  attrs: Record<string, string>;
  children: XmlElement[];
  /** The text directly inside the element (not its children's). */
  text: string;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function unescapeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (!Number.isInteger(code) || code < 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return whole;
      return String.fromCodePoint(code);
    }
    return ENTITIES[e.toLowerCase()] ?? whole;
  });
}

const local = (name: string) => name.slice(name.indexOf(":") + 1);

/** The document's root element. Throws on text that is not XML. */
export function parseXml(text: string): XmlElement {
  // XML 1.0 §2.11: normalise CR / CRLF to LF so character offsets match across OSes.
  const src = text.replace(/\r\n?/g, "\n");
  const root: XmlElement = { name: "#document", attrs: {}, children: [], text: "" };
  const stack: XmlElement[] = [root];
  const re = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (const m of src.matchAll(re)) {
    const [whole, cdata, close, tag, attrText, selfClose, chars] = m;
    const top = stack[stack.length - 1];
    if (cdata !== undefined) {
      top.text += cdata;
    } else if (chars !== undefined) {
      top.text += unescapeXml(chars);
    } else if (tag !== undefined) {
      if (close) {
        if (stack.length > 1) stack.pop();
        continue;
      }
      const attrs: Record<string, string> = {};
      for (const a of (attrText ?? "").matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[local(a[1])] = unescapeXml(a[2] ?? a[3] ?? "");
      const el: XmlElement = { name: local(tag), attrs, children: [], text: "" };
      top.children.push(el);
      if (!selfClose) stack.push(el);
    } else if (whole.startsWith("<") && !whole.startsWith("<!--") && !whole.startsWith("<?") && !whole.startsWith("<!")) {
      throw new Error("not well-formed XML");
    }
  }
  const first = root.children[0];
  if (!first) throw new Error("no XML element found");
  return first;
}

/** The first child element with this name. */
export function child(el: XmlElement | undefined, name: string): XmlElement | undefined {
  return el?.children.find((c) => c.name === name);
}

/** All child elements with this name. */
export function children(el: XmlElement | undefined, name: string): XmlElement[] {
  return el?.children.filter((c) => c.name === name) ?? [];
}
