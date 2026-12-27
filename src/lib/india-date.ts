/**
 * Today's date in India as YYYY-MM-DD. The server runs in UTC, which is still on the previous day
 * until 05:30 in India. Event dates and expiry dates are stored as plain dates (midnight UTC), so
 * they are compared with this, never with the current time.
 */
export function todayInIndia(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}
