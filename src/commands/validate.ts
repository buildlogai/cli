import { readBuildlog } from '../utils/files.js';
import {
  colors,
  success,
  error,
  warning,
  header,
  keyValue,
  list,
  spinner,
} from '../utils/ui.js';
import { validateBuildlog } from '../types/index.js';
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

    const result = validateBuildlog(data);

    if (result.valid) {
      spin.succeed('Validation passed');

      if (!options.quiet) {
        const buildlog = await readBuildlog(filePath);

        console.log();
        header('Validation Summary');

        keyValue('Schema Version', buildlog.meta.version);
        keyValue('Project', buildlog.project.name);
        keyValue('Sessions', buildlog.sessions.length.toString());

        const totalEntries = buildlog.sessions.reduce(
          (sum, session) => sum + session.entries.length,
          0
        );
        keyValue('Total Entries', totalEntries.toString());

        if (result.warnings.length > 0) {
          console.log();
          console.log(colors.warning(`⚠ ${result.warnings.length} warning(s):`));
          console.log();
          result.warnings.forEach((w) => {
            warning(`${w.path}: ${w.message}`);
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
