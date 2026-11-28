/** Parse a fee cell: 10000, "10,000", "₹10,000", "Rs 10000", "10k", "1.2 lakh". Returns null if not a fee. */
export function parseFee(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = String(v).trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/₹|inr|rs\.?|rupees?|\/-|,|\s+/g, "");
  const m = s.match(/^(\d+(?:\.\d+)?)(k|thousand|l|lakh|lakhs|lac)?$/);
  if (!m) return null;
  let n = parseFloat(m[1]);
  if (m[2] === "k" || m[2] === "thousand") n *= 1000;
  else if (m[2]) n *= 100000;
  return Math.round(n * 100) / 100;
}

/** Plain number for the summary line: 12000 (no separators, no currency). */
export function plainFee(n: number | null | undefined): string {
  if (n === null || n === undefined) return "-";
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

/** Human-friendly INR for email bodies and the dashboard. */
export function inr(n: number | null | undefined): string {
  if (n === null || n === undefined) return "-";
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

/**
 * Pull candidate fee amounts out of free text ("12k", "₹15,000", "Rs. 9000", "1.5 lakh").
 * Ignores small numbers that are clearly counts ("2 stories") or years.
 */
export function extractFees(text: string): number[] {
  const out: number[] = [];
  const re = /(₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d+(?:\.\d+)?)\s*(k\b|thousand|lakhs?|lacs?|l\b)?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const currency = !!m[1];
    const raw = m[2].replace(/,/g, "");
    let n = parseFloat(raw);
    const unit = (m[3] || "").toLowerCase();
    if (unit.startsWith("k") || unit === "thousand") n *= 1000;
    else if (unit) n *= 100000;
    if (!Number.isFinite(n)) continue;
    if (!currency && !unit) {
      if (n < 500) continue; // counts like "2 reels"
      if (n >= 1900 && n <= 2100 && Number.isInteger(n) && raw.length === 4) continue; // years
    }
    out.push(Math.round(n));
  }
  return out;
}
