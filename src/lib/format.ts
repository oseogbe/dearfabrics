export { formatNaira, nairaToKobo, koboToNaira } from "@domain/money.ts";

export const STORE_TZ = "Africa/Lagos";

const dateFmt = new Intl.DateTimeFormat("en-NG", { timeZone: STORE_TZ, day: "numeric", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("en-NG", {
  timeZone: STORE_TZ,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export const formatDate = (d: string | Date) => dateFmt.format(new Date(d));
export const formatDateTime = (d: string | Date) => dateTimeFmt.format(new Date(d));

/** Africa/Lagos is UTC+1 all year (no DST). */
const LAGOS_OFFSET_MIN = 60;

/** UTC ISO → value for <input type="datetime-local"> shown in Lagos time. */
export function toLagosInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + LAGOS_OFFSET_MIN * 60_000);
  return d.toISOString().slice(0, 16);
}

/** <input type="datetime-local"> value entered in Lagos time → UTC ISO. */
export function fromLagosInput(local: string): string {
  const [date, time] = local.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - LAGOS_OFFSET_MIN * 60_000).toISOString();
}

/** Start of "today" in Lagos, as a UTC Date. */
export function lagosStartOfDay(d = new Date()): Date {
  const shifted = new Date(d.getTime() + LAGOS_OFFSET_MIN * 60_000);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - LAGOS_OFFSET_MIN * 60_000);
}

export function pluralize(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

export function whatsappLink(number: string | null | undefined, text: string): string | null {
  const digits = (number ?? "").replace(/\D/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function titleCase(s: string) {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}
