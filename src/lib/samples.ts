import * as XLSX from "xlsx";

type Row = (string | number)[];

const CREATORS: Row[] = [
  ["creator_id", "name", "email", "niche", "standard_fee", "max_fee"],
  ["C001", "Riya Kapoor", "riya.kapoor@example.com", "Skincare", 10000, 14000],
  ["C002", "Arjun Mehta", "arjun.mehta@example.com", "Men's grooming", 8000, 11000],
  ["C003", "Sana Sheikh", "sana.sheikh@example.com", "Beauty", 12000, 15000],
  ["C004", "Kavya Iyer", "kavya.iyer@example.com", "Lifestyle", 9000, 12000],
  ["C005", "Meera Nair", "meera.nair@example.com", "Wellness", 7000, 9500],
  ["C006", "Rohan Das", "rohan.das@example.com", "Fitness", 11000, 13000],
  ["C007", "Ishita Rao", "ishita.rao@example.com", "Skincare", 9500, 12500],
];

function invitations(manager: string): Row[] {
  const rows: Row[] = [["invite_id", "creator_id", "campaign", "deliverables", "post_deadline", "manager_email"]];
  CREATORS.slice(1).forEach((c, i) =>
    rows.push([`INV-00${i + 1}`, c[0], "Glow Serum Launch", i % 2 ? "1 Reel" : "1 Reel and 2 Stories", "2026-12-15", manager]),
  );
  return rows;
}

const SCENARIO_REPLIES: Row[] = [
  ["invite_id", "message"],
  ["INV-001", "Hi! Love Glowleaf. I'd be happy to do this for 12,000."],
  ["INV-002", "Thanks but I'm fully booked this month, going to pass."],
  // INV-003 never replies -> reminder -> NO_RESPONSE
  ["INV-004", "Sounds fun! Yes, but I'd need 6 months exclusivity in the skincare category."],
  ["INV-005", "My audience is 80k and super engaged, I usually charge 15k. Other brands pay me that."],
  ["INV-005", "Ok fine, 9500 works. Let's do it."],
  ["INV-006", "hmm maybe, let me see"],
  ["INV-006", "not sure tbh"],
  ["INV-007", "Please stop emailing me."],
];

function book(sheets: Record<string, Row[]>) {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

export function buildSample(kind: string, manager = "manager@example.com"): { name: string; buf: Buffer } {
  switch (kind) {
    case "blank":
      return { name: "Glowleaf_Input_Template.xlsx", buf: book({ Creators: [CREATORS[0]], Invitations: [invitations(manager)[0]] }) };
    case "scenario":
      return {
        name: "Glowleaf_Demo_Scenario.xlsx",
        buf: book({ Creators: CREATORS, Invitations: invitations(manager), Replies: SCENARIO_REPLIES }),
      };
    case "broken": {
      const inv = invitations(manager);
      inv[2][1] = "C999"; // unknown creator
      inv[3][5] = ""; // missing manager email
      const cr = CREATORS.map((r) => [...r]);
      cr[4][2] = ""; // creator with no email
      return { name: "Glowleaf_Broken_Example.xlsx", buf: book({ Creators: cr, Invitations: inv }) };
    }
    default:
      return { name: "Glowleaf_Sample_Roster.xlsx", buf: book({ Creators: CREATORS, Invitations: invitations(manager) }) };
  }
}
