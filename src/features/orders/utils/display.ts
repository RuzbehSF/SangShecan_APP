export function displayNum(value: unknown, suffix = ''): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const formatted = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(n);
  return suffix ? `${formatted} ${suffix}` : formatted;
}

export function displayMoney(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${new Intl.NumberFormat('fa-IR').format(Math.round(n))} ریال`;
}

export function displayM3(value: unknown): string {
  return displayNum(value, 'm³');
}

export function displayDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function displayDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function displayTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export type CustomerLike = {
  displayName?: string | null;
  title?: string | null;
  name?: string | null;
  lastname?: string | null;
  mobile?: string | null;
};

/**
 * Formats a customer's full name as "first last" (or "last" alone when first is absent),
 * never showing only the first name when a last name exists.
 */
export function formatCustomerFullName(
  c?: CustomerLike | null,
  fallback = 'مشتری',
): string {
  if (!c) return fallback;
  const first = c.name?.trim() || '';
  const last = c.lastname?.trim() || '';
  if (last) {
    return [first, last].filter(Boolean).join(' ');
  }
  return c.displayName?.trim() || c.title?.trim() || first || fallback;
}

/**
 * Formats customer for dropdowns and selectors without repeating names/titles.
 * E.g.: "اسمارت بتن — علی احمدی" or "علی احمدی" or "شرکت عمران".
 */
export function formatCustomerOptionLabel(c?: CustomerLike | null): string {
  if (!c) return '';

  const person = [c.name?.trim(), c.lastname?.trim()].filter(Boolean).join(' ');
  const title = c.title?.trim() || '';
  const display = c.displayName?.trim() || '';

  let contact = person;
  if (!contact && display && display !== title) {
    contact = display;
  }

  let company = title;
  if (!company && display && !person) {
    company = display;
  }

  if (company && contact && company.toLowerCase() === contact.toLowerCase()) {
    return company;
  }

  if (company && contact) {
    return `${company} — ${contact}`;
  }

  return company || contact || c.mobile || 'مشتری';
}

/**
 * Formats customer name for project titles and destination titles cleanly.
 * E.g.: "اسمارت بتن (علی احمدی)" or "اسمارت بتن" or "علی احمدی".
 */
export function formatCustomerProjectName(c?: CustomerLike | null): string {
  if (!c) return '';

  const person = [c.name?.trim(), c.lastname?.trim()].filter(Boolean).join(' ');
  const title = c.title?.trim() || '';
  const display = c.displayName?.trim() || '';

  const company = title || (display && !person ? display : '');
  const contact = person || (display && display !== title ? display : '');

  if (company && contact && company.toLowerCase() !== contact.toLowerCase()) {
    return `${company} (${contact})`;
  }

  return company || contact || c.mobile || '';
}

