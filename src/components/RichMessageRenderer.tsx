import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

function cleanMathText(expr: string): string {
  let out = expr
    .replace(/\\(?:text|mathrm|mathbf|textbf|textit|mathit|ce|underline|overline)\{([^}]*)\}/g, '$1')
    .replace(/\\(?:left|right|big|Big|bigg|Bigg)\b/g, '')
    .replace(/\\(?:quad|qquad|,|;|!|:|space)\b/g, ' ')
    .replace(/\\rightarrow|\\longrightarrow|\\to\b/g, ' → ')
    .replace(/\\leftarrow|\\longleftarrow\b/g, ' ← ')
    .replace(/\\leftrightarrow|\\rightleftharpoons\b/g, ' ⇌ ')
    .replace(/\\Rightarrow|\\implies\b/g, ' ⇒ ')
    .replace(/\\times\b/g, '×')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\div\b/g, '÷')
    .replace(/\\pm\b/g, '±')
    .replace(/\\leq|\\le\b/g, '≤')
    .replace(/\\geq|\\ge\b/g, '≥')
    .replace(/\\neq\b/g, '≠')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\equiv\b/g, '≡')
    .replace(/\\propto\b/g, '∝')
    .replace(/\\infty\b/g, '∞')
    .replace(/\\bullet\b/g, '•')
    .replace(/\^\{\s*\\circ\s*\}|\^\\circ|\\circ|\\degree\b/g, '°')
    .replace(/\\Delta\b/g, 'Δ')
    .replace(/\\alpha\b/g, 'α')
    .replace(/\\beta\b/g, 'β')
    .replace(/\\gamma\b/g, 'γ')
    .replace(/\\theta\b/g, 'θ')
    .replace(/\\lambda\b/g, 'λ')
    .replace(/\\mu\b/g, 'μ')
    .replace(/\\rho\b/g, 'ρ')
    .replace(/\\omega\b/g, 'ω')
    .replace(/\\Sigma\b/g, 'Σ')
    .replace(/\\pi\b/g, 'π')
    .replace(/\\Omega\b/g, 'Ω')
    .replace(/\\sqrt\{([^}]+)\}/g, (_, inner) => (inner.length <= 2 ? `√${inner}` : `√(${inner})`));

  // Repeat frac cleanup for nested simple fractions
  for (let pass = 0; pass < 3; pass++) {
    out = out.replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, (_, num, den) => {
      const n = num.trim();
      const d = den.trim();
      const left = n.includes(' ') || n.includes('+') || n.includes('-') ? `(${n})` : n;
      const right = d.includes(' ') || d.includes('+') || d.includes('-') ? `(${d})` : d;
      return `${left} / ${right}`;
    });
  }

  return out.replace(/\s+/g, ' ').trim();
}

function renderReadableMathNodes(expr: string, keyPrefix: string): React.ReactNode {
  const cleaned = cleanMathText(expr);
  const subSupRegex = /(\^\{[^}]+\}|_\{[^}]+\}|\^[A-Za-z0-9+\-]+|_[A-Za-z0-9+\-]+)/g;
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = subSupRegex.exec(cleaned)) !== null) {
    if (match.index > last) {
      nodes.push(cleaned.slice(last, match.index));
    }
    const token = match[0];
    const isSup = token.startsWith('^');
    const inner = token.slice(1).replace(/^\{|\}$/g, '');
    if (isSup) {
      nodes.push(
        <sup key={`${keyPrefix}-sup-${idx++}`} className="text-[0.75em] leading-none">
          {inner}
        </sup>
      );
    } else {
      nodes.push(
        <sub key={`${keyPrefix}-sub-${idx++}`} className="text-[0.75em] leading-none">
          {inner}
        </sub>
      );
    }
    last = match.index + token.length;
  }
  if (last < cleaned.length) {
    nodes.push(cleaned.slice(last));
  }
  return nodes;
}

function renderInline(text: string): React.ReactNode[] {
  const tokenRegex =
    /(\$\$[^$]+\$\$|\\\[[^\]\n]+\\\]|\\\([^)\n]+\\\)|\$[^\s$\n](?:[^$\n]*[^\s$\n])?\$|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g;
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  const pushPlain = (segment: string) => {
    if (!segment) return;
    parts.push(segment.includes('\\') ? cleanMathText(segment) : segment);
  };

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      pushPlain(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (
      (token.startsWith('$$') && token.endsWith('$$')) ||
      (token.startsWith('\\[') && token.endsWith('\\]')) ||
      (token.startsWith('\\(') && token.endsWith('\\)'))
    ) {
      const inner = token.slice(2, -2);
      parts.push(
        <span key={key++} className="font-semibold text-sky-700 dark:text-[#38BDF8]">
          {renderReadableMathNodes(inner, `math-${key}`)}
        </span>
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      const inner = token.slice(1, -1);
      const looksLikeCurrencyRange = /^\d+(?:[.,]\d+)?\s+(?:to|and|or|-)\s+\d+/i.test(inner);
      if (looksLikeCurrencyRange) {
        parts.push(token);
      } else {
        parts.push(
          <span key={key++} className="font-semibold text-sky-700 dark:text-[#38BDF8]">
            {renderReadableMathNodes(inner, `math-${key}`)}
          </span>
        );
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-bold text-slate-900 dark:text-white">
          {renderInline(token.slice(2, -2))}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key++} className="italic">
          {renderInline(token.slice(1, -1))}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key++}
          className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-xs text-slate-900 dark:bg-[#07111F] dark:text-[#28C7F7]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIdx = match.index + token.length;
  }
  if (lastIdx < text.length) {
    pushPlain(text.slice(lastIdx));
  }
  return parts;
}

const CodeBlock: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  function copyCode() {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-slate-300 bg-slate-900 text-slate-100 dark:border-[#1E3554] dark:bg-[#07111F]">
      <div className="flex items-center justify-between border-b border-slate-700/80 px-3 py-1.5 text-[11px] text-slate-300">
        <span className="font-mono uppercase">{language || 'code'}</span>
        <button
          type="button"
          onClick={copyCode}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 hover:bg-slate-800"
        >
          {copied ? <Check className="h-3 w-3 text-[#22C55E]" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const RichMessageRenderer: React.FC<{ content: string }> = ({ content }) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      blocks.push(<CodeBlock key={blockKey++} language={lang} code={codeLines.join('\n')} />);
      continue;
    }

    // Display math block $$...$$ or \[...\] (single-line or multi-line)
    if (
      (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) ||
      (trimmed.startsWith('\\[') && trimmed.endsWith('\\]') && trimmed.length > 4)
    ) {
      blocks.push(
        <div
          key={blockKey++}
          dir="ltr"
          className="my-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-100/80 px-3 py-2 text-center text-sm font-semibold text-sky-800 dark:border-[#1E3554] dark:bg-[#07111F] dark:text-[#28C7F7]"
        >
          {renderReadableMathNodes(trimmed.slice(2, -2), `disp-${blockKey}`)}
        </div>
      );
      i++;
      continue;
    }

    if (trimmed === '$$' || trimmed === '\\[') {
      const closeDelimiter = trimmed === '$$' ? '$$' : '\\]';
      const mathLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== closeDelimiter) {
        mathLines.push(lines[i].trim());
        i++;
      }
      i++; // skip closing delimiter
      blocks.push(
        <div
          key={blockKey++}
          dir="ltr"
          className="my-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-100/80 px-3 py-2 text-center text-sm font-semibold text-sky-800 dark:border-[#1E3554] dark:bg-[#07111F] dark:text-[#28C7F7]"
        >
          {renderReadableMathNodes(mathLines.join(' '), `disp-multi-${blockKey}`)}
        </div>
      );
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push(<hr key={blockKey++} className="my-3 border-slate-200 dark:border-[#1E3554]" />);
      i++;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const cls =
        level === 1
          ? 'text-base font-extrabold mt-3 mb-1.5 text-slate-900 dark:text-white'
          : level === 2
          ? 'text-[15px] font-bold mt-3 mb-1 text-sky-700 dark:text-[#28C7F7]'
          : 'text-sm font-bold mt-2 mb-1 text-slate-900 dark:text-[#F8FAFC]';
      blocks.push(
        <p key={blockKey++} dir="auto" className={cls}>
          {renderInline(text)}
        </p>
      );
      i++;
      continue;
    }

    // Markdown table
    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
      const parseCells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseCells(lines[i]);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseCells(lines[i]));
        i++;
      }
      blocks.push(
        <div key={blockKey++} className="my-2 overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1E3554]">
          <table className="w-full text-start text-xs">
            <thead className="bg-slate-100 text-slate-800 dark:bg-[#07111F] dark:text-[#F8FAFC]">
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-3 py-2 font-bold border-b border-slate-200 dark:border-[#1E3554]">
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E3554]">
              {rows.map((r, rIdx) => (
                <tr key={rIdx}>
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 align-top text-slate-700 dark:text-[#A8B7CA]">
                      {renderInline(r[cIdx] || '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Bullet list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={blockKey++} dir="auto" className="my-1.5 list-disc ps-5 space-y-1">
          {items.map((it, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(it)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Numbered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={blockKey++} dir="auto" className="my-1.5 list-decimal ps-5 space-y-1">
          {items.map((it, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(it)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote
          key={blockKey++}
          dir="auto"
          className="my-2 border-s-4 border-[#28C7F7] bg-sky-50/50 px-3 py-2 text-xs italic text-slate-700 dark:bg-[#07111F]/60 dark:text-[#A8B7CA]"
        >
          {renderInline(quoteLines.join(' '))}
        </blockquote>
      );
      continue;
    }

    // Standard paragraph
    const paraLines: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4}\s|```|\$\$|\\\[|[-*•]\s|\d+[.)]\s|>|\|)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p key={blockKey++} dir="auto" className="my-1.5 leading-relaxed">
        {renderInline(paraLines.join(' '))}
      </p>
    );
  }

  return <div className="space-y-1 text-sm">{blocks}</div>;
};
