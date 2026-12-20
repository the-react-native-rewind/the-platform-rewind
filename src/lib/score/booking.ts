export const DEFAULT_BOOKING_URL = "https://calendar.app.google/cUFhKDbNciVJqxtWA";

export function bookingUrl(env: NodeJS.ProcessEnv = process.env): string {
  const value = env.NEXT_PUBLIC_BOOKING_URL?.trim();
  return value || DEFAULT_BOOKING_URL;
}
