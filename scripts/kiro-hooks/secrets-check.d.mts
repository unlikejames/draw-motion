export const ALLOWED_MODEL: RegExp
export function checkLine(line: string): { kind: 'secret' | 'model'; detail: string }[]
export function addedLines(diff: string): { file: string; line: number; text: string }[]
export function checkDiff(diff: string): { kind: 'secret' | 'model'; detail: string; file: string; line: number }[]
