import { readBuildlog, getFileSize } from '../utils/files.js';
import {
  colors,
  success,
  error,
  warning,
  header,
  keyValue,
  spinner,
} from '../utils/ui.js';
import { validateBuildlog, formatBytes, MAX_SLIM_SIZE_BYTES, type BuildlogFile } from '../types/index.js';
import fs from 'fs/promises';

interface ValidateOptions {
  quiet?: boolean;
  strict?: boolean;
}

export async function validateCommand(
  filePath: string,
  options: ValidateOptions
): Promise<void> {
  const spin = spinner(`Validating ${filePath}...`);
  spin.start();

  try {
    // Check if file exists
    const content = await fs.readFile(filePath, 'utf-8');
    let data: unknown;

    try {
      data = JSON.parse(content);
    } catch {
      spin.fail('Invalid JSON');
      error('The file is not valid JSON');
      process.exit(1);
    }

    // Check for v1 format
    if (isV1Format(data)) {
      spin.fail('Legacy format detected');
      console.log();
      warning('This buildlog uses the v1.x format which is no longer supported.');
      console.log(colors.muted('   Run `buildlog convert <file>` to upgrade to v2.0 format.'));
      process.exit(1);
    }

    const result = validateBuildlog(data);

    if (result.valid) {
      spin.succeed('Validation passed');

      if (!options.quiet) {
        const buildlog = await readBuildlog(filePath);
        const fileSize = await getFileSize(filePath);

        console.log();
        header('Validation Summary');

        keyValue('Format', `${buildlog.format} (v${buildlog.version})`);
        keyValue('Title', buildlog.metadata.title);
        keyValue('Steps', buildlog.steps.length.toString());
        keyValue('Size', formatBytes(fileSize));
        keyValue('Replicable', buildlog.metadata.replicable ? 'yes' : 'no');

        const warnings = collectWarnings(buildlog, fileSize);

        if (warnings.length > 0) {
          console.log();
          console.log(colors.warning(`⚠ ${warnings.length} warning(s):`));
          console.log();
          warnings.forEach((w) => {
            warning(w.message);
            if (w.suggestion) {
              console.log(colors.muted(`   └─ ${w.suggestion}`));
            }
          });

          if (options.strict) {
            console.log();
            error('Strict mode: Warnings treated as errors');
            process.exit(1);
          }
        } else {
          console.log();
          success('No warnings');
        }
      }
    } else {
      spin.fail('Validation failed');

      if (!options.quiet) {
        console.log();
        header('Validation Errors');

        result.errors.forEach((e) => {
          error(`${e.path}: ${e.message}`);
          console.log(colors.muted(`   └─ Code: ${e.code}`));
        });

        console.log();
        console.log(
          colors.muted(
            `Found ${result.errors.length} error(s). Fix these issues and try again.`
          )
        );
      }

      process.exit(1);
    }
  } catch (err) {
    spin.fail('Validation failed');
    error((err as Error).message);
    process.exit(1);
  }
}

interface ValidationWarning {
  message: string;
  suggestion?: string;
}

function isV1Format(data: unknown): boolean {
  if (typeof data !== 'object' || data === null) return false;
  const obj = data as Record<string, unknown>;
  // v1 format has sessions array with entries
  return 'sessions' in obj || 'meta' in obj || 'project' in obj;
}

function collectWarnings(buildlog: BuildlogFile, fileSize: number): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];

  // Check slim format size
  if (buildlog.format === 'slim' && fileSize > MAX_SLIM_SIZE_BYTES) {
    warnings.push({
      message: `File size (${formatBytes(fileSize)}) exceeds recommended slim format limit (${formatBytes(MAX_SLIM_SIZE_BYTES)})`,
      suggestion: 'Consider splitting into smaller buildlogs or removing verbose content',
    });
  }

  // Check for missing prompts (not replicable)
  const hasPrompts = buildlog.steps.some((s) => s.type === 'prompt');
  if (!hasPrompts) {
    warnings.push({
      message: 'No prompts found - buildlog is not replicable',
      suggestion: 'Add prompt steps to make this workflow reproducible',
    });
  }

  // Check replicable flag matches content
  if (buildlog.metadata.replicable && !hasPrompts) {
    warnings.push({
      message: 'Marked as replicable but contains no prompts',
      suggestion: 'Set metadata.replicable to false or add prompt steps',
    });
  }

  // Check for empty steps
  if (buildlog.steps.length === 0) {
    warnings.push({
      message: 'Buildlog contains no steps',
      suggestion: 'Add at least one step to document the workflow',
    });
  }

  // Check outcome consistency
  if (buildlog.outcome.canReplicate && !buildlog.metadata.replicable) {
    warnings.push({
      message: 'Outcome claims replicability but metadata.replicable is false',
      suggestion: 'Ensure outcome.canReplicate and metadata.replicable are consistent',
    });
  }

  // Check for missing required metadata
  if (!buildlog.metadata.title || buildlog.metadata.title.trim() === '') {
    warnings.push({
      message: 'Missing or empty title',
      suggestion: 'Add a descriptive title to help others find this buildlog',
    });
  }

  return warnings;
}
