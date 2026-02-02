#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import {
  initCommand,
  validateCommand,
  infoCommand,
  exportCommand,
  playCommand,
  convertCommand,
  authCommand,
  uploadCommand,
} from './commands/index.js';
import { banner, colors } from './utils/ui.js';

const program = new Command();

// ============================================================================
// Program Setup
// ============================================================================

program
  .name('buildlog')
  .description(banner())
  .version('2.0.0', '-v, --version', 'Output the current version')
  .addHelpText('before', `
${colors.primary.bold(`
  ╔═══════════════════════════════════╗
  ║       ${chalk.white('B U I L D L O G')}           ║
  ╚═══════════════════════════════════╝
`)}
Capture AI coding workflows. Share reproducible recipes.
`)
  .addHelpText('after', `
${colors.muted('Examples:')}
  ${colors.primary('$')} buildlog init                    ${colors.muted('# Create a new buildlog')}
  ${colors.primary('$')} buildlog validate my.buildlog    ${colors.muted('# Validate a buildlog file')}
  ${colors.primary('$')} buildlog info my.buildlog        ${colors.muted('# Show buildlog statistics')}
  ${colors.primary('$')} buildlog export my.buildlog      ${colors.muted('# Export to markdown/html')}
  ${colors.primary('$')} buildlog convert my.buildlog     ${colors.muted('# Convert v1 to v2 format')}
  ${colors.primary('$')} buildlog play my.buildlog        ${colors.muted('# Step-by-step playback')}
  ${colors.primary('$')} buildlog upload my.buildlog      ${colors.muted('# Upload to buildlog.dev')}

${colors.muted('Documentation:')} ${colors.primary('https://buildlog.dev/docs')}
`);

// ============================================================================
// Init Command
// ============================================================================

program
  .command('init')
  .description('Create a new buildlog file interactively')
  .option('-y, --yes', 'Use defaults without prompting')
  .option('-o, --output <path>', 'Output file path')
  .option('-f, --format <format>', 'Format: slim (default) or full', 'slim')
  .action((options) => {
    initCommand(options);
  });

// ============================================================================
// Validate Command
// ============================================================================

program
  .command('validate <file>')
  .description('Validate a buildlog file against the v2 schema')
  .option('-q, --quiet', 'Only output errors')
  .option('-s, --strict', 'Treat warnings as errors')
  .action((file, options) => {
    validateCommand(file, options);
  });

// ============================================================================
// Info Command
// ============================================================================

program
  .command('info <file>')
  .description('Display statistics and information about a buildlog')
  .option('-j, --json', 'Output as JSON')
  .option('-s, --steps', 'Show step details')
  .action((file, options) => {
    infoCommand(file, options);
  });

// ============================================================================
// Export Command
// ============================================================================

program
  .command('export <file>')
  .description('Export buildlog to markdown, HTML, JSON, or slim format')
  .option('-f, --format <format>', 'Output format: markdown, html, json, slim', 'markdown')
  .option('-o, --output <path>', 'Output file path')
  .option('-t, --theme <theme>', 'Theme for HTML export: light, dark', 'light')
  .action((file, options) => {
    exportCommand(file, options);
  });

// ============================================================================
// Convert Command
// ============================================================================

program
  .command('convert <file>')
  .description('Convert buildlog between formats (v1→v2, full→slim)')
  .option('-o, --output <path>', 'Output file path')
  .option('-f, --format <format>', 'Target format: slim (default) or full', 'slim')
  .option('--force', 'Overwrite even if already in target format')
  .action((file, options) => {
    convertCommand(file, options);
  });

// ============================================================================
// Play Command
// ============================================================================

program
  .command('play <file>')
  .description('Play back buildlog steps in the terminal')
  .option('-s, --speed <speed>', 'Playback speed multiplier', '1')
  .option('--step <number>', 'Start from step number')
  .option('--no-color', 'Disable colors')
  .action((file, options) => {
    playCommand(file, {
      speed: parseFloat(options.speed),
      step: options.step ? parseInt(options.step) : undefined,
      noColor: !options.color,
    });
  });

// ============================================================================
// Auth Command
// ============================================================================

program
  .command('auth')
  .description('Authenticate with buildlog.dev')
  .option('--logout', 'Log out and clear stored credentials')
  .option('--status', 'Check authentication status')
  .action((options) => {
    authCommand(options);
  });

// ============================================================================
// Upload Command
// ============================================================================

program
  .command('upload <file>')
  .description('Upload a buildlog to buildlog.dev')
  .option('-p, --public', 'Make the buildlog publicly visible')
  .option('-n, --name <name>', 'Override the title')
  .option('-d, --description <desc>', 'Override the description')
  .action((file, options) => {
    uploadCommand(file, options);
  });

// ============================================================================
// Parse & Execute
// ============================================================================

program.parse();

// Show help if no command specified
if (!process.argv.slice(2).length) {
  program.outputHelp();
}
