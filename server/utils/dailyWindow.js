/**
 * Company daily-login window helpers.
 *
 * The daily window rolls over at exactly 00:01:00 IST (Asia/Kolkata, UTC+5:30).
 * The window is identified by a plain `YYYY-MM-DD` key that is stored on the
 * Company document alongside its counter. The reset is therefore fully lazy and
 * stateless — it is applied the next time the counter is read or written — so it
 * survives Render free-tier sleeps without any cron job or in-memory timer.
 */

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000; // UTC+5:30
const DAY_MS = 24 * 60 * 60 * 1000;
// The window rolls one minute after IST midnight, i.e. at 00:01:00 IST.
const RESET_OFFSET_MS = 60 * 1000;

/** Shift a UTC instant so its UTC date fields read as Asia/Kolkata wall-clock. */
const toIstWallClockMs = (now) => now.getTime() + IST_OFFSET_MS;

const formatYmd = (ms) => {
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Returns the current daily-login window key (`YYYY-MM-DD`) in IST, where the
 * day changes at exactly 00:01:00 IST rather than 00:00:00.
 */
export function getDailyLoginWindowKey(now = new Date()) {
  // Subtract one minute so the date rolls over at 00:01 IST.
  return formatYmd(toIstWallClockMs(now) - RESET_OFFSET_MS);
}

/**
 * Returns the ISO timestamp of the upcoming 00:01:00 IST reset boundary.
 */
export function getNextResetTimestamp(now = new Date()) {
  const istWallClockMs = toIstWallClockMs(now);
  // Start of the current IST day in wall-clock space (epoch days are UTC-aligned).
  const startOfIstDayMs = Math.floor(istWallClockMs / DAY_MS) * DAY_MS;
  // Next boundary in wall-clock space = start of tomorrow + 00:01.
  const nextBoundaryIstMs = startOfIstDayMs + DAY_MS + RESET_OFFSET_MS;
  // Convert back to a real UTC instant.
  return new Date(nextBoundaryIstMs - IST_OFFSET_MS).toISOString();
}

export default {
  getDailyLoginWindowKey,
  getNextResetTimestamp,
};
