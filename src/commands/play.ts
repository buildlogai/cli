import { readBuildlog } from '../utils/files.js';
import {
  colors,
  error,
  formatDuration,
  formatDate,
} from '../utils/ui.js';
import { ENTRY_TYPE_ICONS, type Entry, type EntryType } from '../types/index.js';

interface PlayOptions {
  speed?: number;
  session?: number;
  noColor?: boolean;
}

export async function playCommand(filePath: string, options: PlayOptions): Promise<void> {
  try {
    const buildlog = await readBuildlog(filePath);
    const speed = options.speed || 1;
    const sessionIndex = (options.session || 1) - 1;

    if (sessionIndex < 0 || sessionIndex >= buildlog.sessions.length) {
      error(`Session ${sessionIndex + 1} not found. File has ${buildlog.sessions.length} session(s).`);
      process.exit(1);
    }

    const session = buildlog.sessions[sessionIndex];
    const entries = session.entries;

    if (entries.length === 0) {
      error('Session has no entries to play.');
      process.exit(1);
    }

    // Clear screen
    console.clear();

    // Show header
    printHeader(buildlog.project.name, session.title || 'Untitled Session', options.noColor);

    console.log();
    console.log(colors.muted('Press Ctrl+C to exit'));
    console.log();

    // Play entries
    for (let i = 0; i < entries.length; i++) {
      await playEntry(entries[i], i + 1, entries.length, speed, options.noColor);
    }

    // Show completion
    console.log();
    printBox('Session Complete', `Played ${entries.length} entries`, options.noColor);
    console.log();
  } catch (err) {
    error((err as Error).message);
    process.exit(1);
  }
}

function printHeader(projectName: string, sessionTitle: string, noColor?: boolean): void {
  const c = noColor ? (s: string) => s : colors.primary;
  const h = noColor ? (s: string) => s : colors.highlight;

  console.log(c('╔══════════════════════════════════════════════════════════════╗'));
  console.log(c('║') + h(` ▶ BUILDLOG PLAYBACK`.padEnd(64)) + c('║'));
  console.log(c('║') + `   ${projectName}`.padEnd(64) + c('║'));
  console.log(c('║') + `   Session: ${sessionTitle}`.padEnd(64) + c('║'));
  console.log(c('╚══════════════════════════════════════════════════════════════╝'));
}

function printBox(title: string, content: string, noColor?: boolean): void {
  const c = noColor ? (s: string) => s : colors.success;

  console.log(c('┌─────────────────────────────────────────┐'));
  console.log(c('│') + ` ${title}`.padEnd(41) + c('│'));
  console.log(c('│') + ` ${content}`.padEnd(41) + c('│'));
  console.log(c('└─────────────────────────────────────────┘'));
}

async function playEntry(
  entry: Entry,
  index: number,
  total: number,
  speed: number,
  noColor?: boolean
): Promise<void> {
  const icon = ENTRY_TYPE_ICONS[entry.type] || '•';
  const c = noColor
    ? {
        primary: (s: string) => s,
        secondary: (s: string) => s,
        muted: (s: string) => s,
        success: (s: string) => s,
        highlight: (s: string) => s,
      }
    : colors;

  // Progress bar
  const progress = Math.round((index / total) * 20);
  const progressBar = '█'.repeat(progress) + '░'.repeat(20 - progress);

  console.log(c.muted(`[${progressBar}] ${index}/${total}`));
  console.log();

  // Entry header
  const title = entry.title || entry.type.charAt(0).toUpperCase() + entry.type.slice(1);
  console.log(`${icon}  ${c.primary(title)}`);
  console.log(c.muted(`   ${formatDate(entry.timestamp)}${entry.duration ? ` • ${formatDuration(entry.duration)}` : ''}`));
  console.log();

  // Type out content with typewriter effect
  await typewrite(entry.content, speed, noColor);
  console.log();

  // Show code blocks
  if (entry.code && entry.code.length > 0) {
    for (const block of entry.code) {
      console.log();
      if (block.filename) {
        console.log(c.muted(`   ┌─ ${block.filename} (${block.language})`));
      } else {
        console.log(c.muted(`   ┌─ ${block.language}`));
      }

      const lines = block.code.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const lineNum = String(i + 1).padStart(3);
        console.log(c.muted(`   │${lineNum}│ `) + lines[i]);
        await sleep(50 / speed);
      }

      console.log(c.muted('   └───'));
    }
  }

  // Show terminal blocks
  if (entry.terminal && entry.terminal.length > 0) {
    for (const block of entry.terminal) {
      console.log();
      console.log(c.muted('   ┌─ terminal'));
      console.log(`   │ ${c.success('$')} ${block.command}`);

      if (block.output) {
        const lines = block.output.split('\n');
        for (const line of lines) {
          console.log(c.muted('   │ ') + line);
          await sleep(30 / speed);
        }
      }

      console.log(c.muted('   └───'));
    }
  }

  // Tags
  if (entry.tags && entry.tags.length > 0) {
    console.log();
    console.log('   ' + entry.tags.map((t) => c.highlight(`#${t}`)).join(' '));
  }

  console.log();
  console.log(c.muted('─'.repeat(60)));
  console.log();

  // Pause between entries
  await sleep(1500 / speed);
}

async function typewrite(text: string, speed: number, noColor?: boolean): Promise<void> {
  const words = text.split(' ');
  let line = '   ';

  for (const word of words) {
    if (line.length + word.length > 70) {
      console.log(line);
      line = '   ';
    }

    line += word + ' ';
    await sleep(80 / speed);

    // Overwrite current line (simulate typing)
    process.stdout.write(`\r${line}`);
  }

  console.log(); // Final newline
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
