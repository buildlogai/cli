import { readBuildlog } from '../utils/files.js';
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
import { ENTRY_TYPE_ICONS, type EntryType } from '../types/index.js';

interface InfoOptions {
  json?: boolean;
  sessions?: boolean;
  entries?: boolean;
}

export async function infoCommand(filePath: string, options: InfoOptions): Promise<void> {
  const spin = spinner(`Reading ${filePath}...`);
  spin.start();

  try {
    const buildlog = await readBuildlog(filePath);
    spin.stop();

    if (options.json) {
      // Output as JSON for programmatic use
      const stats = computeStats(buildlog);
      console.log(JSON.stringify(stats, null, 2));
      return;
    }

    // Formatted output
    header(`📋 ${buildlog.project.name}`);

    // Project Info
    subheader('Project');
    keyValue('Name', buildlog.project.name);
    if (buildlog.project.description) {
      keyValue('Description', buildlog.project.description);
    }
    if (buildlog.project.version) {
      keyValue('Version', buildlog.project.version);
    }
    if (buildlog.project.techStack && buildlog.project.techStack.length > 0) {
      keyValue('Tech Stack', buildlog.project.techStack.join(', '));
    }
    if (buildlog.project.repository) {
      keyValue('Repository', buildlog.project.repository.url);
    }

    // Author Info
    subheader('Author');
    keyValue('Name', buildlog.author.name);
    if (buildlog.author.email) {
      keyValue('Email', buildlog.author.email);
    }
    if (buildlog.author.url) {
      keyValue('URL', buildlog.author.url);
    }

    // Meta Info
    subheader('Metadata');
    keyValue('Schema Version', buildlog.meta.version);
    keyValue('Created', `${formatDate(buildlog.meta.createdAt)} (${relativeTime(buildlog.meta.createdAt)})`);
    keyValue('Updated', `${formatDate(buildlog.meta.updatedAt)} (${relativeTime(buildlog.meta.updatedAt)})`);
    if (buildlog.meta.generator) {
      keyValue('Generator', buildlog.meta.generator);
    }

    // Statistics
    const stats = computeStats(buildlog);
    subheader('Statistics');
    stat('Sessions', stats.sessionCount, '📁');
    stat('Total Entries', stats.totalEntries, '📝');
    stat('Total Duration', formatDuration(stats.totalDuration), '⏱️');

    if (stats.totalCodeBlocks > 0) {
      stat('Code Blocks', stats.totalCodeBlocks, '💻');
    }
    if (stats.totalTerminalBlocks > 0) {
      stat('Terminal Commands', stats.totalTerminalBlocks, '⌨️');
    }
    if (stats.totalLinks > 0) {
      stat('Links', stats.totalLinks, '🔗');
    }

    // Entry Types Breakdown
    if (Object.keys(stats.entryTypeCounts).length > 0) {
      subheader('Entry Types');
      Object.entries(stats.entryTypeCounts)
        .sort(([, a], [, b]) => b - a)
        .forEach(([type, count]) => {
          const icon = ENTRY_TYPE_ICONS[type as EntryType] || '•';
          stat(type, count, icon);
        });
    }

    // Tags
    if (stats.allTags.length > 0) {
      subheader('Tags');
      console.log(`  ${stats.allTags.map((t) => colors.primary(`#${t}`)).join('  ')}`);
    }

    // Sessions Summary
    if (options.sessions || options.entries) {
      subheader('Sessions');
      buildlog.sessions.forEach((session, index) => {
        console.log();
        console.log(
          `  ${colors.highlight(`[${index + 1}]`)} ${colors.primary.bold(session.title || 'Untitled Session')}`
        );
        console.log(`      ${colors.muted('ID:')} ${session.id}`);
        console.log(`      ${colors.muted('Started:')} ${formatDate(session.startTime)}`);
        if (session.endTime) {
          console.log(`      ${colors.muted('Ended:')} ${formatDate(session.endTime)}`);
        }
        console.log(`      ${colors.muted('Entries:')} ${session.entries.length}`);

        if (options.entries && session.entries.length > 0) {
          console.log();
          session.entries.forEach((entry, entryIndex) => {
            const icon = ENTRY_TYPE_ICONS[entry.type] || '•';
            const title = entry.title || entry.content.slice(0, 50) + (entry.content.length > 50 ? '...' : '');
            console.log(`        ${colors.muted(`${entryIndex + 1}.`)} ${icon} ${title}`);
          });
        }

        if (index < buildlog.sessions.length - 1) {
          divider();
        }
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
  sessionCount: number;
  totalEntries: number;
  totalDuration: number;
  totalCodeBlocks: number;
  totalTerminalBlocks: number;
  totalLinks: number;
  entryTypeCounts: Record<string, number>;
  allTags: string[];
}

function computeStats(buildlog: import('../types/index.js').Buildlog): BuildlogStats {
  const entryTypeCounts: Record<string, number> = {};
  const tagsSet = new Set<string>();
  let totalEntries = 0;
  let totalDuration = 0;
  let totalCodeBlocks = 0;
  let totalTerminalBlocks = 0;
  let totalLinks = 0;

  buildlog.sessions.forEach((session) => {
    if (session.tags) {
      session.tags.forEach((tag) => tagsSet.add(tag));
    }

    session.entries.forEach((entry) => {
      totalEntries++;
      entryTypeCounts[entry.type] = (entryTypeCounts[entry.type] || 0) + 1;

      if (entry.duration) {
        totalDuration += entry.duration;
      }

      if (entry.code) {
        totalCodeBlocks += entry.code.length;
      }

      if (entry.terminal) {
        totalTerminalBlocks += entry.terminal.length;
      }

      if (entry.links) {
        totalLinks += entry.links.length;
      }

      if (entry.tags) {
        entry.tags.forEach((tag) => tagsSet.add(tag));
      }
    });
  });

  return {
    sessionCount: buildlog.sessions.length,
    totalEntries,
    totalDuration,
    totalCodeBlocks,
    totalTerminalBlocks,
    totalLinks,
    entryTypeCounts,
    allTags: Array.from(tagsSet).sort(),
  };
}
