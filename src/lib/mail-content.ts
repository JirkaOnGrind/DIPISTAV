// Rebuild untrusted email markup with a small, passive vocabulary. The iframe
// sandbox and CSP provide independent isolation even if a mail is malformed.
const tags = new Set(
  "a b blockquote br center code div em font h1 h2 h3 h4 h5 h6 hr i li ol p pre s small span strong sub sup table tbody td th thead tr u ul".split(
    " ",
  ),
);
const discarded = new Set(
  "script style link meta base iframe object embed form input button textarea select svg math template noscript".split(
    " ",
  ),
);
const styles = new Set(
  "background-color border border-top border-right border-bottom border-left border-color border-style border-width border-radius border-collapse border-spacing color display font-family font-size font-style font-weight height line-height letter-spacing margin margin-top margin-right margin-bottom margin-left max-width min-width padding padding-top padding-right padding-bottom padding-left text-align text-decoration vertical-align white-space width word-break overflow-wrap".split(
    " ",
  ),
);

export function safeMailUrl(value: string): string | undefined {
  const trimmed = value.trim();
  // eslint-disable-next-line no-control-regex
  return /^(https?:\/\/|mailto:)/i.test(trimmed) && !/[\u0000-\u0020\u007f]/.test(trimmed)
    ? trimmed
    : undefined;
}

export function mailDocument(html: string): string {
  const source = new DOMParser().parseFromString(html, "text/html");
  const output = document.implementation.createHTMLDocument("");
  function copy(node: Node, parent: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.appendChild(output.createTextNode(node.textContent ?? ""));
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const tag = node.localName;
    if (discarded.has(tag)) return;
    if (tag === "img") {
      if (node.getAttribute("alt"))
        parent.appendChild(output.createTextNode(node.getAttribute("alt")!));
      return;
    }
    const element = tags.has(tag) ? output.createElement(tag) : null;
    if (element) {
      for (const property of Array.from(node.style)) {
        const value = node.style.getPropertyValue(property);
        if (styles.has(property) && !/url\s*\(|expression\s*\(|var\s*\(|[\\@]/i.test(value))
          element.style.setProperty(property, value);
      }
      for (const name of ["align", "colspan", "rowspan", "width", "height", "bgcolor"]) {
        const value = node.getAttribute(name);
        if (value && /^[\w#%. -]{1,40}$/.test(value)) element.setAttribute(name, value);
      }
      if (tag === "a") {
        const url = safeMailUrl(node.getAttribute("href") ?? "");
        if (url) {
          element.setAttribute("href", url);
          element.setAttribute("target", "_blank");
          element.setAttribute("rel", "noopener noreferrer");
        }
      }
      parent.appendChild(element);
    }
    for (const child of Array.from(node.childNodes)) copy(child, element ?? parent);
  }
  for (const child of Array.from(source.body.childNodes)) copy(child, output.body);
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; base-uri 'none'; form-action 'none'"><style>body{margin:0;padding:20px;font:15px/1.6 Arial,sans-serif;color:#25362e;overflow-wrap:anywhere;background:#fff}table{max-width:100%!important}td,th{overflow-wrap:anywhere}pre{white-space:pre-wrap}a{color:#805332;text-decoration:underline}a:hover{filter:brightness(.75)}a:not([href]){text-decoration:none;color:inherit}</style></head><body>${output.body.innerHTML}</body></html>`;
}
