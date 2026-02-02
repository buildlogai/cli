import fs from 'fs/promises';
import path from 'path';
import { readBuildlog, getDefaultOutputPath, getFileSize } from '../utils/files.js';
import {
  colors,
  success,
  error,
  warning,
  header,
  keyValue,
  spinner,
} from '../utils/ui.js';
import {
  toSlim,
  formatBytes,
  DEFAULT_FORMAT,
  BUILDLOG_VERSION,
  type BuildlogFile,
  type BuildlogStep,
  type BuildlogFormat,
} from '../types/index.js';

interface ConvertOptions {
  output?: string;
  format?: 'slim' | 'full';
  force?: boolean;
}

export async function convertCommand(
  filePath: string,
  options: ConvertOptions
): Promise<void> {
  const spin = spinner(`Reading ${filePath}...`);
  spin.start();

  try {
    const content = await fs.readFile(filePath, 'utf-8');
    let data: unknown;

    try {
      data = JSON.parse(content);
    } catch {
      spin.fail('Invalid JSON');
      error('The file is not valid JSON');
      process.exit(1);
    }

    // Detect format
    if (isV1Format(data)) {
      spin.text = 'Converting from v1 format...';
      const converted = convertV1ToV2(data as V1Buildlog, options.format || 'slim');
      await writeOutput(converted, filePath, options);
      spin.succeed('Converted from v1 to v2 format');
    } else if (isV2Format(data)) {
      const buildlog = data as BuildlogFile;
      const targetFormat = options.format || 'slim';

      if (buildlog.format === targetFormat && !options.force) {
        spin.info(`Already in ${targetFormat} format`);
        return;
      }

      spin.text = `Converting to ${targetFormat} format...`;

      let converted: BuildlogFile;
      if (targetFormat === 'slim') {
        converted = toSlim(buildlog);
      } else {
        // Can't convert slim to full (data is lost)
        if (buildlog.format === 'slim') {
          spin.fail('Cannot convert slim to full');
          error('Slim format removes data that cannot be recovered.');
          console.log(colors.muted('   The original full recording is required.'));
          process.exit(1);
        }
        converted = buildlog;
      }

      await writeOutput(converted, filePath, options);
      spin.succeed(`Converted to ${targetFormat} format`);
    } else {
      spin.fail('Unknown format');
      error('File is not a recognized buildlog format');
      process.exit(1);
    }
  } catch (err) {
    spin.fail('Conversion failed');
    error((err as Error).message);
    process.exit(1);
  }
}

async function writeOutput(
  buildlog: BuildlogFile,
  inputPath: string,
  options: ConvertOptions
): Promise<void> {
  const outputPath = options.output || getDefaultOutputPath(inputPath, 'buildlog', '.v2');
  const content = JSON.stringify(buildlog, null, 2);

  await fs.writeFile(outputPath, content, 'utf-8');

  console.log();
  header('Conversion Summary');
  keyValue('Output', outputPath);
  keyValue('Format', `${buildlog.format} (v${buildlog.version})`);
  keyValue('Size', formatBytes(Buffer.byteLength(content, 'utf-8')));
  keyValue('Steps', buildlog.steps.length.toString());
  keyValue('Replicable', buildlog.metadata.replicable ? 'yes' : 'no');
}

// ============================================================================
// V1 Format Detection and Conversion
// ============================================================================

interface V1Buildlog {
  meta: {
    version: string;
    createdAt: string;
    updatedAt: string;
    generator?: string;
  };
  project: {
    name: string;
    description?: string;
    version?: string;
    techStack?: string[];
    repository?: {
      url: string;
      type?: string;
    };
  };
  author: {
    name: string;
    email?: string;
    url?: string;
  };
  sessions: V1Session[];
}

interface V1Session {
  id: string;
  title?: string;
  description?: string;
  startTime: string;
  endTime?: string;
  tags?: string[];
  entries: V1Entry[];
}

interface V1Entry {
  id: string;
  type: string;
  timestamp: string;
  title?: string;
  content: string;
  duration?: number;
  code?: Array<{
    language: string;
    code: string;
    filename?: string;
  }>;
  terminal?: Array<{
    command: string;
    output?: string;
    exitCode?: number;
  }>;
  links?: Array<{
    url: string;
    title?: string;
    description?: string;
  }>;
  tags?: string[];
  metadata?: Record<string, unknown>;
}

function isV1Format(data: unknown): boolean {
  if (typeof data !== 'object' || data === null) return false;
  const obj = data as Record<string, unknown>;
  return 'sessions' in obj && 'meta' in obj && 'project' in obj;
}

function isV2Format(data: unknown): boolean {
  if (typeof data !== 'object' || data === null) return false;
  const obj = data as Record<string, unknown>;
  return 'version' in obj && 'format' in obj && 'steps' in obj && 'metadata' in obj;
}

function convertV1ToV2(v1: V1Buildlog, format: BuildlogFormat): BuildlogFile {
  // Calculate total duration from sessions
  let totalDuration = 0;
  let createdAt = v1.meta.createdAt;

  v1.sessions.forEach((session) => {
    if (session.startTime && session.endTime) {
      const start = new Date(session.startTime).getTime();
      const end = new Date(session.endTime).getTime();
      totalDuration += Math.round((end - start) / 1000);
    }
    if (session.startTime && session.startTime < createdAt) {
      createdAt = session.startTime;
    }
  });

  // Collect all tags
  const tagsSet = new Set<string>();
  v1.sessions.forEach((session) => {
    session.tags?.forEach((t) => tagsSet.add(t));
    session.entries.forEach((entry) => {
      entry.tags?.forEach((t) => tagsSet.add(t));
    });
  });

  // Convert entries to steps
  const steps: BuildlogStep[] = [];
  let hasPrompts = false;
  let filesCreated = 0;
  let filesModified = 0;

  v1.sessions.forEach((session) => {
    // Add checkpoint for each session
    if (session.title) {
      steps.push({
        type: 'checkpoint',
        timestamp: getTimestampInSeconds(session.startTime, createdAt),
        name: session.title,
        description: session.description,
      });
    }

    session.entries.forEach((entry) => {
      const timestamp = getTimestampInSeconds(entry.timestamp, createdAt);

      switch (entry.type) {
        case 'prompt':
        case 'question':
        case 'idea':
          hasPrompts = true;
          steps.push({
            type: 'prompt',
            timestamp,
            content: entry.content,
            // Response not available in v1 format
          });
          break;

        case 'solution':
        case 'implementation':
        case 'code':
          if (entry.code && entry.code.length > 0) {
            const files = entry.code.map((c) => c.filename).filter(Boolean) as string[];
            filesModified += files.length || 1;

            steps.push({
              type: 'action',
              timestamp,
              summary: entry.title || entry.content.slice(0, 100),
              files: files.length > 0 ? files : undefined,
              // Diff not available in v1 format
            });
          } else {
            steps.push({
              type: 'note',
              timestamp,
              content: entry.content,
            });
          }
          break;

        case 'terminal':
        case 'command':
          if (entry.terminal && entry.terminal.length > 0) {
            entry.terminal.forEach((term) => {
              steps.push({
                type: 'terminal',
                timestamp,
                command: term.command,
                outcome: term.exitCode === 0 ? 'success' : 'failure',
                output: format === 'full' ? term.output : undefined,
                exitCode: term.exitCode,
              });
            });
          }
          break;

        case 'error':
        case 'bug':
        case 'issue':
          steps.push({
            type: 'error',
            timestamp,
            message: entry.title || entry.content.slice(0, 200),
            stack: entry.content.length > 200 ? entry.content : undefined,
            resolved: false,
          });
          break;

        case 'note':
        case 'observation':
        case 'research':
        case 'reference':
        default:
          steps.push({
            type: 'note',
            timestamp,
            content: entry.content,
          });
          break;
      }
    });
  });

  // Determine tech stack info
  const framework = v1.project.techStack?.find((t) =>
    ['react', 'vue', 'angular', 'next', 'nuxt', 'svelte', 'express', 'fastify'].some((f) =>
      t.toLowerCase().includes(f)
    )
  );

  const language = v1.project.techStack?.find((t) =>
    ['typescript', 'javascript', 'python', 'go', 'rust', 'java'].some((l) =>
      t.toLowerCase().includes(l)
    )
  );

  const buildlog: BuildlogFile = {
    version: BUILDLOG_VERSION,
    format: format,
    metadata: {
      title: v1.project.name,
      description: v1.project.description,
      createdAt: createdAt,
      durationSeconds: totalDuration || 0,
      editor: (v1.meta.generator as any) || 'other',
      aiProvider: 'other',
      replicable: hasPrompts,
      author: {
        name: v1.author.name,
      },
      tags: Array.from(tagsSet),
      framework,
      language,
    },
    steps: format === 'slim' ? steps.map(stripFullData) : steps,
    outcome: {
      status: hasPrompts ? 'success' : 'partial',
      summary: `Converted from v1 format (${v1.sessions.length} session(s), ${steps.length} steps)`,
      filesCreated,
      filesModified,
      canReplicate: hasPrompts,
    },
  };

  return buildlog;
}

function getTimestampInSeconds(timestamp: string, baseTime: string): number {
  const base = new Date(baseTime).getTime();
  const current = new Date(timestamp).getTime();
  return Math.max(0, Math.round((current - base) / 1000));
}

function stripFullData(step: BuildlogStep): BuildlogStep {
  switch (step.type) {
    case 'prompt':
      return { ...step, response: undefined };
    case 'action':
      return { ...step, diff: undefined };
    case 'terminal':
      return { ...step, output: undefined };
    default:
      return step;
  }
}
