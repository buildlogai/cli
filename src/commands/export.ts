import fs from 'fs/promises';
import path from 'path';
import { readBuildlog, getDefaultOutputPath } from '../utils/files.js';
import {
  colors,
  success,
  error,
  spinner,
  formatDate,
  formatDuration,
} from '../utils/ui.js';
import {
  ENTRY_TYPE_ICONS,
  type Buildlog,
  type Session,
  type Entry,
  type EntryType,
} from '../types/index.js';

interface ExportOptions {
  format?: 'markdown' | 'html' | 'json';
  output?: string;
  theme?: 'light' | 'dark';
}

export async function exportCommand(
  filePath: string,
  options: ExportOptions
): Promise<void> {
  const format = options.format || 'markdown';
  const spin = spinner(`Exporting to ${format}...`);
  spin.start();

  try {
    const buildlog = await readBuildlog(filePath);

    let content: string;
    let extension: string;

    switch (format) {
      case 'markdown':
        content = exportToMarkdown(buildlog);
        extension = 'md';
        break;
      case 'html':
        content = exportToHtml(buildlog, options.theme || 'light');
        extension = 'html';
        break;
      case 'json':
        content = JSON.stringify(buildlog, null, 2);
        extension = 'json';
        break;
      default:
        throw new Error(`Unknown format: ${format}`);
    }

    const outputPath = options.output || getDefaultOutputPath(filePath, extension);
    await fs.writeFile(outputPath, content, 'utf-8');

    spin.succeed(`Exported to ${colors.highlight(outputPath)}`);
    success(`Format: ${format.toUpperCase()}`);

    const stats = await fs.stat(outputPath);
    console.log(colors.muted(`  Size: ${formatBytes(stats.size)}`));
  } catch (err) {
    spin.fail('Export failed');
    error((err as Error).message);
    process.exit(1);
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ============================================================================
// Markdown Export
// ============================================================================

function exportToMarkdown(buildlog: Buildlog): string {
  const lines: string[] = [];

  // Header
  lines.push(`# ${buildlog.project.name}`);
  lines.push('');

  if (buildlog.project.description) {
    lines.push(`> ${buildlog.project.description}`);
    lines.push('');
  }

  // Metadata
  lines.push('## Project Info');
  lines.push('');
  lines.push(`- **Author:** ${buildlog.author.name}${buildlog.author.email ? ` <${buildlog.author.email}>` : ''}`);

  if (buildlog.project.repository) {
    lines.push(`- **Repository:** [${buildlog.project.repository.url}](${buildlog.project.repository.url})`);
  }

  if (buildlog.project.techStack && buildlog.project.techStack.length > 0) {
    lines.push(`- **Tech Stack:** ${buildlog.project.techStack.join(', ')}`);
  }

  lines.push(`- **Created:** ${formatDate(buildlog.meta.createdAt)}`);
  lines.push(`- **Last Updated:** ${formatDate(buildlog.meta.updatedAt)}`);
  lines.push('');

  // Sessions
  lines.push('---');
  lines.push('');

  buildlog.sessions.forEach((session, sessionIndex) => {
    lines.push(...exportSessionToMarkdown(session, sessionIndex + 1));
  });

  return lines.join('\n');
}

function exportSessionToMarkdown(session: Session, sessionNumber: number): string[] {
  const lines: string[] = [];

  lines.push(`## Session ${sessionNumber}: ${session.title || 'Untitled'}`);
  lines.push('');
  lines.push(`*Started: ${formatDate(session.startTime)}*`);

  if (session.endTime) {
    lines.push(`*Ended: ${formatDate(session.endTime)}*`);
  }

  if (session.description) {
    lines.push('');
    lines.push(session.description);
  }

  if (session.tags && session.tags.length > 0) {
    lines.push('');
    lines.push(`Tags: ${session.tags.map((t) => `\`${t}\``).join(' ')}`);
  }

  lines.push('');

  session.entries.forEach((entry, entryIndex) => {
    lines.push(...exportEntryToMarkdown(entry, entryIndex + 1));
  });

  lines.push('---');
  lines.push('');

  return lines;
}

function exportEntryToMarkdown(entry: Entry, entryNumber: number): string[] {
  const lines: string[] = [];
  const icon = ENTRY_TYPE_ICONS[entry.type] || '•';
  const title = entry.title || entry.type.charAt(0).toUpperCase() + entry.type.slice(1);

  lines.push(`### ${icon} ${entryNumber}. ${title}`);
  lines.push('');
  lines.push(`*${formatDate(entry.timestamp)}*${entry.duration ? ` (${formatDuration(entry.duration)})` : ''}`);
  lines.push('');
  lines.push(entry.content);
  lines.push('');

  // Code blocks
  if (entry.code && entry.code.length > 0) {
    entry.code.forEach((block) => {
      if (block.filename) {
        lines.push(`**${block.filename}**`);
      }
      lines.push('```' + block.language);
      lines.push(block.code);
      lines.push('```');
      lines.push('');
    });
  }

  // Terminal blocks
  if (entry.terminal && entry.terminal.length > 0) {
    entry.terminal.forEach((block) => {
      lines.push('```bash');
      lines.push(`$ ${block.command}`);
      if (block.output) {
        lines.push(block.output);
      }
      lines.push('```');
      lines.push('');
    });
  }

  // Links
  if (entry.links && entry.links.length > 0) {
    lines.push('**Links:**');
    entry.links.forEach((link) => {
      const title = link.title || link.url;
      lines.push(`- [${title}](${link.url})${link.description ? ` - ${link.description}` : ''}`);
    });
    lines.push('');
  }

  // Tags
  if (entry.tags && entry.tags.length > 0) {
    lines.push(`Tags: ${entry.tags.map((t) => `\`${t}\``).join(' ')}`);
    lines.push('');
  }

  return lines;
}

// ============================================================================
// HTML Export
// ============================================================================

function exportToHtml(buildlog: Buildlog, theme: 'light' | 'dark'): string {
  const isDark = theme === 'dark';

  const styles = `
    :root {
      --bg: ${isDark ? '#1a1a2e' : '#ffffff'};
      --text: ${isDark ? '#eaeaea' : '#333333'};
      --accent: #00d9ff;
      --secondary: #ff6b6b;
      --muted: ${isDark ? '#666' : '#999'};
      --border: ${isDark ? '#333' : '#eee'};
      --code-bg: ${isDark ? '#0d1117' : '#f6f8fa'};
    }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.6;
      max-width: 900px;
      margin: 0 auto;
      padding: 2rem;
    }
    h1 { color: var(--accent); margin-bottom: 0.5rem; }
    h2 { color: var(--secondary); margin: 2rem 0 1rem; border-bottom: 2px solid var(--border); padding-bottom: 0.5rem; }
    h3 { margin: 1.5rem 0 0.5rem; }
    .meta { color: var(--muted); font-size: 0.9rem; margin-bottom: 0.5rem; }
    .description { font-style: italic; color: var(--muted); margin: 1rem 0; padding: 1rem; border-left: 3px solid var(--accent); }
    .info-list { list-style: none; margin: 1rem 0; }
    .info-list li { margin: 0.5rem 0; }
    .info-list strong { color: var(--accent); }
    .session { background: ${isDark ? '#16213e' : '#f9f9f9'}; border-radius: 8px; padding: 1.5rem; margin: 1.5rem 0; }
    .entry { border-left: 3px solid var(--accent); padding-left: 1rem; margin: 1rem 0; }
    .entry-header { display: flex; align-items: center; gap: 0.5rem; }
    .entry-icon { font-size: 1.2rem; }
    .entry-type { text-transform: uppercase; font-size: 0.75rem; color: var(--accent); font-weight: bold; }
    .content { margin: 0.5rem 0; }
    pre {
      background: var(--code-bg);
      border-radius: 6px;
      padding: 1rem;
      overflow-x: auto;
      font-family: 'JetBrains Mono', 'Fira Code', monospace;
      font-size: 0.9rem;
      margin: 0.5rem 0;
    }
    code { font-family: inherit; }
    .terminal { background: #0d1117; color: #58a6ff; }
    .terminal .command::before { content: '$ '; color: #7ee787; }
    .tags { display: flex; gap: 0.5rem; flex-wrap: wrap; margin: 0.5rem 0; }
    .tag { background: var(--accent); color: ${isDark ? '#000' : '#fff'}; padding: 0.2rem 0.5rem; border-radius: 4px; font-size: 0.75rem; }
    a { color: var(--accent); }
    .footer { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid var(--border); color: var(--muted); font-size: 0.85rem; text-align: center; }
  `;

  const entryHtml = (entry: Entry): string => {
    const icon = ENTRY_TYPE_ICONS[entry.type];
    const codeBlocks = (entry.code || [])
      .map((b) => `<pre><code class="language-${b.language}">${escapeHtml(b.code)}</code></pre>`)
      .join('');
    const terminalBlocks = (entry.terminal || [])
      .map(
        (b) =>
          `<pre class="terminal"><code><span class="command">${escapeHtml(b.command)}</span>${b.output ? '\n' + escapeHtml(b.output) : ''}</code></pre>`
      )
      .join('');
    const tagsHtml = (entry.tags || [])
      .map((t) => `<span class="tag">${escapeHtml(t)}</span>`)
      .join('');

    return `
      <div class="entry">
        <div class="entry-header">
          <span class="entry-icon">${icon}</span>
          <span class="entry-type">${entry.type}</span>
          ${entry.title ? `<strong>${escapeHtml(entry.title)}</strong>` : ''}
        </div>
        <div class="meta">${formatDate(entry.timestamp)}${entry.duration ? ` • ${formatDuration(entry.duration)}` : ''}</div>
        <div class="content">${escapeHtml(entry.content)}</div>
        ${codeBlocks}
        ${terminalBlocks}
        ${tagsHtml ? `<div class="tags">${tagsHtml}</div>` : ''}
      </div>
    `;
  };

  const sessionsHtml = buildlog.sessions
    .map(
      (session, i) => `
      <div class="session">
        <h2>Session ${i + 1}: ${escapeHtml(session.title || 'Untitled')}</h2>
        <div class="meta">Started: ${formatDate(session.startTime)}</div>
        ${session.description ? `<p class="description">${escapeHtml(session.description)}</p>` : ''}
        ${session.entries.map(entryHtml).join('')}
      </div>
    `
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(buildlog.project.name)} - Buildlog</title>
  <style>${styles}</style>
</head>
<body>
  <h1>${escapeHtml(buildlog.project.name)}</h1>
  ${buildlog.project.description ? `<p class="description">${escapeHtml(buildlog.project.description)}</p>` : ''}

  <ul class="info-list">
    <li><strong>Author:</strong> ${escapeHtml(buildlog.author.name)}</li>
    ${buildlog.project.techStack ? `<li><strong>Tech Stack:</strong> ${buildlog.project.techStack.map(escapeHtml).join(', ')}</li>` : ''}
    <li><strong>Created:</strong> ${formatDate(buildlog.meta.createdAt)}</li>
  </ul>

  ${sessionsHtml}

  <div class="footer">
    Generated by <a href="https://buildlog.ai">buildlog</a> • ${new Date().toISOString().split('T')[0]}
  </div>
</body>
</html>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
