import { readBuildlog } from '../utils/files.js';
import {
  colors,
  error,
  formatDuration,
} from '../utils/ui.js';
import { STEP_TYPE_ICONS, type BuildlogStep, type StepType } from '../types/index.js';

interface PlayOptions {
  speed?: number;
  noColor?: boolean;
  step?: number;
}

export async function playCommand(filePath: string, options: PlayOptions): Promise<void> {
  try {
    const buildlog = await readBuildlog(filePath);
    const speed = options.speed || 1;

    if (buildlog.steps.length === 0) {
      error('Buildlog has no steps to play.');
      process.exit(1);
    }

    // Start from specific step if specified
    const startIndex = options.step ? Math.max(0, options.step - 1) : 0;
    if (startIndex >= buildlog.steps.length) {
      error(`Step ${options.step} not found. Buildlog has ${buildlog.steps.length} step(s).`);
      process.exit(1);
    }

    // Clear screen
    console.clear();

    // Show header
    printHeader(buildlog.metadata.title, buildlog, options.noColor);

    console.log();
    console.log(colors.muted('Press Ctrl+C to exit'));
    console.log();

    // Play steps
    for (let i = startIndex; i < buildlog.steps.length; i++) {
      await playStep(buildlog.steps[i], i + 1, buildlog.steps.length, speed, options.noColor);
    }

    // Show outcome
    console.log();
    const statusIcon = buildlog.outcome.status === 'success' ? '✅' : 
                       buildlog.outcome.status === 'partial' ? '⚠️' : 
                       buildlog.outcome.status === 'failure' ? '❌' : '❓';
    printBox(
      `${statusIcon} ${buildlog.outcome.status.charAt(0).toUpperCase() + buildlog.outcome.status.slice(1)}`,
      buildlog.outcome.summary,
      options.noColor
    );
    console.log();
  } catch (err) {
    error((err as Error).message);
    process.exit(1);
  }
}

function printHeader(
  title: string,
  buildlog: import('../types/index.js').BuildlogFile,
  noColor?: boolean
): void {
  const c = noColor ? (s: string) => s : colors.primary;
  const h = noColor ? (s: string) => s : colors.highlight;

  console.log(c('╔══════════════════════════════════════════════════════════════╗'));
  console.log(c('║') + h(` ▶ BUILDLOG WORKFLOW`.padEnd(64)) + c('║'));
  console.log(c('║') + `   ${title}`.padEnd(64) + c('║'));
  console.log(c('║') + `   ${buildlog.steps.length} steps • ${formatDuration(buildlog.metadata.durationSeconds)} • ${buildlog.metadata.editor}`.padEnd(64) + c('║'));
  console.log(c('╚══════════════════════════════════════════════════════════════╝'));
}

function printBox(title: string, content: string, noColor?: boolean): void {
  const c = noColor ? (s: string) => s : colors.success;
  const maxLen = Math.max(title.length, content.length, 40);
  const width = maxLen + 4;

  console.log(c('┌' + '─'.repeat(width) + '┐'));
  console.log(c('│') + ` ${title}`.padEnd(width) + c('│'));
  console.log(c('│') + ` ${content.slice(0, width - 2)}`.padEnd(width) + c('│'));
  console.log(c('└' + '─'.repeat(width) + '┘'));
}

async function playStep(
  step: BuildlogStep,
  index: number,
  total: number,
  speed: number,
  noColor?: boolean
): Promise<void> {
  const icon = STEP_TYPE_ICONS[step.type] || '•';
  const c = noColor
    ? {
        primary: (s: string) => s,
        secondary: (s: string) => s,
        muted: (s: string) => s,
        success: (s: string) => s,
        highlight: (s: string) => s,
        warning: (s: string) => s,
        error: (s: string) => s,
      }
    : colors;

  // Progress bar
  const progress = Math.round((index / total) * 20);
  const progressBar = '█'.repeat(progress) + '░'.repeat(20 - progress);

  console.log(c.muted(`[${progressBar}] ${index}/${total} • ${formatDuration(step.timestamp)}`));
  console.log();

  // Step header based on type
  switch (step.type) {
    case 'prompt':
      console.log(`${icon}  ${c.primary('Prompt')}`);
      console.log();
      await typewrite(step.content, speed, noColor);
      
      if (step.response) {
        console.log();
        console.log(c.muted('   ┌─ AI Response'));
        const lines = step.response.split('\n');
        for (const line of lines.slice(0, 10)) {
          console.log(c.muted('   │ ') + line);
          await sleep(30 / speed);
        }
        if (lines.length > 10) {
          console.log(c.muted(`   │ ... (${lines.length - 10} more lines)`));
        }
        console.log(c.muted('   └───'));
      }
      break;

    case 'action':
      console.log(`${icon}  ${c.primary(step.summary)}`);
      
      if (step.files && step.files.length > 0) {
        console.log();
        console.log(c.muted('   Files:'));
        for (const file of step.files) {
          console.log(c.highlight(`   • ${file}`));
          await sleep(100 / speed);
        }
      }
      
      if (step.diff) {
        console.log();
        console.log(c.muted('   ┌─ Changes'));
        const lines = step.diff.split('\n').slice(0, 15);
        for (const line of lines) {
          const coloredLine = line.startsWith('+') ? c.success(line) :
                              line.startsWith('-') ? c.error(line) :
                              line.startsWith('@') ? c.highlight(line) : line;
          console.log(c.muted('   │ ') + coloredLine);
          await sleep(50 / speed);
        }
        console.log(c.muted('   └───'));
      }
      break;

    case 'terminal':
      console.log(`${icon}  ${c.primary('Terminal')}`);
      console.log();
      console.log(c.muted('   ┌─ shell'));
      console.log(`   │ ${c.success('$')} ${step.command}`);
      
      if (step.output) {
        const lines = step.output.split('\n');
        for (const line of lines.slice(0, 20)) {
          console.log(c.muted('   │ ') + line);
          await sleep(30 / speed);
        }
        if (lines.length > 20) {
          console.log(c.muted(`   │ ... (${lines.length - 20} more lines)`));
        }
      }
      
      if (step.exitCode !== undefined && step.exitCode !== 0) {
        console.log(c.error(`   │ exit: ${step.exitCode}`));
      }
      console.log(c.muted('   └───'));
      break;

    case 'note':
      console.log(`${icon}  ${c.primary('Note')}`);
      console.log();
      await typewrite(step.content, speed, noColor);
      break;

    case 'checkpoint':
      console.log(`${icon}  ${c.primary(`Checkpoint: ${step.name}`)}`);
      if (step.description) {
        console.log();
        console.log(c.muted(`   ${step.description}`));
      }
      break;

    case 'error':
      console.log(`${icon}  ${c.error('Error')}`);
      console.log();
      console.log(c.error(`   ${step.message}`));
      if (step.stack) {
        console.log();
        console.log(c.muted('   ┌─ Stack Trace'));
        const lines = step.stack.split('\n').slice(0, 5);
        for (const line of lines) {
          console.log(c.muted('   │ ') + line);
        }
        console.log(c.muted('   └───'));
      }
      break;
  }

  console.log();
  console.log(c.muted('─'.repeat(60)));
  console.log();

  // Pause between steps (longer for prompts)
  const pauseTime = step.type === 'prompt' ? 2000 : 1500;
  await sleep(pauseTime / speed);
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
