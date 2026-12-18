/** Minimal async database interface shared by expo-sqlite (device) and node:sqlite (tests). */
export type SqlValue = string | number | null;

export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<{ changes: number }>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  first<T>(sql: string, params?: SqlValue[]): Promise<T | null>;
  /** Runs `fn` inside a transaction; rolls back if it throws. */
  transaction(fn: () => Promise<void>): Promise<void>;
}

let idGen: () => string = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

export function setIdGenerator(fn: () => string) {
  idGen = fn;
}

export function newId(): string {
  return idGen();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export const bool = (v: unknown): boolean => v === 1 || v === true;
