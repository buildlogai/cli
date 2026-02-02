import chalk from 'chalk';
import ora, { Ora } from 'ora';

// ============================================================================
// Color Themes
// ============================================================================

export const colors = {
  primary: chalk.hex('#00D9FF'),
  secondary: chalk.hex('#FF6B6B'),
  success: chalk.hex('#00E676'),
  warning: chalk.hex('#FFD600'),
  error: chalk.hex('#FF5252'),
  info: chalk.hex('#448AFF'),
  muted: chalk.gray,
  highlight: chalk.hex('#E040FB'),
};

// ============================================================================
// Branded Output
// ============================================================================

export function logo(): string {
  return colors.primary.bold(`
  ╔══════════════════════════════════════╗
  ║                                      ║
  ║   ██████╗ ██╗   ██╗██╗██╗     ██████╗    ║
  ║   ██╔══██╗██║   ██║██║██║     ██╔══██╗   ║
  ║   ██████╔╝██║   ██║██║██║     ██║  ██║   ║
  ║   ██╔══██╗██║   ██║██║██║     ██║  ██║   ║
  ║   ██████╔╝╚██████╔╝██║███████╗██████╔╝   ║
  ║   ╚═════╝  ╚═════╝ ╚═╝╚══════╝╚═════╝    ║
  ║                                      ║
  ║   ${chalk.white('L O G')}                             ║
  ╚══════════════════════════════════════╝
`);
}

export function banner(): string {
  return colors.primary.bold('buildlog') + colors.muted(' — Document your build journey');
}

// ============================================================================
// Status Messages
// ============================================================================

export function success(message: string): void {
  console.log(colors.success('✓') + ' ' + message);
}

export function error(message: string): void {
  console.log(colors.error('✗') + ' ' + message);
}

export function warning(message: string): void {
  console.log(colors.warning('⚠') + ' ' + message);
}

export function info(message: string): void {
  console.log(colors.info('ℹ') + ' ' + message);
}

export function dim(message: string): void {
  console.log(colors.muted(message));
}

// ============================================================================
// Spinners
// ============================================================================

export function spinner(text: string): Ora {
  return ora({
    text,
    color: 'cyan',
    spinner: 'dots',
  });
}

// ============================================================================
// Tables & Formatting
// ============================================================================

export function header(text: string): void {
  console.log();
  console.log(colors.primary.bold('━'.repeat(50)));
  console.log(colors.primary.bold(`  ${text}`));
  console.log(colors.primary.bold('━'.repeat(50)));
  console.log();
}

export function subheader(text: string): void {
  console.log();
  console.log(colors.secondary.bold(`▸ ${text}`));
  console.log();
}

export function keyValue(key: string, value: string | number): void {
  console.log(`  ${colors.muted(key + ':')} ${chalk.white(value)}`);
}

export function list(items: string[], bullet = '•'): void {
  items.forEach((item) => {
    console.log(`  ${colors.primary(bullet)} ${item}`);
  });
}

export function divider(): void {
  console.log(colors.muted('─'.repeat(50)));
}

export function box(content: string, title?: string): void {
  const lines = content.split('\n');
  const maxLength = Math.max(...lines.map((l) => l.length), title?.length || 0);
  const width = maxLength + 4;

  console.log(colors.primary('┌' + '─'.repeat(width) + '┐'));
  if (title) {
    console.log(colors.primary('│') + chalk.bold(` ${title.padEnd(width - 1)}`) + colors.primary('│'));
    console.log(colors.primary('├' + '─'.repeat(width) + '┤'));
  }
  lines.forEach((line) => {
    console.log(colors.primary('│') + `  ${line.padEnd(width - 2)}` + colors.primary('│'));
  });
  console.log(colors.primary('└' + '─'.repeat(width) + '┘'));
}

// ============================================================================
// Progress & Stats
// ============================================================================

export function progressBar(current: number, total: number, width = 30): string {
  const progress = Math.min(current / total, 1);
  const filled = Math.round(progress * width);
  const empty = width - filled;

  const filledBar = colors.success('█'.repeat(filled));
  const emptyBar = colors.muted('░'.repeat(empty));
  const percentage = colors.primary(`${Math.round(progress * 100)}%`);

  return `${filledBar}${emptyBar} ${percentage}`;
}

export function stat(label: string, value: string | number, icon?: string): void {
  const iconStr = icon ? `${icon} ` : '';
  console.log(`  ${iconStr}${colors.muted(label)}: ${colors.highlight(String(value))}`);
}

// ============================================================================
// Code Display
// ============================================================================

export function codeBlock(code: string, language?: string): void {
  console.log();
  if (language) {
    console.log(colors.muted(`  ┌─ ${language} ─`));
  } else {
    console.log(colors.muted('  ┌───'));
  }

  code.split('\n').forEach((line, i) => {
    const lineNum = colors.muted(String(i + 1).padStart(3) + ' │');
    console.log(`  ${lineNum} ${line}`);
  });

  console.log(colors.muted('  └───'));
  console.log();
}

export function terminalBlock(command: string, output?: string): void {
  console.log();
  console.log(colors.muted('  ┌─ terminal ─'));
  console.log(`  ${colors.success('$')} ${chalk.white(command)}`);
  if (output) {
    output.split('\n').forEach((line) => {
      console.log(`  ${colors.muted('│')} ${line}`);
    });
  }
  console.log(colors.muted('  └───'));
  console.log();
}

// ============================================================================
// Time Formatting
// ============================================================================

export function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  } else if (seconds < 3600) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  } else {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
}

export function formatDate(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function relativeTime(isoString: string): string {
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays > 0) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  if (diffHours > 0) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  if (diffMins > 0) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
  return 'just now';
}
