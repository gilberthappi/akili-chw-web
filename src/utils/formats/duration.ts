const HOUR = 60;
const DAY = 24 * HOUR;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

const plural = (count: number, singular: string, pluralLabel = `${singular}s`) =>
  `${count} ${count === 1 ? singular : pluralLabel}`;

/** Accumulated time. Rolls minutes into hours, days, months, and years. */
export function formatDurationMinutes(
  totalMinutes: number,
  options?: { minuteStyle?: "short" | "word"; remainderSeconds?: number },
): string {
  const minutes = Number.isFinite(totalMinutes) ? Math.max(0, Math.round(totalMinutes)) : 0;
  const remainderSeconds = options?.remainderSeconds ?? 0;

  if (minutes < HOUR) {
    if (remainderSeconds > 0) return `${minutes}m ${remainderSeconds}s`;
    return options?.minuteStyle === "word" ? `${minutes} min` : `${minutes}m`;
  }

  if (minutes < DAY) {
    const hours = Math.floor(minutes / HOUR);
    const mins = minutes % HOUR;
    return mins ? `${hours}h ${mins}m` : `${hours}h`;
  }

  if (minutes < MONTH) {
    const days = Math.floor(minutes / DAY);
    const remHours = Math.floor((minutes % DAY) / HOUR);
    return remHours ? `${days}d ${remHours}h` : `${days}d`;
  }

  if (minutes < YEAR) {
    const months = Math.floor(minutes / MONTH);
    const remDays = Math.floor((minutes % MONTH) / DAY);
    return remDays ? `${months}mo ${remDays}d` : `${months}mo`;
  }

  const years = Math.floor(minutes / YEAR);
  const remMonths = Math.floor((minutes % YEAR) / MONTH);
  return remMonths ? `${years}y ${remMonths}mo` : `${years}y`;
}

/** Clock duration from seconds, used by meetings and attendance. */
export function formatDurationSeconds(totalSeconds: number): string {
  const seconds = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  if (seconds < 60) return `${seconds}s`;
  return formatDurationMinutes(Math.floor(seconds / 60), {
    remainderSeconds: seconds < HOUR * 60 ? seconds % 60 : 0,
  });
}

/** Fractional hours, such as course length or average study time. */
export function formatDurationHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return "0m";
  return formatDurationMinutes(hours * 60);
}

/** How long ago a timestamp was. */
export function formatTimeAgo(value: string | number | Date): string {
  const then = new Date(value).getTime();
  if (!Number.isFinite(then)) return "—";
  const minutes = Math.floor(Math.max(0, Date.now() - then) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < HOUR) return `${minutes}m ago`;
  if (minutes < DAY) return `${Math.floor(minutes / HOUR)}h ago`;
  if (minutes < MONTH) return `${plural(Math.floor(minutes / DAY), "day")} ago`;
  if (minutes < YEAR) return `${plural(Math.floor(minutes / MONTH), "month")} ago`;
  return `${plural(Math.max(Math.floor(minutes / YEAR), 1), "year")} ago`;
}

/** How long ago a whole-day count was. */
export function formatDaysAgo(days: number | null): string {
  if (days === null || days === undefined) return "Never";
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  if (days < 365) return `${plural(Math.floor(days / 30), "month")} ago`;
  return `${plural(Math.max(Math.floor(days / 365), 1), "year")} ago`;
}
