/** A piece of plain text; with `href`, it is a web address. */
export interface TextPart {
  text: string;
  href?: string;
}

// Only printable ASCII, so an address ends at a space and at any Chinese
// character or punctuation right behind it: "見 https://tax.nat.gov.tw/。"
const WEB_ADDRESS = /https?:\/\/[!-~]+/gi;

/**
 * Cuts a text into plain pieces and web addresses; together they are the
 * text again. Only http and https count, so a "javascript:" address never
 * becomes a link.
 */
export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let end = 0;
  for (const match of text.matchAll(WEB_ADDRESS)) {
    const address = trimEnd(match[0]);
    if (!URL.canParse(address)) continue;
    if (match.index > end) parts.push({ text: text.slice(end, match.index) });
    parts.push({ text: address, href: address });
    end = match.index + address.length;
  }
  if (end < text.length) parts.push({ text: text.slice(end) });
  return parts;
}

/** Drops what belongs to the sentence around an address: "(https://a.tw)." */
function trimEnd(address: string): string {
  // Everything from the first quote or angle bracket, which addresses encode.
  let result = address.replace(/["<>].*$/, "");
  for (;;) {
    const shorter = result.replace(/[.,;:!?'*]+$/, "");
    // A closing bracket stays if the address opened it: "/wiki/Tax_(law)".
    const unopened =
      shorter.endsWith(")") &&
      shorter.split(")").length > shorter.split("(").length;
    const next = unopened ? shorter.slice(0, -1) : shorter;
    if (next === result) return result;
    result = next;
  }
}
