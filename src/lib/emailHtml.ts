/**
 * Branded HTML for every email, built from the plain-text body so the two
 * versions always say the same thing. Table layout + inline styles only, so it
 * renders in Gmail, Outlook and Apple Mail. Palette matches the dashboard:
 * orchid magenta (brand), deep navy (ink), lavender (surfaces).
 */

const C = {
  brand: "#ea5cf1",
  brandDark: "#a82db0",
  brandSoft: "#fdf1fe",
  navy: "#37437d",
  navyDark: "#222a50",
  ink: "#1d2245",
  muted: "#7b809e",
  lav: "#efeefc",
  lavLine: "#e3e1f8",
  canvas: "#f3f3f8",
  amber: "#f5b83d",
  amberSoft: "#fff6e3",
  amberInk: "#8a5a00",
  rose: "#e11d48",
  roseSoft: "#fff1f2",
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const DETAIL_KEYS = /^(Campaign|Deliverables|Posting deadline|Fee|Agreed fee|Includes|Creator|Standard fee|Approved max|Currently offered|Fee mentioned by creator)\s*:/i;

interface Theme {
  label: string;
  bannerBg: string;
  bannerInk: string;
  chipBg: string;
  chipInk: string;
}

function themeFor(kind: string): Theme {
  switch (kind) {
    case "escalation":
      return { label: "Needs your decision", bannerBg: C.amberSoft, bannerInk: C.amberInk, chipBg: C.amber, chipInk: "#ffffff" };
    case "summary":
      return { label: "Outreach summary", bannerBg: C.brandSoft, bannerInk: C.brandDark, chipBg: C.brand, chipInk: "#ffffff" };
    case "validation_error":
      return { label: "Upload rejected", bannerBg: C.roseSoft, bannerInk: C.rose, chipBg: C.rose, chipInk: "#ffffff" };
    case "confirmation":
      return { label: "You're confirmed", bannerBg: C.brandSoft, bannerInk: C.brandDark, chipBg: C.brand, chipInk: "#ffffff" };
    case "counter":
      return { label: "Our best offer", bannerBg: C.lav, bannerInk: C.navy, chipBg: C.navy, chipInk: "#ffffff" };
    case "reminder":
      return { label: "Friendly reminder", bannerBg: C.lav, bannerInk: C.navy, chipBg: C.navy, chipInk: "#ffffff" };
    case "clarification":
      return { label: "Quick question", bannerBg: C.lav, bannerInk: C.navy, chipBg: C.navy, chipInk: "#ffffff" };
    case "holding":
    case "manager_update":
      return { label: "Update from our team", bannerBg: C.lav, bannerInk: C.navy, chipBg: C.navy, chipInk: "#ffffff" };
    case "decline":
      return { label: "Thank you", bannerBg: C.lav, bannerInk: C.navy, chipBg: C.navy, chipInk: "#ffffff" };
    default:
      return { label: "Collaboration invite", bannerBg: C.brandSoft, bannerInk: C.brandDark, chipBg: C.brand, chipInk: "#ffffff" };
  }
}

function inline(text: string) {
  // Escape, then emphasise rupee amounts and quoted replies like "Yes".
  return esc(text)
    .replace(/(₹[\d,]+)/g, `<strong style="color:${C.brandDark};white-space:nowrap">$1</strong>`)
    .replace(/&quot;(Yes|No)&quot;/g, `<span style="display:inline-block;background:${C.brandSoft};color:${C.brandDark};border-radius:999px;padding:1px 10px;font-weight:700">&quot;$1&quot;</span>`)
    .replace(/(\[INV-\d+\])/g, `<span style="font-family:Menlo,Consolas,monospace;color:${C.navy};font-weight:700">$1</span>`);
}

function detailsTable(lines: string[]) {
  const rows: [string, string][] = [];
  for (const l of lines) {
    for (const part of l.split(/\s+\|\s+/)) {
      const m = part.match(/^([^:]+):\s*(.*)$/);
      if (m) rows.push([m[1].trim(), m[2].trim()]);
    }
  }
  const isFee = (k: string) => /fee|max|offered/i.test(k);
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:0;background:${C.lav};border-radius:16px;margin:4px 0 18px">
    ${rows
      .map(
        ([k, v], i) => `
    <tr>
      <td style="padding:${i === 0 ? "14px" : "8px"} 18px ${i === rows.length - 1 ? "14px" : "8px"};font:500 12px/1.4 ${FONT};color:${C.muted};text-transform:uppercase;letter-spacing:.06em;width:42%;vertical-align:top">${esc(k)}</td>
      <td style="padding:${i === 0 ? "14px" : "8px"} 18px ${i === rows.length - 1 ? "14px" : "8px"};font:${isFee(k) ? "700 16px" : "600 14px"}/1.4 ${FONT};color:${isFee(k) ? C.brandDark : C.ink};text-align:right">${esc(v)}</td>
    </tr>`,
      )
      .join("")}
  </table>`;
}

function summaryTable(lines: string[]) {
  const pill = (st: string) => {
    const map: Record<string, [string, string]> = {
      CONFIRMED: [C.brandSoft, C.brandDark],
      ESCALATED: [C.amberSoft, C.amberInk],
      DECLINED: ["#eef0f4", "#475069"],
      NO_RESPONSE: [C.lav, C.navy],
      IN_PROGRESS: [C.lav, C.navy],
    };
    const [bg, fg] = map[st] || [C.lav, C.navy];
    return `<span style="display:inline-block;background:${bg};color:${fg};border-radius:999px;padding:3px 10px;font:700 11px/1.4 ${FONT};letter-spacing:.03em">${esc(st.replace("_", " "))}</span>`;
  };
  const counts: Record<string, number> = {};
  let spend = 0;
  const parsed = lines.map((l) => {
    const [inv, st, fee] = l.split(" | ").map((x) => (x || "").trim());
    counts[st] = (counts[st] || 0) + 1;
    if (st === "CONFIRMED" && /^\d/.test(fee)) spend += Number(fee);
    return { inv, st, fee };
  });
  const stat = (label: string, value: string, color: string) =>
    `<td style="padding:6px" width="33%"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid ${C.lavLine};border-radius:14px"><tr><td style="padding:12px 14px;font:500 11px/1.4 ${FONT};color:${C.muted}">${label}<div style="font:700 22px/1.3 ${FONT};color:${color}">${value}</div></td></tr></table></td>`;
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px"><tr>
    ${stat("Confirmed", String(counts.CONFIRMED || 0), C.brandDark)}
    ${stat("Escalated", String(counts.ESCALATED || 0), C.amberInk)}
    ${stat("Confirmed spend", "₹" + spend.toLocaleString("en-IN"), C.navy)}
  </tr></table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:0;border:1px solid ${C.lavLine};border-radius:16px;overflow:hidden">
    <tr style="background:${C.lav}">
      <td style="padding:10px 16px;font:600 11px/1.4 ${FONT};color:${C.muted};text-transform:uppercase;letter-spacing:.06em">Invite</td>
      <td style="padding:10px 16px;font:600 11px/1.4 ${FONT};color:${C.muted};text-transform:uppercase;letter-spacing:.06em">Status</td>
      <td style="padding:10px 16px;font:600 11px/1.4 ${FONT};color:${C.muted};text-transform:uppercase;letter-spacing:.06em;text-align:right">Fee</td>
    </tr>
    ${parsed
      .map(
        (r) => `
    <tr>
      <td style="padding:11px 16px;border-top:1px solid ${C.lavLine};font:700 13px/1.4 Menlo,Consolas,monospace;color:${C.navy}">${esc(r.inv)}</td>
      <td style="padding:11px 16px;border-top:1px solid ${C.lavLine}">${pill(r.st)}</td>
      <td style="padding:11px 16px;border-top:1px solid ${C.lavLine};font:700 14px/1.4 ${FONT};color:${r.st === "CONFIRMED" ? C.brandDark : C.muted};text-align:right">${r.fee === "-" ? "–" : "₹" + Number(r.fee).toLocaleString("en-IN")}</td>
    </tr>`,
      )
      .join("")}
  </table>
  <p style="margin:14px 0 0;font:400 12px/1.5 Menlo,Consolas,monospace;color:${C.muted};background:${C.canvas};border-radius:12px;padding:12px 14px;white-space:pre-wrap">${esc(lines.join("\n"))}</p>`;
}

function renderBlocks(body: string) {
  const blocks = body.replace(/\r\n/g, "\n").split(/\n{2,}/);
  const out: string[] = [];
  for (let raw of blocks) {
    raw = raw.replace(/^\n+|\n+$/g, "");
    if (!raw.trim()) continue;
    const lines = raw.split("\n");

    // Signature
    if (/^(Warm regards|— Glowleaf)/i.test(lines[0].trim())) {
      out.push(
        `<p style="margin:22px 0 0;font:400 14px/1.6 ${FONT};color:${C.muted}">${lines
          .map((l, i) => (i === 1 ? `<strong style="color:${C.navy}">${esc(l)}</strong>` : esc(l)))
          .join("<br>")}</p>`,
      );
      continue;
    }
    // Quoted creator reply (escalation)
    if (lines[0].trim() === '"""' || /^Creator's reply:/i.test(lines[0])) {
      const text = lines.filter((l) => l.trim() !== '"""' && !/^Creator's reply:/i.test(l)).join("\n");
      out.push(
        `<p style="margin:0 0 6px;font:600 12px/1.4 ${FONT};color:${C.muted};text-transform:uppercase;letter-spacing:.06em">Creator's reply</p>
         <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px"><tr><td style="border-left:4px solid ${C.brand};background:${C.brandSoft};border-radius:0 14px 14px 0;padding:14px 18px;font:italic 400 15px/1.6 ${FONT};color:${C.ink}">${esc(text).replace(/\n/g, "<br>")}</td></tr></table>`,
      );
      continue;
    }
    // Key: value details
    const detailLines = lines.filter((l) => DETAIL_KEYS.test(l.trim()));
    if (detailLines.length >= 2) {
      const intro = lines.filter((l) => !DETAIL_KEYS.test(l.trim()) && l.trim());
      if (intro.length) out.push(`<p style="margin:0 0 12px;font:400 15px/1.65 ${FONT};color:${C.ink}">${intro.map(inline).join("<br>")}</p>`);
      out.push(detailsTable(detailLines));
      continue;
    }
    // Manager decision options (escalation)
    if (/^To decide, reply/i.test(lines[0])) {
      const opts = lines.slice(1).filter((l) => /^\s+(APPROVE|REFUSE|DECLINE)/.test(l));
      const tail = lines.slice(1).filter((l) => !/^\s+(APPROVE|REFUSE|DECLINE)/.test(l));
      out.push(
        `<p style="margin:0 0 10px;font:600 15px/1.5 ${FONT};color:${C.ink}">${esc(lines[0])}</p>
         <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px">${opts
           .map((o) => {
             const m = o.trim().match(/^(\S+(?:\s+\d+)?)\s+\((.*)\)$/) || [null, o.trim(), ""];
             const word = m[1] as string;
             const color = /^APPROVE/.test(word) ? C.brand : /^REFUSE/.test(word) ? C.navy : C.rose;
             return `<tr><td style="padding:5px 0"><span style="display:inline-block;min-width:110px;text-align:center;background:${color};color:#ffffff;border-radius:999px;padding:6px 14px;font:700 12px/1.4 Menlo,Consolas,monospace">${esc(word)}</span><span style="font:400 14px/1.5 ${FONT};color:${C.muted};padding-left:12px">${esc(m[2] as string)}</span></td></tr>`;
           })
           .join("")}</table>
         ${tail.length ? `<p style="margin:0 0 16px;font:400 14px/1.6 ${FONT};color:${C.muted}">${tail.map(inline).join("<br>")}</p>` : ""}`,
      );
      continue;
    }
    // Numbered problems (rejected upload)
    if (lines.every((l) => /^\d+\.\s/.test(l.trim()))) {
      out.push(
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px">${lines
          .map((l) => {
            const m = l.trim().match(/^(\d+)\.\s(.*)$/)!;
            return `<tr><td style="width:30px;vertical-align:top;padding:6px 0"><span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:999px;background:${C.rose};color:#fff;font:700 11px ${FONT}">${m[1]}</span></td><td style="padding:6px 0;font:400 14px/1.55 ${FONT};color:${C.ink}">${esc(m[2])}</td></tr>`;
          })
          .join("")}</table>`,
      );
      continue;
    }
    out.push(`<p style="margin:0 0 16px;font:400 15px/1.65 ${FONT};color:${C.ink}">${lines.map(inline).join("<br>")}</p>`);
  }
  return out.join("\n");
}

/** Full HTML document for one email. `body` is the exact plain-text version. */
export function renderEmailHtml(kind: string, subject: string, body: string): string {
  const t = themeFor(kind);
  const tag = subject.match(/\[(INV-\d+)\]/)?.[1];
  const preheader = body.replace(/\s+/g, " ").slice(0, 140);
  const content = kind === "summary" ? summaryTable(body.split("\n").filter((l) => l.includes(" | "))) : renderBlocks(body);
  const toManager = ["escalation", "summary", "validation_error"].includes(kind);

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.canvas};-webkit-font-smoothing:antialiased">
<span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden;mso-hide:all">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.canvas}">
<tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
    <!-- Brand header -->
    <tr><td style="background:${C.navy};background-image:linear-gradient(135deg,${C.navyDark} 0%,${C.navy} 45%,${C.brand} 100%);border-radius:24px 24px 0 0;padding:26px 30px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td style="vertical-align:middle">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td style="width:42px;height:42px;background:${C.brand};border-radius:14px;text-align:center;vertical-align:middle;font:700 20px/42px ${FONT};color:#ffffff">&#127807;</td>
            <td style="padding-left:12px">
              <div style="font:700 19px/1.2 ${FONT};color:#ffffff;letter-spacing:-.01em">Glowleaf</div>
              <div style="font:600 10px/1.4 ${FONT};color:#f6c4fa;text-transform:uppercase;letter-spacing:.18em">${toManager ? "Outreach agent" : "Creator partnerships"}</div>
            </td>
          </tr></table>
        </td>
        ${tag ? `<td align="right" style="vertical-align:middle"><span style="display:inline-block;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.35);color:#ffffff;border-radius:999px;padding:6px 12px;font:700 12px/1 Menlo,Consolas,monospace">${tag}</span></td>` : ""}
      </tr></table>
    </td></tr>
    <!-- Banner -->
    <tr><td style="background:${t.bannerBg};padding:14px 30px">
      <span style="display:inline-block;background:${t.chipBg};color:${t.chipInk};border-radius:999px;padding:4px 12px;font:700 11px/1.4 ${FONT};text-transform:uppercase;letter-spacing:.08em">${t.label}</span>
    </td></tr>
    <!-- Body -->
    <tr><td style="background:#ffffff;padding:30px 30px 26px">
      <h1 style="margin:0 0 18px;font:700 21px/1.35 ${FONT};color:${C.navy};letter-spacing:-.01em">${esc(subject.replace(/^\[INV-\d+\]\s*/, "").replace(/\s*\[INV-\d+\]\s*/, " "))}</h1>
      ${content}
    </td></tr>
    <!-- Footer -->
    <tr><td style="background:#ffffff;border-radius:0 0 24px 24px;border-top:1px solid ${C.lavLine};padding:18px 30px 24px">
      <p style="margin:0;font:400 12px/1.6 ${FONT};color:${C.muted}">
        ${toManager ? "Sent by the Glowleaf outreach assistant. The AI reads replies, the rules decide fees, you decide the exceptions." : `Please keep <strong style="color:${C.navy}">${tag ? `[${tag}]` : "the invite ID"}</strong> in the subject when you reply so we can find your conversation.`}
      </p>
    </td></tr>
    <tr><td align="center" style="padding:18px 0 0;font:400 11px/1.6 ${FONT};color:${C.muted}">Glowleaf Skincare · Mumbai</td></tr>
  </table>
</td></tr>
</table>
</body></html>`;
}
