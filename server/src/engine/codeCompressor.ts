import type { DiffHighlight } from '../types.js';

const PRESERVE_COMMENT_REGEX =
  /@ts-|eslint-|prettier-|TODO:|FIXME:|IMPORTANT:|MUST\b|NOTE:|pragma|type:|noqa|region|endregion|^!/i;

/**
 * Strips comments outside string literals for C-like / JS / TS / SQL / Python / YAML / HTML blocks.
 * Never alters logic, identifiers, strings, URLs, or directive comments.
 */
function stripCommentsFromCode(code: string, lang: string): { code: string; removedCount: number } {
  const normalizedLang = lang.toLowerCase().trim();
  const isHashLang = ['py', 'python', 'sh', 'bash', 'zsh', 'yaml', 'yml', 'toml', 'rb', 'ruby', 'r'].includes(normalizedLang);
  const isSqlLang = ['sql', 'postgres', 'postgresql', 'mysql', 'sqlite'].includes(normalizedLang);
  const isHtmlLang = ['html', 'xml', 'svg', 'md', 'markdown'].includes(normalizedLang);
  const isJsonLang = ['json', 'jsonc'].includes(normalizedLang);

  // If valid JSON, safely minify pretty-printing to save significant whitespace tokens
  if (normalizedLang === 'json') {
    try {
      const parsed = JSON.parse(code);
      const minified = JSON.stringify(parsed);
      if (minified.length < code.length) {
        return { code: minified, removedCount: 1 };
      }
      return { code, removedCount: 0 };
    } catch {
      // fall through to jsonc comment strip
    }
  }

  let removedCount = 0;

  if (isHtmlLang) {
    const updated = code.replace(/<!--([\s\S]*?)-->/g, (match, inner: string) => {
      if (PRESERVE_COMMENT_REGEX.test(inner)) return match;
      removedCount++;
      return '';
    });
    return { code: updated, removedCount };
  }

  const out: string[] = [];
  let i = 0;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inBlockComment = false;
  let inLineComment = false;
  let commentBuffer = '';

  const len = code.length;
  while (i < len) {
    const ch = code[i];
    const next = code[i + 1] ?? '';

    if (inLineComment) {
      if (ch === '\n') {
        if (PRESERVE_COMMENT_REGEX.test(commentBuffer)) {
          out.push(commentBuffer);
        } else {
          removedCount++;
        }
        commentBuffer = '';
        inLineComment = false;
        out.push('\n');
      } else {
        commentBuffer += ch;
      }
      i++;
      continue;
    }

    if (inBlockComment) {
      commentBuffer += ch;
      if (ch === '*' && next === '/') {
        commentBuffer += '/';
        if (PRESERVE_COMMENT_REGEX.test(commentBuffer)) {
          out.push(commentBuffer);
        } else {
          removedCount++;
        }
        commentBuffer = '';
        inBlockComment = false;
        i += 2;
        continue;
      }
      i++;
      continue;
    }

    // String states
    if (inSingle) {
      out.push(ch);
      if (ch === '\\' && i + 1 < len) {
        out.push(next);
        i += 2;
        continue;
      }
      if (ch === "'") inSingle = false;
      i++;
      continue;
    }
    if (inDouble) {
      out.push(ch);
      if (ch === '\\' && i + 1 < len) {
        out.push(next);
        i += 2;
        continue;
      }
      if (ch === '"') inDouble = false;
      i++;
      continue;
    }
    if (inBacktick) {
      out.push(ch);
      if (ch === '\\' && i + 1 < len) {
        out.push(next);
        i += 2;
        continue;
      }
      if (ch === '`') inBacktick = false;
      i++;
      continue;
    }

    // Enter string
    if (ch === "'") {
      inSingle = true;
      out.push(ch);
      i++;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      out.push(ch);
      i++;
      continue;
    }
    if (ch === '`') {
      inBacktick = true;
      out.push(ch);
      i++;
      continue;
    }

    // Comments (outside strings)
    if (!isHashLang && !isSqlLang && ch === '/' && next === '/') {
      inLineComment = true;
      commentBuffer = '//';
      i += 2;
      continue;
    }
    if (!isHashLang && ch === '/' && next === '*') {
      inBlockComment = true;
      commentBuffer = '/*';
      i += 2;
      continue;
    }
    if (isHashLang && ch === '#') {
      // Preserve shebang #!/
      if (next === '!' && (i === 0 || code[i - 1] === '\n')) {
        out.push(ch);
        i++;
        continue;
      }
      inLineComment = true;
      commentBuffer = '#';
      i++;
      continue;
    }
    if (isSqlLang && ch === '-' && next === '-') {
      inLineComment = true;
      commentBuffer = '--';
      i += 2;
      continue;
    }
    if (isJsonLang && ch === '/' && next === '/') {
      inLineComment = true;
      commentBuffer = '//';
      i += 2;
      continue;
    }

    out.push(ch);
    i++;
  }

  if (inLineComment) {
    if (PRESERVE_COMMENT_REGEX.test(commentBuffer)) {
      out.push(commentBuffer);
    } else {
      removedCount++;
    }
  }
  if (inBlockComment) {
    out.push(commentBuffer);
  }

  return { code: out.join(''), removedCount };
}

function compactCodeWhitespace(
  code: string,
  lang: string,
  aggressive: boolean,
): string {
  const isIndentSensitive = ['py', 'python', 'yaml', 'yml', 'makefile'].includes(
    lang.toLowerCase().trim(),
  );

  const lines = code
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''));

  const compacted: string[] = [];
  let blankStreak = 0;

  for (const line of lines) {
    if (line.trim() === '') {
      blankStreak++;
      if (!aggressive && blankStreak <= 1 && compacted.length > 0) {
        compacted.push('');
      }
      continue;
    }
    blankStreak = 0;

    if (aggressive && !isIndentSensitive) {
      // Normalize 4-space indentation to 2-space indentation safely
      const leadingMatch = line.match(/^(\s+)/);
      if (leadingMatch) {
        const spaces = leadingMatch[1].replace(/\t/g, '  ').length;
        const shrunk = ' '.repeat(Math.floor(spaces / 2));
        compacted.push(shrunk + line.trimStart());
      } else {
        compacted.push(line);
      }
    } else {
      compacted.push(line);
    }
  }

  // Remove standalone blank lines created immediately after stripping full-line comments
  const collapsed = compacted.filter((line, idx) => {
    if (line === '' && idx > 0 && /\{\s*$/.test(compacted[idx - 1])) {
      return false;
    }
    return true;
  });

  while (collapsed.length > 0 && collapsed[collapsed.length - 1] === '') {
    collapsed.pop();
  }

  return collapsed.join('\n');
}

export interface CodeCompressionResult {
  text: string;
  blocksFound: number;
  blocksCompressed: number;
  commentsRemoved: number;
  jsonMinified: number;
  highlights: DiffHighlight[];
}

export function applyCodeCompression(
  input: string,
  aggressiveness: 'conservative' | 'balanced' | 'aggressive' = 'balanced',
): CodeCompressionResult {
  const fenceRegex = /```([^\n`]*)\n([\s\S]*?)```/g;
  let blocksFound = 0;
  let blocksCompressed = 0;
  let commentsRemoved = 0;
  let jsonMinified = 0;
  const highlights: DiffHighlight[] = [];

  const text = input.replace(fenceRegex, (fullMatch, lang: string, body: string) => {
    blocksFound++;
    const normalizedLang = (lang || '').trim();
    const { code: stripped, removedCount } = stripCommentsFromCode(body, normalizedLang);
    const compacted = compactCodeWhitespace(
      stripped,
      normalizedLang,
      aggressiveness === 'aggressive',
    );

    if (
      normalizedLang.toLowerCase() === 'json' &&
      removedCount > 0 &&
      (compacted.startsWith('{') || compacted.startsWith('['))
    ) {
      if (compacted.length < body.trim().length) {
        jsonMinified++;
      }
    } else {
      commentsRemoved += removedCount;
    }

    const rebuilt = `\`\`\`${normalizedLang}\n${compacted}\n\`\`\``;
    if (rebuilt.length < fullMatch.length) {
      blocksCompressed++;
      highlights.push({
        kind: 'replaced',
        original: `\`\`\`${normalizedLang} (${body.split('\n').length} lines, ${body.length} chars)`,
        replacement: `\`\`\`${normalizedLang} (${compacted.split('\n').length} lines, ${compacted.length} chars)`,
        reason:
          removedCount > 0
            ? normalizedLang.toLowerCase() === 'json'
              ? 'Minified JSON block'
              : `Stripped ${removedCount} comment(s) & excess whitespace`
            : 'Compacted blank lines & indentation',
      });
      return rebuilt;
    }
    return fullMatch;
  });

  return {
    text,
    blocksFound,
    blocksCompressed,
    commentsRemoved,
    jsonMinified,
    highlights,
  };
}
