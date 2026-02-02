/**
 * CLI Types - Re-exports from @buildlog/types with CLI-specific additions
 * 
 * This file wraps the core types package and adds CLI-specific helpers.
 * In a published version, these would come from @buildlog/types directly.
 */

import { z } from 'zod';

// =============================================================================
// CORE TYPES (mirrors @buildlog/types v2)
// =============================================================================

export const BuildlogFormatSchema = z.enum(["slim", "full"]);

export const EditorTypeSchema = z.enum([
  "cursor", "vscode", "windsurf", "zed", "neovim", "jetbrains", "openclaw", "other"
]);

export const AIProviderSchema = z.enum([
  "claude", "gpt", "copilot", "gemini", "other"
]);

export const NoteCategorySchema = z.enum([
  "explanation", "tip", "warning", "decision", "todo"
]);

export const TerminalOutcomeSchema = z.enum([
  "success", "failure", "partial"
]);

export const OutcomeStatusSchema = z.enum([
  "success", "partial", "failure", "abandoned"
]);

export const BuildlogAuthorSchema = z.object({
  name: z.string().optional(),
  username: z.string().optional(),
  url: z.string().url().optional(),
});

// Step Schemas
const BaseStepSchema = z.object({
  id: z.string().uuid().optional(), // Auto-generated if not provided
  timestamp: z.number().nonnegative(),
  sequence: z.number().int().nonnegative().optional(), // Auto-assigned if not provided
});

export const PromptStepSchema = BaseStepSchema.extend({
  type: z.literal("prompt"),
  content: z.string().min(1),
  context: z.array(z.string()).optional(),
  intent: z.string().optional(),
  response: z.string().optional(), // Only in 'full' format
});

export const ActionStepSchema = BaseStepSchema.extend({
  type: z.literal("action"),
  summary: z.string().min(1),
  files: z.array(z.string()).optional(), // Shorthand for all affected files
  filesCreated: z.array(z.string()).optional(),
  filesModified: z.array(z.string()).optional(),
  filesDeleted: z.array(z.string()).optional(),
  packagesAdded: z.array(z.string()).optional(),
  packagesRemoved: z.array(z.string()).optional(),
  approach: z.string().optional(),
  aiResponse: z.string().optional(),
  diff: z.string().optional(), // Single diff string (shorthand)
  diffs: z.record(z.string()).optional(), // Per-file diffs
});

export const TerminalStepSchema = BaseStepSchema.extend({
  type: z.literal("terminal"),
  command: z.string().min(1),
  outcome: TerminalOutcomeSchema,
  summary: z.string().optional(),
  output: z.string().optional(),
  exitCode: z.number().int().optional(),
});

export const NoteStepSchema = BaseStepSchema.extend({
  type: z.literal("note"),
  content: z.string().min(1),
  category: NoteCategorySchema.optional(),
});

export const CheckpointStepSchema = BaseStepSchema.extend({
  type: z.literal("checkpoint"),
  name: z.string().min(1),
  summary: z.string().optional(),
  description: z.string().optional(), // Alias for summary
});

export const ErrorStepSchema = BaseStepSchema.extend({
  type: z.literal("error"),
  message: z.string().min(1),
  stack: z.string().optional(),
  resolution: z.string().optional(),
  resolved: z.boolean(),
});

export const BuildlogStepSchema = z.discriminatedUnion("type", [
  PromptStepSchema,
  ActionStepSchema,
  TerminalStepSchema,
  NoteStepSchema,
  CheckpointStepSchema,
  ErrorStepSchema,
]);

export const BuildlogMetadataSchema = z.object({
  id: z.string().uuid().optional(), // Auto-generated if not provided
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  author: BuildlogAuthorSchema.optional(),
  createdAt: z.string().datetime(),
  durationSeconds: z.number().int().nonnegative(),
  editor: EditorTypeSchema,
  aiProvider: AIProviderSchema,
  model: z.string().optional(),
  language: z.string().optional(),
  framework: z.string().optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  replicable: z.boolean(),
  dependencies: z.array(z.string()).optional(),
});

export const BuildlogOutcomeSchema = z.object({
  status: OutcomeStatusSchema,
  summary: z.string().min(1),
  filesCreated: z.number().int().nonnegative(),
  filesModified: z.number().int().nonnegative(),
  canReplicate: z.boolean(),
  replicationNotes: z.string().optional(),
});

export const BuildlogFileSchema = z.object({
  version: z.literal("2.0.0"),
  format: BuildlogFormatSchema,
  metadata: BuildlogMetadataSchema,
  steps: z.array(BuildlogStepSchema),
  outcome: BuildlogOutcomeSchema,
});

// =============================================================================
// TYPE EXPORTS
// =============================================================================

export type BuildlogFormat = z.infer<typeof BuildlogFormatSchema>;
export type EditorType = z.infer<typeof EditorTypeSchema>;
export type AIProvider = z.infer<typeof AIProviderSchema>;
export type NoteCategory = z.infer<typeof NoteCategorySchema>;
export type TerminalOutcome = z.infer<typeof TerminalOutcomeSchema>;
export type OutcomeStatus = z.infer<typeof OutcomeStatusSchema>;
export type BuildlogAuthor = z.infer<typeof BuildlogAuthorSchema>;
export type PromptStep = z.infer<typeof PromptStepSchema>;
export type ActionStep = z.infer<typeof ActionStepSchema>;
export type TerminalStep = z.infer<typeof TerminalStepSchema>;
export type NoteStep = z.infer<typeof NoteStepSchema>;
export type CheckpointStep = z.infer<typeof CheckpointStepSchema>;
export type ErrorStep = z.infer<typeof ErrorStepSchema>;
export type BuildlogStep = z.infer<typeof BuildlogStepSchema>;
export type BuildlogMetadata = z.infer<typeof BuildlogMetadataSchema>;
export type BuildlogOutcome = z.infer<typeof BuildlogOutcomeSchema>;
export type BuildlogFile = z.infer<typeof BuildlogFileSchema>;

// Legacy alias
export type Buildlog = BuildlogFile;

// =============================================================================
// VALIDATION
// =============================================================================

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

export interface ValidationError {
  path: string;
  message: string;
  code: string;
}

export interface ValidationWarning {
  path: string;
  message: string;
  suggestion?: string;
}

export function validateBuildlog(data: unknown): ValidationResult {
  const result = BuildlogFileSchema.safeParse(data);

  if (result.success) {
    const warnings = checkWarnings(result.data);
    return { valid: true, errors: [], warnings };
  }

  const errors: ValidationError[] = result.error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
    code: issue.code,
  }));

  return { valid: false, errors, warnings: [] };
}

function checkWarnings(buildlog: BuildlogFile): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];

  // Check for empty steps
  if (buildlog.steps.length === 0) {
    warnings.push({
      path: 'steps',
      message: 'No steps found in buildlog',
      suggestion: 'Add at least one prompt step',
    });
  }

  // Check for no prompts (prompts are the artifact!)
  const promptCount = buildlog.steps.filter(s => s.type === 'prompt').length;
  if (promptCount === 0) {
    warnings.push({
      path: 'steps',
      message: 'No prompts found - prompts are the primary artifact',
      suggestion: 'Capture your AI prompts to make this buildlog useful',
    });
  }

  // Check for missing description
  if (!buildlog.metadata.description) {
    warnings.push({
      path: 'metadata.description',
      message: 'Description is missing',
      suggestion: 'Add a description to help others understand this workflow',
    });
  }

  // Check slim format size
  if (buildlog.format === 'slim') {
    const jsonSize = JSON.stringify(buildlog).length;
    if (jsonSize > 100 * 1024) {
      warnings.push({
        path: 'format',
        message: `Slim buildlog is ${formatBytes(jsonSize)}, exceeding 100KB recommendation`,
        suggestion: 'Remove full diffs/responses or switch to full format',
      });
    }
  }

  return warnings;
}

// =============================================================================
// STEP ICONS & LABELS
// =============================================================================

export type StepType = BuildlogStep['type'];

export const STEP_TYPE_ICONS: Record<StepType, string> = {
  prompt: '💬',
  action: '⚡',
  terminal: '🖥️',
  note: '📝',
  checkpoint: '🚩',
  error: '❌',
};

export const STEP_TYPE_LABELS: Record<StepType, string> = {
  prompt: 'Prompt',
  action: 'Action',
  terminal: 'Terminal',
  note: 'Note',
  checkpoint: 'Checkpoint',
  error: 'Error',
};

// =============================================================================
// UTILITIES
// =============================================================================

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function estimateSize(buildlog: BuildlogFile): 'tiny' | 'small' | 'medium' | 'large' {
  const jsonSize = JSON.stringify(buildlog).length;
  if (jsonSize < 10 * 1024) return 'tiny';
  if (jsonSize < 50 * 1024) return 'small';
  if (jsonSize < 500 * 1024) return 'medium';
  return 'large';
}

// Legacy compatibility - old CLI used EntryType
export type EntryType = StepType;
export const ENTRY_TYPE_ICONS = STEP_TYPE_ICONS;

// =============================================================================
// CONSTANTS
// =============================================================================

export const BUILDLOG_VERSION = "2.0.0";
export const DEFAULT_FORMAT: BuildlogFormat = "slim";
export const MAX_SLIM_SIZE_BYTES = 100 * 1024; // 100KB

// =============================================================================
// FORMAT CONVERSION
// =============================================================================

/**
 * Convert a buildlog to slim format by stripping verbose data
 */
export function toSlim(buildlog: BuildlogFile): BuildlogFile {
  if (buildlog.format === 'slim') {
    return buildlog;
  }

  return {
    ...buildlog,
    format: 'slim',
    steps: buildlog.steps.map((step) => {
      switch (step.type) {
        case 'action':
          // Strip diffs and aiResponse in slim format
          const { diffs, aiResponse, ...slimAction } = step;
          return slimAction;
        case 'terminal':
          // Strip output in slim format
          const { output, ...slimTerminal } = step;
          return slimTerminal;
        default:
          return step;
      }
    }),
  };
}

/**
 * Check if a buildlog is replicable (has prompts)
 */
export function isReplicable(buildlog: BuildlogFile): boolean {
  return buildlog.steps.some(s => s.type === 'prompt');
}

