import { readBuildlog, getFileSize } from '../utils/files.js';
import {
  colors,
  error,
  header,
  subheader,
  keyValue,
  stat,
  divider,
  formatDuration,
  formatDate,
  relativeTime,
  spinner,
} from '../utils/ui.js';
import { STEP_TYPE_ICONS, estimateSize, formatBytes, type StepType, type BuildlogFile } from '../types/index.js';

interface InfoOptions {
  json?: boolean;
  steps?: boolean;
}

export async function infoCommand(filePath: string, options: InfoOptions): Promise<void> {
  const spin = spinner(`Reading ${filePath}...`);
  spin.start();

  try {
    const buildlog = await readBuildlog(filePath);
    const fileSize = await getFileSize(filePath);
    spin.stop();

    if (options.json) {
      // Output as JSON for programmatic use
      const stats = computeStats(buildlog);
      console.log(JSON.stringify({ ...stats, fileSize }, null, 2));
      return;
    }

    // Formatted output
    header(`📋 ${buildlog.metadata.title}`);

    // Basic Info
    subheader('Overview');
    keyValue('Format', `${buildlog.format} (v${buildlog.version})`);
    keyValue('Size', `${formatBytes(fileSize)} (${estimateSize(buildlog)})`);
    keyValue('Replicable', buildlog.metadata.replicable ? '✓ yes' : '✗ no');

    // Author Info
    if (buildlog.metadata.author) {
      console.log();
      if (buildlog.metadata.author.username) {
        keyValue('Author', `@${buildlog.metadata.author.username}`);
      } else if (buildlog.metadata.author.name) {
        keyValue('Author', buildlog.metadata.author.name);
      }
    }

    // Session Info
    subheader('Session');
    keyValue('Duration', formatDuration(buildlog.metadata.durationSeconds));
    keyValue('Created', `${formatDate(buildlog.metadata.createdAt)} (${relativeTime(buildlog.metadata.createdAt)})`);
    keyValue('Editor', buildlog.metadata.editor);
    keyValue('AI', buildlog.metadata.aiProvider + (buildlog.metadata.model ? ` (${buildlog.metadata.model})` : ''));
    
    if (buildlog.metadata.framework) {
      keyValue('Framework', buildlog.metadata.framework);
    }
    if (buildlog.metadata.language) {
      keyValue('Language', buildlog.metadata.language);
    }

    // Statistics
    const stats = computeStats(buildlog);
    subheader('Steps');
    stat('Prompts', stats.promptCount, '💬');
    stat('Actions', stats.actionCount, '⚡');
    stat('Terminal', stats.terminalCount, '🖥️');
    stat('Notes', stats.noteCount, '📝');
    stat('Checkpoints', stats.checkpointCount, '🚩');
    if (stats.errorCount > 0) {
      stat('Errors', stats.errorCount, '❌');
    }

    // Outcome
    subheader('Outcome');
    const statusIcon = buildlog.outcome.status === 'success' ? '✓' : 
                       buildlog.outcome.status === 'partial' ? '~' : 
                       buildlog.outcome.status === 'failure' ? '✗' : '?';
    keyValue('Status', `${statusIcon} ${buildlog.outcome.status}`);
    keyValue('Summary', buildlog.outcome.summary);
    keyValue('Files', `+${buildlog.outcome.filesCreated} created, ~${buildlog.outcome.filesModified} modified`);
    keyValue('Can Replicate', buildlog.outcome.canReplicate ? '✓ yes' : '✗ no');

    // Tags
    if (buildlog.metadata.tags && buildlog.metadata.tags.length > 0) {
      subheader('Tags');
      console.log(`  ${buildlog.metadata.tags.map((t) => colors.primary(`#${t}`)).join('  ')}`);
    }

    // Steps detail
    if (options.steps && buildlog.steps.length > 0) {
      subheader('Step Timeline');
      buildlog.steps.forEach((step, index) => {
        const icon = STEP_TYPE_ICONS[step.type] || '•';
        const timestamp = formatDuration(step.timestamp);
        let summary = '';
        
        switch (step.type) {
          case 'prompt':
            summary = step.content.slice(0, 60) + (step.content.length > 60 ? '...' : '');
            break;
          case 'action':
            summary = step.summary;
            break;
          case 'terminal':
            summary = step.command.slice(0, 50) + (step.command.length > 50 ? '...' : '');
            break;
          case 'note':
            summary = step.content.slice(0, 60) + (step.content.length > 60 ? '...' : '');
            break;
          case 'checkpoint':
            summary = step.name;
            break;
          case 'error':
            summary = step.message.slice(0, 50) + (step.message.length > 50 ? '...' : '');
            break;
        }
        
        console.log(`  ${colors.muted(timestamp.padStart(6))} ${icon} ${summary}`);
      });
    }

    console.log();
  } catch (err) {
    spin.fail('Failed to read buildlog');
    error((err as Error).message);
    process.exit(1);
  }
}

interface BuildlogStats {
  stepCount: number;
  promptCount: number;
  actionCount: number;
  terminalCount: number;
  noteCount: number;
  checkpointCount: number;
  errorCount: number;
}

function computeStats(buildlog: BuildlogFile): BuildlogStats {
  const stats: BuildlogStats = {
    stepCount: buildlog.steps.length,
    promptCount: 0,
    actionCount: 0,
    terminalCount: 0,
    noteCount: 0,
    checkpointCount: 0,
    errorCount: 0,
  };

  for (const step of buildlog.steps) {
    switch (step.type) {
      case 'prompt':
        stats.promptCount++;
        break;
      case 'action':
        stats.actionCount++;
        break;
      case 'terminal':
        stats.terminalCount++;
        break;
      case 'note':
        stats.noteCount++;
        break;
      case 'checkpoint':
        stats.checkpointCount++;
        break;
      case 'error':
        stats.errorCount++;
        break;
    }
  }

  return stats;
}
