// Turns whatever the interpretation endpoints return on failure (an HTTP
// status, a provider error string, sometimes a raw JSON blob) into one plain
// sentence for the reader. The raw detail goes to the console only; it never
// reaches the page.

export function friendlyInterpretError(raw: string | null | undefined, status?: number): string {
  const detail = `${status ?? ''} ${raw ?? ''}`.toLowerCase();
  if (raw) console.warn('[interpret]', status ?? '', raw);

  if (status === 429 || /rate.?limit|429|quota|daily cap|limit reached|overloaded|529/.test(detail)) {
    return 'Interpretations are busy right now. Your chart and tables are unaffected; try again in a minute.';
  }
  if (status === 401 || status === 403 || status === 503 || /authentication|api key|not configured|not enabled|401|403|503/.test(detail)) {
    return 'Interpretations are unavailable at the moment. Your chart and tables are unaffected.';
  }
  if (/network|failed to fetch|load failed/.test(detail)) {
    return 'The interpretation could not be reached. Check your connection and try again.';
  }
  return 'The interpretation could not be written this time. Your chart is unaffected; try again.';
}
