const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** «2026-12-22» означає цей день у поясі СТО, а не північ за UTC. */
export function parseDateBound(value: string | undefined, endOfDay = false) {
  if (!value) return undefined;

  const date = new Date(DATE_ONLY.test(value) ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return undefined;
  if (endOfDay) date.setHours(23, 59, 59, 999);

  return date;
}

export function parseDateRange(filters: { dateFrom?: string; dateTo?: string }) {
  const gte = parseDateBound(filters.dateFrom);
  const lte = parseDateBound(filters.dateTo, true);

  return gte || lte ? { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) } : undefined;
}
