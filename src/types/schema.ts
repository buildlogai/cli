import { z } from 'zod';

// ============================================================================
// Base Types
// ============================================================================

export const TimestampSchema = z.string().datetime();

export const AuthorSchema = z.object({
  name: z.string().min(1),
  email: z.string().email().optional(),
  url: z.string().url().optional(),
  avatar: z.string().url().optional(),
});

export const RepositorySchema = z.object({
  url: z.string().url(),
  branch: z.string().optional(),
  commit: z.string().optional(),
});

// ============================================================================
// Entry Types
// ============================================================================

export const EntryTypeSchema = z.enum([
  'thought',
  'decision',
  'code',
  'terminal',
  'error',
  'fix',
  'milestone',
  'note',
  'question',
  'answer',
  'research',
  'debug',
  'refactor',
  'test',
  'deploy',
]);

export const CodeBlockSchema = z.object({
  language: z.string(),
  code: z.string(),
  filename: z.string().optional(),
  startLine: z.number().int().positive().optional(),
  endLine: z.number().int().positive().optional(),
  diff: z.boolean().optional(),
});

export const TerminalBlockSchema = z.object({
  command: z.string(),
  output: z.string().optional(),
  exitCode: z.number().int().optional(),
  cwd: z.string().optional(),
});

export const LinkSchema = z.object({
  url: z.string().url(),
  title: z.string().optional(),
  description: z.string().optional(),
});

export const FileReferenceSchema = z.object({
  path: z.string(),
  startLine: z.number().int().positive().optional(),
  endLine: z.number().int().positive().optional(),
  language: z.string().optional(),
});

export const EntrySchema = z.object({
  id: z.string().uuid(),
  timestamp: TimestampSchema,
  type: EntryTypeSchema,
  title: z.string().optional(),
  content: z.string(),
  code: z.array(CodeBlockSchema).optional(),
  terminal: z.array(TerminalBlockSchema).optional(),
  links: z.array(LinkSchema).optional(),
  files: z.array(FileReferenceSchema).optional(),
  tags: z.array(z.string()).optional(),
  duration: z.number().int().nonnegative().optional(), // seconds
  metadata: z.record(z.unknown()).optional(),
});

// ============================================================================
// Session Schema
// ============================================================================

export const SessionSchema = z.object({
  id: z.string().uuid(),
  startTime: TimestampSchema,
  endTime: TimestampSchema.optional(),
  title: z.string().optional(),
  description: z.string().optional(),
  entries: z.array(EntrySchema),
  tags: z.array(z.string()).optional(),
});

// ============================================================================
// Buildlog Schema
// ============================================================================

export const BuildlogMetaSchema = z.object({
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
  generator: z.string().optional(),
});

export const ProjectSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  version: z.string().optional(),
  repository: RepositorySchema.optional(),
  tags: z.array(z.string()).optional(),
  techStack: z.array(z.string()).optional(),
});

export const BuildlogSchema = z.object({
  $schema: z.string().url().optional(),
  meta: BuildlogMetaSchema,
  project: ProjectSchema,
  author: AuthorSchema,
  sessions: z.array(SessionSchema),
});

// ============================================================================
// Type Exports
// ============================================================================

export type Timestamp = z.infer<typeof TimestampSchema>;
export type Author = z.infer<typeof AuthorSchema>;
export type Repository = z.infer<typeof RepositorySchema>;
export type EntryType = z.infer<typeof EntryTypeSchema>;
export type CodeBlock = z.infer<typeof CodeBlockSchema>;
export type TerminalBlock = z.infer<typeof TerminalBlockSchema>;
export type Link = z.infer<typeof LinkSchema>;
export type FileReference = z.infer<typeof FileReferenceSchema>;
export type Entry = z.infer<typeof EntrySchema>;
export type Session = z.infer<typeof SessionSchema>;
export type BuildlogMeta = z.infer<typeof BuildlogMetaSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type Buildlog = z.infer<typeof BuildlogSchema>;

// ============================================================================
// Validation Helpers
// ============================================================================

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
  const result = BuildlogSchema.safeParse(data);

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

function checkWarnings(buildlog: Buildlog): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];

  // Check for empty sessions
  if (buildlog.sessions.length === 0) {
    warnings.push({
      path: 'sessions',
      message: 'No sessions found in buildlog',
      suggestion: 'Add at least one session with entries',
    });
  }

  // Check for sessions with no entries
  buildlog.sessions.forEach((session, index) => {
    if (session.entries.length === 0) {
      warnings.push({
        path: `sessions[${index}].entries`,
        message: `Session "${session.title || session.id}" has no entries`,
        suggestion: 'Add entries to document your work',
      });
    }
  });

  // Check for missing project description
  if (!buildlog.project.description) {
    warnings.push({
      path: 'project.description',
      message: 'Project description is missing',
      suggestion: 'Add a description to help others understand your project',
    });
  }

  return warnings;
}

// ============================================================================
// Entry Type Helpers
// ============================================================================

export const ENTRY_TYPE_ICONS: Record<EntryType, string> = {
  thought: '💭',
  decision: '🎯',
  code: '💻',
  terminal: '⌨️',
  error: '❌',
  fix: '🔧',
  milestone: '🏆',
  note: '📝',
  question: '❓',
  answer: '💡',
  research: '🔍',
  debug: '🐛',
  refactor: '♻️',
  test: '🧪',
  deploy: '🚀',
};

export const ENTRY_TYPE_COLORS: Record<EntryType, string> = {
  thought: '#9B59B6',
  decision: '#E74C3C',
  code: '#3498DB',
  terminal: '#1ABC9C',
  error: '#E74C3C',
  fix: '#27AE60',
  milestone: '#F39C12',
  note: '#95A5A6',
  question: '#9B59B6',
  answer: '#27AE60',
  research: '#3498DB',
  debug: '#E67E22',
  refactor: '#1ABC9C',
  test: '#9B59B6',
  deploy: '#27AE60',
};
