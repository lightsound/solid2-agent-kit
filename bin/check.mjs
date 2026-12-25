// `check`: the filesystem driver for the pattern gate — walk the sources,
// read them, run the scanners, print the findings.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { flagValue, positionalArgs } from './context.mjs';
import { CHECKS, importedNames } from './scanners.mjs';

export const SOURCE_FILE = /(?<!\.d)\.(?:tsx?|jsx)$/;

// Words after which an expression starts, so `/` opens a regex and `<` a JSX tag.
const EXPRESSION_KEYWORDS = new Set(
  'return typeof instanceof in of new delete void throw case do else yield await default extends'.split(' '),
);
const WORD_CHAR = /[\w$]|[^\x00-\x7F\s]/;
const TAG_CHAR = /[\w$.:-]|[^\x00-\x7F\s]/;

// Blank comments (preserving newlines and offsets) so banned tokens mentioned
// in comments ("migrated off createResource") do not trip the gate. String,
// template, regex, and JSX text contents are preserved — some checks match
// string literals ("use client"). This is a small lexer, not a parser: whether
// `/` opens a regex or `<` a JSX element is decided from the preceding token,
// and a `<` that does not complete as an element (a TypeScript generic or type
// assertion) is read as an operator.
export function stripComments(content) {
  const comments = []; // [start, end) ranges to blank
  const notJsx = new Set(); // `<` offsets already known not to open an element

  // Each reader takes a start offset and returns the offset just past what it
  // read; -1 means it never closed.

  // Returns `i` itself when no comment starts there.
  function comment(i) {
    if (content[i] !== '/' || (content[i + 1] !== '/' && content[i + 1] !== '*')) return i;
    const line = content[i + 1] === '/';
    const found = content.indexOf(line ? '\n' : '*/', i + 2);
    const end = found === -1 ? content.length : found + (line ? 0 : 2);
    comments.push([i, end]);
    return end;
  }

  function trivia(i) {
    for (;;) {
      if (/\s/.test(content[i] ?? '')) {
        i += 1;
      } else {
        const end = comment(i);
        if (end === i) return i;
        i = end;
      }
    }
  }

  // A quoted string cannot span lines, so a stray quote stops at the newline.
  function quoted(i) {
    const quote = content[i];
    for (i += 1; i < content.length && content[i] !== '\n'; i += 1) {
      if (content[i] === '\\') i += 1;
      else if (content[i] === quote) return i + 1;
    }
    return i;
  }

  function template(i) {
    for (i += 1; i < content.length; i += 1) {
      if (content[i] === '\\') i += 1;
      else if (content[i] === '`') return i + 1;
      else if (content[i] === '$' && content[i + 1] === '{') {
        const end = code(i + 2, true);
        if (end === -1) return -1;
        i = end - 1;
      }
    }
    return -1;
  }

  function regex(i) {
    let inClass = false;
    for (i += 1; i < content.length && content[i] !== '\n'; i += 1) {
      const ch = content[i];
      if (ch === '\\') i += 1;
      else if (ch === '[') inClass = true;
      else if (ch === ']') inClass = false;
      else if (ch === '/' && !inClass) {
        do i += 1;
        while (/[a-z]/.test(content[i] ?? ''));
        return i;
      }
    }
    return -1;
  }

  function tagName(i) {
    while (TAG_CHAR.test(content[i] ?? '')) i += 1;
    return i;
  }

  // Explicit type arguments on a tag: `<Select<Option> …>`.
  function typeArguments(i) {
    let depth = 0;
    while (i < content.length) {
      const ch = content[i];
      const afterComment = comment(i);
      if (afterComment !== i) {
        i = afterComment;
        continue;
      }
      if (ch === '"' || ch === "'") {
        i = quoted(i);
        continue;
      }
      if (ch === '`') {
        i = template(i);
        if (i === -1) return -1;
        continue;
      }
      if (ch === '<') depth += 1;
      else if (ch === '>' && content[i - 1] !== '=') depth -= 1;
      i += 1;
      if (depth === 0) return i;
    }
    return -1;
  }

  function element(start) {
    if (notJsx.has(start)) return -1;
    const mark = comments.length;
    const end = elementBody(start);
    if (end === -1) {
      notJsx.add(start);
      comments.length = mark;
    }
    return end;
  }

  function elementBody(start) {
    let i = tagName(start + 1);
    const name = content.slice(start + 1, i);
    if (content[i] === '<') i = typeArguments(i);
    if (i === -1) return -1;

    // Attributes, up to `>` or `/>`. A fragment (`<>`) has none.
    for (;;) {
      i = trivia(i);
      if (content[i] === '>') break;
      if (content[i] === '/' && content[i + 1] === '>') return i + 2;
      if (content[i] === '{') {
        i = code(i + 1, true);
      } else {
        const end = tagName(i);
        if (end === i || name === '') return -1;
        i = trivia(end);
        if (content[i] !== '=') continue;
        i = trivia(i + 1);
        if (content[i] === '{') i = code(i + 1, true);
        else if (content[i] === '<') i = element(i);
        else if (content[i] === '"' || content[i] === "'") {
          // Attribute strings have no escapes and may span lines.
          const close = content.indexOf(content[i], i + 1);
          i = close === -1 ? -1 : close + 1;
        } else return -1;
      }
      if (i === -1) return -1;
    }

    // Children: text is opaque; only `{…}` and tags are syntax.
    i += 1;
    while (i < content.length) {
      const ch = content[i];
      // A bare `}` is not legal JSX text, so this is not an element. A bare `>`
      // is not either, but is tolerated so comments after it are still found.
      if (ch === '}') return -1;
      if (ch === '{') i = code(i + 1, true);
      else if (ch === '<') {
        const slash = trivia(i + 1);
        if (content[slash] !== '/') i = element(i);
        else {
          const nameStart = trivia(slash + 1);
          const nameEnd = tagName(nameStart);
          const close = trivia(nameEnd);
          const matches = content.slice(nameStart, nameEnd) === name && content[close] === '>';
          return matches ? close + 1 : -1;
        }
      } else i += 1;
      if (i === -1) return -1;
    }
    return -1;
  }

  // Ordinary code. When `nested` (inside `${…}` or a JSX `{…}`), returns just
  // past the unmatched `}`.
  function code(i, nested) {
    let prev = nested ? '(' : ''; // last significant token
    let expression = true; // may an expression start here?
    const parens = []; // true for `if (…)` and friends: a statement follows
    const braces = []; // true for object literals: a value ends at their `}`
    while (i < content.length) {
      const ch = content[i];
      const next = content[i + 1];
      const afterComment = comment(i);
      if (afterComment !== i) {
        i = afterComment;
        continue;
      }
      if (/\s/.test(ch)) {
        i += 1;
        continue;
      }
      if (WORD_CHAR.test(ch)) {
        const start = i;
        const number = /\d/.test(ch);
        while (WORD_CHAR.test(content[i] ?? '') || (number && content[i] === '.')) i += 1;
        const word = prev === '.' || prev === '#' ? '' : content.slice(start, i);
        expression = EXPRESSION_KEYWORDS.has(word);
        if (!(word === 'await' && prev === 'for')) prev = word || 'value';
        continue;
      }
      let token = ch;
      let end = i + 1;
      // Where a regex literal or JSX element starting here ends, else -1.
      let literal = -1;
      if (expression && ch === '/') literal = regex(i);
      else if (expression && ch === '<' && (next === '>' || WORD_CHAR.test(next ?? ''))) literal = element(i);
      if (literal !== -1) {
        end = literal;
        expression = false;
      } else if (ch === '"' || ch === "'") {
        end = quoted(i);
        expression = false;
      } else if (ch === '`') {
        end = template(i);
        if (end === -1) end = content.length;
        expression = false;
      } else if (ch === '(') {
        parens.push(['if', 'while', 'for', 'with'].includes(prev));
        expression = true;
      } else if (ch === ')') {
        expression = parens.pop() ?? false;
      } else if (ch === ']') {
        expression = false;
      } else if (ch === '{') {
        braces.push(expression && !['', ';', '{', '}', '=>', ')', '>', 'do', 'else'].includes(prev));
        expression = true;
      } else if (ch === '}') {
        if (braces.length === 0 && nested) return i + 1;
        expression = !braces.pop();
      } else if ((ch === '+' || ch === '-') && next === ch) {
        end = i + 2; // `++` / `--` leave the position as it was
      } else if (ch === '!' && next !== '=' && !expression) {
        // TypeScript non-null assertion: still after a value.
      } else if (ch === '=' && next === '>') {
        token = '=>';
        end = i + 2;
        expression = true;
      } else if (ch === '.' && next === '.' && content[i + 2] === '.') {
        token = '...';
        end = i + 3;
        expression = true;
      } else {
        expression = true;
      }
      prev = token;
      i = end;
    }
    return nested ? -1 : i;
  }

  code(0, false);

  let out = '';
  let copied = 0;
  for (const [start, end] of comments) {
    out += content.slice(copied, start) + content.slice(start, end).replace(/[^\n]/g, ' ');
    copied = end;
  }
  return out + content.slice(copied);
}

// Dependencies and dot-directories (.git, build caches, installed agent
// guidance) are never project sources, so `check .` stays meaningful.
export function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && !entry.name.startsWith('.')) yield* walk(path);
    } else if (SOURCE_FILE.test(entry.name)) {
      yield path;
    }
  }
}

// One formatted finding per pattern match: "path:line [id] message\n  > source".
// Patterns run against comment-stripped content (same offsets); the quoted
// source line comes from the original file.
export function fileFindings(file, relativeTo) {
  const raw = readFileSync(file, 'utf8');
  const content = stripComments(raw);
  const lines = raw.split('\n');
  const findings = [];
  for (const rule of CHECKS) {
    const exempt = rule.exemptImportsFrom ? importedNames(content, rule.exemptImportsFrom) : null;
    for (const match of rule.find ? rule.find(content) : content.matchAll(rule.pattern)) {
      if (exempt?.has(match[0].match(/[\w$]+/)[0])) continue;
      const lineNumber = content.slice(0, match.index).split('\n').length;
      findings.push(
        `${relative(relativeTo, file) || file}:${lineNumber} [${rule.id}] ${rule.message}\n  > ${lines[lineNumber - 1].trim()}`,
      );
    }
  }
  return findings;
}

export function check() {
  const target = resolve(flagValue('--target', '.'));
  const pathArgs = positionalArgs();

  let files;
  let scanned;
  let walked = true;
  if (pathArgs.length > 0) {
    // Explicit path mode: named directories are walked, named files are
    // checked when they are .ts/.tsx/.jsx sources.
    files = [];
    scanned = pathArgs;
    walked = false;
    // A missing path is always an error: a deleted file, a misspelled file, and
    // a renamed source directory look the same here, and only the list's
    // producer knows which it was.
    for (const arg of pathArgs) {
      const path = resolve(target, arg);
      if (!existsSync(path)) {
        console.error(
          `solid2-kit check — path not found: ${path} (drop deleted files from a changed-file list with \`git diff --name-only --diff-filter=d\`)`,
        );
        process.exit(2);
      }
      if (statSync(path).isDirectory()) {
        walked = true;
        files.push(...walk(path));
      } else if (SOURCE_FILE.test(path)) {
        files.push(path);
      }
    }
  } else {
    const srcDir = resolve(target, flagValue('--dir', 'src'));
    if (!existsSync(srcDir)) {
      console.error(`solid2-kit check — source directory not found: ${srcDir} (use --dir)`);
      process.exit(2);
    }
    files = [...walk(srcDir)];
    scanned = [relative(target, srcDir) || '.'];
  }

  // A walk that found no sources points at the wrong tree; passing it would
  // read as a clean gate in CI and in agent loops. A list of named files with
  // no sources among them (changed-file pipelines on a docs-only change) has
  // nothing to gate and passes.
  if (files.length === 0 && !walked) {
    console.log('solid2-kit check — OK (no .ts/.tsx/.jsx sources among the named files; nothing to check).');
    return;
  }
  if (files.length === 0) {
    console.error(
      `solid2-kit check — no .ts/.tsx/.jsx sources found in ${scanned.join(', ')}; nothing was checked. Point --dir or [paths...] at the source tree.`,
    );
    process.exit(2);
  }

  let findings = 0;
  for (const file of files) {
    for (const finding of fileFindings(file, target)) {
      findings += 1;
      console.error(finding);
    }
  }

  if (findings > 0) {
    console.error(`\nsolid2-kit check — ${findings} finding(s) in ${files.length} file(s).`);
    process.exit(1);
  }
  console.log(`solid2-kit check — OK (${files.length} files scanned).`);
}
