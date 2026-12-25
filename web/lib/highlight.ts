export interface Token {
  text: string;
  kind?: "comment" | "string" | "keyword";
}

const C_PATTERN =
  /(\/\/.*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(const|char|void|int|bool|if|else|for|while|return|HIGH|LOW|OUTPUT|INPUT)\b/g;
const CONFIG_PATTERN = /(^\s*#.*)|("(?:\\.|[^"\\])*")|(?!)/g;

const PYTHON_PATTERN =
  /(#.*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(def|return|raise|if|else|not|import|from|for|while|True|False|None)\b/g;

/** Minimal highlighter for Arduino sketches, Python and `#`-commented config files. */
export function highlightLine(line: string, fileName: string): Token[] {
  const pattern = fileName.endsWith(".ino") ? C_PATTERN : fileName.endsWith(".py") ? PYTHON_PATTERN : CONFIG_PATTERN;
  const tokens: Token[] = [];
  let last = 0;
  for (const match of line.matchAll(pattern)) {
    const [text, comment, string] = match;
    if (match.index > last) tokens.push({ text: line.slice(last, match.index) });
    tokens.push({ text, kind: comment ? "comment" : string ? "string" : "keyword" });
    last = match.index + text.length;
  }
  if (last < line.length) tokens.push({ text: line.slice(last) });
  return tokens;
}
