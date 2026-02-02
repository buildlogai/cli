import inquirer from 'inquirer';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import {
  colors,
  success,
  error,
  header,
  keyValue,
  logo,
} from '../utils/ui.js';
import {
  writeBuildlog,
  fileExists,
  readConfig,
  ensureExtension,
} from '../utils/files.js';
import type { BuildlogFile, BuildlogAuthor } from '../types/index.js';

interface InitOptions {
  yes?: boolean;
  output?: string;
}

export async function initCommand(options: InitOptions): Promise<void> {
  console.log(logo());
  header('Create New Buildlog');

  const config = await readConfig();

  let answers: {
    title: string;
    description: string;
    authorName: string;
    framework: string;
    tags: string;
    aiProvider: string;
    editor: string;
    outputPath: string;
  };

  if (options.yes) {
    // Use defaults for non-interactive mode
    const cwd = process.cwd();
    const defaultName = path.basename(cwd);

    answers = {
      title: defaultName,
      description: '',
      authorName: config.defaultAuthor?.name || 'Developer',
      framework: '',
      tags: '',
      aiProvider: 'claude',
      editor: 'cursor',
      outputPath: options.output || `${defaultName}.buildlog`,
    };
  } else {
    const cwd = process.cwd();
    const defaultName = path.basename(cwd);

    answers = await inquirer.prompt<typeof answers>([
      {
        type: 'input',
        name: 'title',
        message: 'Title:',
        default: defaultName,
        validate: (input: string) => input.length > 0 || 'Title is required',
      },
      {
        type: 'input',
        name: 'description',
        message: 'Description:',
        default: '',
      },
      {
        type: 'input',
        name: 'authorName',
        message: 'Author name:',
        default: config.defaultAuthor?.name || '',
      },
      {
        type: 'list',
        name: 'editor',
        message: 'Editor:',
        choices: ['cursor', 'vscode', 'windsurf', 'zed', 'neovim', 'jetbrains', 'openclaw', 'other'],
        default: 'cursor',
      },
      {
        type: 'list',
        name: 'aiProvider',
        message: 'AI Provider:',
        choices: ['claude', 'gpt', 'copilot', 'gemini', 'other'],
        default: 'claude',
      },
      {
        type: 'input',
        name: 'framework',
        message: 'Framework (e.g., nextjs, react, express):',
        default: '',
      },
      {
        type: 'input',
        name: 'tags',
        message: 'Tags (comma-separated):',
        default: '',
      },
      {
        type: 'input',
        name: 'outputPath',
        message: 'Output file path:',
        default: options.output || `${defaultName}.buildlog`,
      },
    ]);
  }

  const outputPath = ensureExtension(answers.outputPath, 'buildlog');

  // Check if file already exists
  if (await fileExists(outputPath)) {
    const { overwrite } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'overwrite',
        message: `File ${outputPath} already exists. Overwrite?`,
        default: false,
      },
    ]);

    if (!overwrite) {
      error('Aborted.');
      return;
    }
  }

  const now = new Date().toISOString();

  const author: BuildlogAuthor | undefined = answers.authorName 
    ? { name: answers.authorName }
    : undefined;

  const tags = answers.tags
    ? answers.tags.split(',').map((s: string) => s.trim()).filter(Boolean)
    : undefined;

  const buildlog: BuildlogFile = {
    version: '2.0.0',
    format: 'slim',
    metadata: {
      id: uuidv4(),
      title: answers.title,
      ...(answers.description && { description: answers.description }),
      ...(author && { author }),
      createdAt: now,
      durationSeconds: 0,
      editor: answers.editor as any,
      aiProvider: answers.aiProvider as any,
      ...(answers.framework && { framework: answers.framework }),
      ...(tags && tags.length > 0 && { tags }),
      replicable: true,
    },
    steps: [],
    outcome: {
      status: 'abandoned',
      summary: 'Recording not yet complete',
      filesCreated: 0,
      filesModified: 0,
      canReplicate: false,
    },
  };

  try {
    await writeBuildlog(outputPath, buildlog);

    console.log();
    success(`Created ${colors.highlight(outputPath)} (slim format, ${JSON.stringify(buildlog).length} bytes)`);
    console.log();

    keyValue('Title', buildlog.metadata.title);
    keyValue('Format', buildlog.format);
    keyValue('Editor', buildlog.metadata.editor);
    keyValue('AI', buildlog.metadata.aiProvider);

    console.log();
    console.log(colors.muted('Next steps:'));
    console.log(colors.muted(`  • Add prompt steps to capture your workflow`));
    console.log(colors.muted('  • Run `buildlog validate` to check your file'));
    console.log(colors.muted('  • Run `buildlog info` to see statistics'));
    console.log();
  } catch (err) {
    error(`Failed to create buildlog: ${(err as Error).message}`);
    process.exit(1);
  }
}
