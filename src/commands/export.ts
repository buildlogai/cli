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
  STEP_TYPE_ICONS,
  formatBytes,
  toSlim,
  type BuildlogFile,
  type BuildlogStep,
  type StepType,
} from '../types/index.js';

interface ExportOptions {
  format?: 'markdown' | 'html' | 'json' | 'slim';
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
      case 'slim':
        content = JSON.stringify(toSlim(buildlog), null, 2);
        extension = 'buildlog';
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

// ============================================================================
// Markdown Export
// ============================================================================

function exportToMarkdown(buildlog: BuildlogFile): string {
  const lines: string[] = [];

  // Header
  lines.push(`# ${buildlog.metadata.title}`);
  lines.push('');

  if (buildlog.metadata.description) {
    lines.push(`> ${buildlog.metadata.description}`);
    lines.push('');
  }

  // Metadata
  lines.push('## Overview');
  lines.push('');
  
  if (buildlog.metadata.author) {
    const authorName = buildlog.metadata.author.username 
      ? `@${buildlog.metadata.author.username}` 
      : buildlog.metadata.author.name || 'Unknown';
    lines.push(`- **Author:** ${authorName}`);
  }

  lines.push(`- **Format:** ${buildlog.format} (v${buildlog.version})`);
  lines.push(`- **Duration:** ${formatDuration(buildlog.metadata.durationSeconds)}`);
  lines.push(`- **Created:** ${formatDate(buildlog.metadata.createdAt)}`);
  lines.push(`- **Editor:** ${buildlog.metadata.editor}`);
  lines.push(`- **AI:** ${buildlog.metadata.aiProvider}${buildlog.metadata.model ? ` (${buildlog.metadata.model})` : ''}`);
  
  if (buildlog.metadata.language) {
    lines.push(`- **Language:** ${buildlog.metadata.language}`);
  }
  if (buildlog.metadata.framework) {
    lines.push(`- **Framework:** ${buildlog.metadata.framework}`);
  }
  
  lines.push(`- **Replicable:** ${buildlog.metadata.replicable ? 'Yes' : 'No'}`);
  lines.push('');

  // Tags
  if (buildlog.metadata.tags && buildlog.metadata.tags.length > 0) {
    lines.push(`**Tags:** ${buildlog.metadata.tags.map((t) => `\`${t}\``).join(' ')}`);
    lines.push('');
  }

  lines.push('---');
  lines.push('');

  // Steps
  lines.push('## Workflow Steps');
  lines.push('');

  buildlog.steps.forEach((step, index) => {
    lines.push(...exportStepToMarkdown(step, index + 1));
  });

  // Outcome
  lines.push('---');
  lines.push('');
  lines.push('## Outcome');
  lines.push('');
  
  const statusIcon = buildlog.outcome.status === 'success' ? '✅' : 
                     buildlog.outcome.status === 'partial' ? '⚠️' : 
                     buildlog.outcome.status === 'failure' ? '❌' : '❓';
  
  lines.push(`**Status:** ${statusIcon} ${buildlog.outcome.status.charAt(0).toUpperCase() + buildlog.outcome.status.slice(1)}`);
  lines.push('');
  lines.push(`> ${buildlog.outcome.summary}`);
  lines.push('');
  lines.push(`- **Files Created:** ${buildlog.outcome.filesCreated}`);
  lines.push(`- **Files Modified:** ${buildlog.outcome.filesModified}`);
  lines.push(`- **Can Replicate:** ${buildlog.outcome.canReplicate ? 'Yes' : 'No'}`);
  lines.push('');

  // Footer
  lines.push('---');
  lines.push('');
  lines.push(`*Generated from [buildlog](https://buildlog.dev)*`);

  return lines.join('\n');
}

function exportStepToMarkdown(step: BuildlogStep, stepNumber: number): string[] {
  const lines: string[] = [];
  const icon = STEP_TYPE_ICONS[step.type] || '•';
  const timestamp = formatDuration(step.timestamp);

  switch (step.type) {
    case 'prompt':
      lines.push(`### ${icon} Step ${stepNumber}: Prompt`);
      lines.push(`*${timestamp}*`);
      lines.push('');
      lines.push(step.content);
      if (step.response) {
        lines.push('');
        lines.push('**Response:**');
        lines.push('');
        lines.push(step.response);
      }
      break;

    case 'action':
      lines.push(`### ${icon} Step ${stepNumber}: ${step.summary}`);
      lines.push(`*${timestamp}*`);
      lines.push('');
      if (step.files && step.files.length > 0) {
        lines.push('**Files affected:**');
        step.files.forEach((f) => {
          lines.push(`- \`${f}\``);
        });
      }
      if (step.diff) {
        lines.push('');
        lines.push('```diff');
        lines.push(step.diff);
        lines.push('```');
      }
      break;

    case 'terminal':
      lines.push(`### ${icon} Step ${stepNumber}: Terminal`);
      lines.push(`*${timestamp}*`);
      lines.push('');
      lines.push('```bash');
      lines.push(`$ ${step.command}`);
      if (step.output) {
        lines.push(step.output);
      }
      lines.push('```');
      if (step.exitCode !== undefined && step.exitCode !== 0) {
        lines.push('');
        lines.push(`**Exit code:** ${step.exitCode}`);
      }
      break;

    case 'note':
      lines.push(`### ${icon} Step ${stepNumber}: Note`);
      lines.push(`*${timestamp}*`);
      lines.push('');
      lines.push(step.content);
      break;

    case 'checkpoint':
      lines.push(`### ${icon} Step ${stepNumber}: Checkpoint - ${step.name}`);
      lines.push(`*${timestamp}*`);
      if (step.description) {
        lines.push('');
        lines.push(step.description);
      }
      break;

    case 'error':
      lines.push(`### ${icon} Step ${stepNumber}: Error`);
      lines.push(`*${timestamp}*`);
      lines.push('');
      lines.push(`**${step.message}**`);
      if (step.stack) {
        lines.push('');
        lines.push('```');
        lines.push(step.stack);
        lines.push('```');
      }
      break;
  }

  lines.push('');
  return lines;
}

// ============================================================================
// HTML Export
// ============================================================================

function exportToHtml(buildlog: BuildlogFile, theme: 'light' | 'dark'): string {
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
    .step { border-left: 3px solid var(--accent); padding-left: 1rem; margin: 1rem 0; }
    .step-header { display: flex; align-items: center; gap: 0.5rem; }
    .step-icon { font-size: 1.2rem; }
    .step-type { text-transform: uppercase; font-size: 0.75rem; color: var(--accent); font-weight: bold; }
    .content { margin: 0.5rem 0; white-space: pre-wrap; }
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
    .outcome { background: ${isDark ? '#16213e' : '#f9f9f9'}; border-radius: 8px; padding: 1.5rem; margin: 1.5rem 0; }
    .status-success { color: #7ee787; }
    .status-partial { color: #f0883e; }
    .status-failure { color: #f85149; }
    .footer { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid var(--border); color: var(--muted); font-size: 0.85rem; text-align: center; }
  `;

  const stepHtml = (step: BuildlogStep, index: number): string => {
    const icon = STEP_TYPE_ICONS[step.type];
    const timestamp = formatDuration(step.timestamp);

    let contentHtml = '';
    switch (step.type) {
      case 'prompt':
        contentHtml = `<div class="content">${escapeHtml(step.content)}</div>`;
        if (step.response) {
          contentHtml += `<div class="meta">Response:</div><div class="content">${escapeHtml(step.response)}</div>`;
        }
        break;
      case 'action':
        contentHtml = `<div class="content"><strong>${escapeHtml(step.summary)}</strong></div>`;
        if (step.files?.length) {
          contentHtml += `<div class="meta">Files: ${step.files.map(f => `<code>${escapeHtml(f)}</code>`).join(', ')}</div>`;
        }
        if (step.diff) {
          contentHtml += `<pre><code>${escapeHtml(step.diff)}</code></pre>`;
        }
        break;
      case 'terminal':
        contentHtml = `<pre class="terminal"><code><span class="command">${escapeHtml(step.command)}</span>${step.output ? '\n' + escapeHtml(step.output) : ''}</code></pre>`;
        break;
      case 'note':
        contentHtml = `<div class="content">${escapeHtml(step.content)}</div>`;
        break;
      case 'checkpoint':
        contentHtml = `<div class="content"><strong>${escapeHtml(step.name)}</strong>${step.description ? `<br/>${escapeHtml(step.description)}` : ''}</div>`;
        break;
      case 'error':
        contentHtml = `<div class="content" style="color: var(--secondary);"><strong>${escapeHtml(step.message)}</strong></div>`;
        if (step.stack) {
          contentHtml += `<pre><code>${escapeHtml(step.stack)}</code></pre>`;
        }
        break;
    }

    return `
      <div class="step">
        <div class="step-header">
          <span class="step-icon">${icon}</span>
          <span class="step-type">${step.type}</span>
          <span class="meta">${timestamp}</span>
        </div>
        ${contentHtml}
      </div>
    `;
  };

  const stepsHtml = buildlog.steps.map((step, i) => stepHtml(step, i + 1)).join('');

  const statusClass = `status-${buildlog.outcome.status}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(buildlog.metadata.title)} - Buildlog</title>
  <style>${styles}</style>
</head>
<body>
  <h1>${escapeHtml(buildlog.metadata.title)}</h1>
  ${buildlog.metadata.description ? `<p class="description">${escapeHtml(buildlog.metadata.description)}</p>` : ''}

  <ul class="info-list">
    ${buildlog.metadata.author?.username ? `<li><strong>Author:</strong> @${escapeHtml(buildlog.metadata.author.username)}</li>` : ''}
    <li><strong>Format:</strong> ${buildlog.format} (v${buildlog.version})</li>
    <li><strong>Duration:</strong> ${formatDuration(buildlog.metadata.durationSeconds)}</li>
    <li><strong>Editor:</strong> ${escapeHtml(buildlog.metadata.editor)}</li>
    <li><strong>AI:</strong> ${escapeHtml(buildlog.metadata.aiProvider)}${buildlog.metadata.model ? ` (${escapeHtml(buildlog.metadata.model)})` : ''}</li>
    <li><strong>Replicable:</strong> ${buildlog.metadata.replicable ? 'Yes' : 'No'}</li>
  </ul>

  ${buildlog.metadata.tags?.length ? `<div class="tags">${buildlog.metadata.tags.map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('')}</div>` : ''}

  <h2>Workflow Steps</h2>
  ${stepsHtml}

  <div class="outcome">
    <h2>Outcome</h2>
    <p class="${statusClass}"><strong>${buildlog.outcome.status.charAt(0).toUpperCase() + buildlog.outcome.status.slice(1)}</strong></p>
    <p class="description">${escapeHtml(buildlog.outcome.summary)}</p>
    <ul class="info-list">
      <li><strong>Files Created:</strong> ${buildlog.outcome.filesCreated}</li>
      <li><strong>Files Modified:</strong> ${buildlog.outcome.filesModified}</li>
      <li><strong>Can Replicate:</strong> ${buildlog.outcome.canReplicate ? 'Yes' : 'No'}</li>
    </ul>
  </div>

  <div class="footer">
    Generated by <a href="https://buildlog.dev">buildlog</a> • ${new Date().toISOString().split('T')[0]}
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
