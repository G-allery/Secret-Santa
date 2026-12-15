export const DEFAULT_TIMEZONE = 'Africa/Cairo';

export const COMMON_TIMEZONES = [
  'Africa/Cairo',
  'Asia/Riyadh',
  'Asia/Dubai',
  'Asia/Amman',
  'Asia/Beirut',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'America/Los_Angeles',
  'UTC',
] as const;

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Converts local wall-clock date (YYYY-MM-DD) & time (HH:mm) in a specific IANA timezone
 * into an exact UTC Date instant.
 */
export function zonedWallTimeToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) {
    throw new Error('Invalid date or time string');
  }

  const targetUtcGuess = Date.UTC(y, m - 1, d, hh, mm, 0, 0);

  const getZonePartsAsUtcMs = (ms: number): number => {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(new Date(ms));
    const lookup = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
    return Date.UTC(
      lookup.year,
      lookup.month - 1,
      lookup.day,
      lookup.hour,
      lookup.minute,
      lookup.second,
      0
    );
  };

  // Two-pass fixed-point adjustment handles DST boundaries accurately
  let utcMs = targetUtcGuess;
  for (let i = 0; i < 2; i++) {
    const zonedMs = getZonePartsAsUtcMs(utcMs);
    const diff = targetUtcGuess - zonedMs;
    utcMs += diff;
  }
  return new Date(utcMs);
}

/**
 * Reveal is strictly 24 hours after exchange_at.
 */
export function computeRevealAt(exchangeAt: Date): Date {
  return new Date(exchangeAt.getTime() + 24 * 60 * 60 * 1000);
}

/**
 * Extracts YYYY-MM-DD and HH:mm in the event's timezone for pre-filling inputs.
 */
export function utcToZonedInputs(isoOrDate: string | Date, timeZone: string): { date: string; time: string } {
  const dateObj = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(formatter.formatToParts(dateObj).map((p) => [p.type, p.value]));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

export function formatEventDateTime(
  isoOrDate: string | Date,
  timeZone: string,
  locale: 'ar' | 'en'
): string {
  const dateObj = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
    timeZone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(dateObj);
}
