import { toEnglishNumber } from '@/lib/utils/persian-utils';
import type { NumericInputValue } from '../types/domain';

export interface ParseDecimalOptions {
  unit: string;
  precision?: number;
  isVerified?: boolean;
  allowNegative?: boolean;
}

/**
 * Normalizes Persian (۰-۹), Arabic-Indic (٠-٩), and Latin digits into a canonical
 * exact decimal string without IEEE-754 float conversion or silent truncation.
 */
export function parseNumericInput(
  rawInput: string | number,
  options: ParseDecimalOptions,
): NumericInputValue {
  const rawValue = typeof rawInput === 'number' ? String(rawInput) : rawInput;
  const trimmed = rawValue.trim();

  if (!trimmed) {
    throw new Error('مقدار عددی نمی‌تواند خالی باشد');
  }

  let normalized = toEnglishNumber(trimmed)
    .replace(/\u2212/g, '-') // Unicode minus sign −
    .replace(/\u066B/g, '.') // Arabic decimal separator ٫
    .replace(/,/g, '.')      // Comma decimal separator
    .replace(/\u060C/g, '.') // Persian comma ،
    .replace(/\s+/g, '');

  // Normalize leading '+' if present
  if (normalized.startsWith('+')) {
    normalized = normalized.slice(1);
  }

  const pattern = options.allowNegative ? /^-?\d+(\.\d+)?$/ : /^\d+(\.\d+)?$/;
  if (!pattern.test(normalized)) {
    throw new Error(`مقدار عددی نامعتبر است: "${rawValue}"`);
  }

  // Strip redundant leading zeros while keeping "0" or "0.xxx" and preserving decimal precision
  const negative = normalized.startsWith('-');
  const unsigned = negative ? normalized.slice(1) : normalized;
  const [intPartRaw, fracPart] = unsigned.split('.');
  const intPart = intPartRaw.replace(/^0+(?=\d)/, '');
  const cleanUnsigned = fracPart !== undefined ? `${intPart}.${fracPart}` : intPart;
  const isAllZero = /^0(\.0+)?$/.test(cleanUnsigned);
  const canonical = negative && !isAllZero ? `-${cleanUnsigned}` : cleanUnsigned;

  const detectedPrecision = fracPart !== undefined ? fracPart.length : 0;

  return {
    rawValue,
    normalizedValue: canonical,
    unit: options.unit,
    precision: options.precision ?? detectedPrecision,
    isVerified: options.isVerified ?? false,
  };
}

/**
 * Generates a collision-resistant UUID v4 offline-first identifier.
 */
export function generateUuid(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
