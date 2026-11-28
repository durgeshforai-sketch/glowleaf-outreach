"""Build edge-case roster files for testing. Usage: python3 make_cases.py OUT_DIR"""
import sys, os, openpyxl

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
CH = ["creator_id", "name", "email", "niche", "standard_fee", "max_fee"]
IH = ["invite_id", "creator_id", "campaign", "deliverables", "post_deadline", "manager_email"]
C1 = ["C001", "Riya Kapoor", "riya.kapoor@example.com", "Skincare", 10000, 14000]
C2 = ["C002", "Arjun Mehta", "arjun@example.com", "Grooming", 8000, 11000]
I1 = ["INV-001", "C001", "Glow Serum Launch", "1 Reel and 2 Stories", "2026-12-15", "manager@example.com"]
I2 = ["INV-002", "C002", "Glow Serum Launch", "1 Reel", "2026-12-15", "manager@example.com"]

def save(name, sheets):
    wb = openpyxl.Workbook(); wb.remove(wb.active)
    for title, rows in sheets.items():
        ws = wb.create_sheet(title)
        for r in rows: ws.append(r)
    wb.save(os.path.join(OUT, name))

save("ok_two.xlsx", {"Creators": [CH, C1, C2], "Invitations": [IH, I1, I2]})
save("ok_messy.xlsx", {" creators ": [[h.upper() for h in CH], C1, [], ["C002", "Arjun", " arjun@example.com ", "x", "₹8,000", "11k"]],
                        "INVITATIONS": [[h.replace("_", " ").title() for h in IH], I1, ["INV-002", "c002", "Camp", "1 Reel", "15/12/2026", "Manager@Example.com"]]})
save("missing_creators_sheet.xlsx", {"Invitations": [IH, I1]})
save("missing_invites_sheet.xlsx", {"Creators": [CH, C1]})
save("unknown_creator.xlsx", {"Creators": [CH, C1], "Invitations": [IH, I1, ["INV-002", "C999", "Camp", "1 Reel", "2026-12-15", "manager@example.com"]]})
save("creator_no_email.xlsx", {"Creators": [CH, ["C001", "Riya", None, "Skincare", 10000, 14000]], "Invitations": [IH, I1]})
save("no_manager_email.xlsx", {"Creators": [CH, C1], "Invitations": [IH, ["INV-001", "C001", "Camp", "1 Reel", "2026-12-15", None]]})
save("bad_fees.xlsx", {"Creators": [CH, ["C001", "Riya", "r@example.com", "S", "ten thousand", 9000], ["C002", "A", "a@example.com", "S", 12000, 9000]], "Invitations": [IH, I1, I2]})
save("duplicate_ids.xlsx", {"Creators": [CH, C1, C1], "Invitations": [IH, I1, I1]})
save("missing_columns.xlsx", {"Creators": [CH[:4], C1[:4]], "Invitations": [IH, I1]})
save("empty_sheets.xlsx", {"Creators": [CH], "Invitations": [IH]})
save("bad_emails.xlsx", {"Creators": [CH, ["C001", "Riya", "riya-at-example", "S", 10000, 14000]], "Invitations": [IH, ["INV-001", "C001", "C", "1 Reel", "2026-12-15", "not-an-email"]]})
save("bad_deadline.xlsx", {"Creators": [CH, C1], "Invitations": [IH, ["INV-001", "C001", "C", "1 Reel", "someday", "manager@example.com"]]})
open(os.path.join(OUT, "not_excel.xlsx"), "w").write("this is not a spreadsheet")
open(os.path.join(OUT, "roster.csv"), "w").write(",".join(CH) + "\n")
open(os.path.join(OUT, "empty.xlsx"), "w").write("")
print("ok")
