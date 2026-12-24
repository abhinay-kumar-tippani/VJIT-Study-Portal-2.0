/**
 * Validates post-login redirect targets so only safe same-origin relative paths are followed.
 */
export function sanitizeRedirect(raw?: string | null, fallback = '/dashboard'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//')) return fallback;
  if (trimmed.includes('\\')) return fallback;
  if (/^\/[a-zA-Z]+:/.test(trimmed)) return fallback;
  if (trimmed === '/login' || trimmed === '/signup') return fallback;
  return trimmed;
}
