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
import type { Buildlog, Author, Project, Session } from '../types/index.js';

interface InitOptions {
  yes?: boolean;
  output?: string;
}

export async function initCommand(options: InitOptions): Promise<void> {
  console.log(logo());
  header('Create New Buildlog');

  const config = await readConfig();

  let answers: {
    projectName: string;
    projectDescription: string;
    authorName: string;
    authorEmail: string;
    techStack: string;
    outputPath: string;
    createSession: boolean;
    sessionTitle?: string;
  };

  if (options.yes) {
    // Use defaults for non-interactive mode
    const cwd = process.cwd();
    const defaultName = path.basename(cwd);

    answers = {
      projectName: defaultName,
      projectDescription: '',
      authorName: config.defaultAuthor?.name || 'Developer',
      authorEmail: config.defaultAuthor?.email || '',
      techStack: '',
      outputPath: options.output || `${defaultName}.buildlog`,
      createSession: true,
      sessionTitle: 'Initial Session',
    };
  } else {
    const cwd = process.cwd();
    const defaultName = path.basename(cwd);

    answers = await inquirer.prompt<typeof answers>([
      {
        type: 'input',
        name: 'projectName',
        message: 'Project name:',
        default: defaultName,
        validate: (input: string) => input.length > 0 || 'Project name is required',
      },
      {
        type: 'input',
        name: 'projectDescription',
        message: 'Project description:',
        default: '',
      },
      {
        type: 'input',
        name: 'authorName',
        message: 'Author name:',
        default: config.defaultAuthor?.name || '',
        validate: (input: string) => input.length > 0 || 'Author name is required',
      },
      {
        type: 'input',
        name: 'authorEmail',
        message: 'Author email (optional):',
        default: config.defaultAuthor?.email || '',
      },
      {
        type: 'input',
        name: 'techStack',
        message: 'Tech stack (comma-separated):',
        default: '',
      },
      {
        type: 'input',
        name: 'outputPath',
        message: 'Output file path:',
        default: options.output || `${defaultName}.buildlog`,
      },
      {
        type: 'confirm',
        name: 'createSession',
        message: 'Create an initial session?',
        default: true,
      },
      {
        type: 'input',
        name: 'sessionTitle',
        message: 'Session title:',
        default: 'Initial Session',
        when: (ans: { createSession: boolean }) => ans.createSession,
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

  const author: Author = {
    name: answers.authorName,
    ...(answers.authorEmail && { email: answers.authorEmail }),
  };

  const project: Project = {
    name: answers.projectName,
    ...(answers.projectDescription && { description: answers.projectDescription }),
    ...(answers.techStack && {
      techStack: answers.techStack.split(',').map((s: string) => s.trim()).filter(Boolean),
    }),
  };

  const sessions: Session[] = [];

  if (answers.createSession) {
    sessions.push({
      id: uuidv4(),
      startTime: now,
      title: answers.sessionTitle,
      entries: [],
    });
  }

  const buildlog: Buildlog = {
    $schema: 'https://buildlog.ai/schema/v1.json',
    meta: {
      version: '1.0.0',
      createdAt: now,
      updatedAt: now,
      generator: 'buildlog-cli',
    },
    project,
    author,
    sessions,
  };

  try {
    await writeBuildlog(outputPath, buildlog);

    console.log();
    success(`Created ${colors.highlight(outputPath)}`);
    console.log();

    keyValue('Project', buildlog.project.name);
    keyValue('Author', buildlog.author.name);
    keyValue('Sessions', buildlog.sessions.length.toString());

    console.log();
    console.log(colors.muted('Next steps:'));
    console.log(colors.muted(`  • Open ${outputPath} and add entries to your session`));
    console.log(colors.muted('  • Run `buildlog validate` to check your file'));
    console.log(colors.muted('  • Run `buildlog info` to see statistics'));
    console.log();
  } catch (err) {
    error(`Failed to create buildlog: ${(err as Error).message}`);
    process.exit(1);
  }
}
