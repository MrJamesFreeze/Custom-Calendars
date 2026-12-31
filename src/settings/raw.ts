// Reading of values from a file that may be damaged or edited by hand.

export type Raw = Record<string, unknown>;

export const isRecord = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
export const str = (v: unknown, fallback: string): string => (typeof v === "string" ? v : fallback);
export const num = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
export const records = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isRecord) : []);
