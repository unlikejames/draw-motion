export const BANNED: RegExp
export function isUiFile(relativePath: string | null): boolean
export function stripComments(source: string, css?: boolean): string
export function userFacingText(code: string): { text: string; line: number }[]
export function findBannedWords(source: string, relativePath: string): { line: number; word: string; text: string }[]
export function findOffPalette(source: string, relativePath: string, palette: Iterable<string>): { line: number; colour: string }[]
export function normalizeHex(hex: string): string | null
export function checkUiFile(source: string, relativePath: string, palette: Iterable<string>): string[]
export function accessibilityTests(files: string[]): string[]
