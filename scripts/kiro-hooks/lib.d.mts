export function isWriteTool(name: unknown): boolean
export function pathFromToolInput(input: unknown): string | null
export function pathFromToolResponse(input: unknown): string | null
export function toProjectPath(file: string, root: string): string | null
export const SUITES: { name: string; pattern: RegExp; args: string[] }[]
export function suiteFor(relativePath: string | null): { name: string; args: string[] } | null
export function summarizeVitest(output: string): { passed: boolean; summary: string; failures: string[] }
export function parseTasks(markdown: string): { number: number; title: string; ticked: boolean }[]
export function missingBuildLogLines(
  tasksMarkdown: string,
  buildLog: string,
  date: string,
  commitFor: (taskNumber: number) => string | null,
): string[]
export function logLine(isoTime: string, event: string, detail: string): string
export function toUserLevelAgent(project: unknown, root: string, mcpServers: Record<string, unknown>): Record<string, unknown>
