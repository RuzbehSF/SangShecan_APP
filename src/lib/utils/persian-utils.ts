/**
 * Persian number utilities
 */

const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const englishDigits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/**
 * Converts English digits to Persian digits
 */
export function toPersianNumber(value: number | string): string {
  if (value === null || value === undefined) {
    return '';
  }

  const str = String(value);
  let result = '';

  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    const index = englishDigits.indexOf(char);
    result += index !== -1 ? persianDigits[index] : char;
  }

  return result;
}

/**
 * Converts Persian digits to English digits
 */
export function toEnglishNumber(value: string): string {
  if (!value) {
    return '';
  }

  let result = '';

  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    const persianIndex = persianDigits.indexOf(char);
    const arabicIndex = arabicDigits.indexOf(char);
    const index = persianIndex !== -1 ? persianIndex : arabicIndex;
    result += index !== -1 ? englishDigits[index] : char;
  }

  return result;
}

/**
 * Sanitizes user input from either Persian or English keyboard into a canonical ASCII numeric string
 * suitable for state storage while displaying with `toPersianNumber(...)`.
 */
export function sanitizePersianNumericInput(
  raw: string,
  options: { allowDecimal?: boolean; allowNegative?: boolean } = { allowDecimal: true, allowNegative: false },
): string {
  const allowDecimal = options.allowDecimal ?? true;
  const allowNegative = options.allowNegative ?? false;
  const normalized = toEnglishNumber(raw)
    .replace(/[\u066B\u060C,]/g, '.')
    .replace(/\u2212/g, '-');

  let out = '';
  let seenDot = false;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch >= '0' && ch <= '9') {
      out += ch;
    } else if (allowDecimal && ch === '.' && !seenDot) {
      out += '.';
      seenDot = true;
    } else if (allowNegative && ch === '-' && i === 0) {
      out += '-';
    }
  }
  return out;
}

