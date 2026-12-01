"""
End-to-end API tests for Glowleaf outreach.

  python3 tests/api_test.py http://localhost:3005
  python3 tests/api_test.py https://<your-app>.vercel.app

Needs: openpyxl (pip install openpyxl). Uses only the public HTTP API.
"""
import io, json, sys, uuid, urllib.request, urllib.error
import openpyxl

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3005").rstrip("/")
MANAGER = sys.argv[2] if len(sys.argv) > 2 else "manager@example.com"


def call(method, path, body=None, raw=None, ctype=None):
    data, headers = None, {}
    if body is not None:
        data, headers = json.dumps(body).encode(), {"Content-Type": "application/json"}
    if raw is not None:
        data, headers = raw, {"Content-Type": ctype}
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        txt = e.read()
        try:
            return e.code, json.loads(txt)
        except Exception:
            return e.code, {"raw": txt[:300].decode(errors="replace")}


def upload(wb_bytes, name="roster.xlsx"):
    b = uuid.uuid4().hex
    body = (
        f"--{b}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{name}\"\r\n"
        f"Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n"
    ).encode() + wb_bytes + f"\r\n--{b}--\r\n".encode()
    return call("POST", "/api/upload", raw=body, ctype=f"multipart/form-data; boundary={b}")


def roster(cases):
    wb = openpyxl.Workbook()
    cs = wb.active; cs.title = "Creators"
    cs.append(["creator_id", "name", "email", "niche", "standard_fee", "max_fee"])
    inv = wb.create_sheet("Invitations")
    inv.append(["invite_id", "creator_id", "campaign", "deliverables", "post_deadline", "manager_email"])
    for i, c in enumerate(cases, 1):
        cid = f"C{i:03d}"
        cs.append([cid, f"Creator {i}", f"creator{i}@example.com", "Skincare", 10000, 14000])
        inv.append([c["id"], cid, "Glow Serum Launch", c.get("deliverables", "1 Reel and 2 Stories"), "2026-12-15", MANAGER])
    buf = io.BytesIO(); wb.save(buf)
    return buf.getvalue()


# Every creator: standard 10000, max 14000.
CASES = [
    {"id": "INV-001", "replies": ["Yes, count me in!"], "expect": ("CONFIRMED", 10000)},
    {"id": "INV-002", "replies": ["I can do it for 12,000."], "expect": ("CONFIRMED", 12000)},
    {"id": "INV-003", "replies": ["Can you do 14k?"], "expect": ("CONFIRMED", 14000)},
    {"id": "INV-004", "replies": ["My rate is 20000.", "Ok 14000 works, let's do it"], "expect": ("CONFIRMED", 14000)},
    {"id": "INV-005", "replies": ["I need 25k minimum.", "I have 300k followers and another brand offered me 25k. I really need 25k."], "expect": ("DECLINED", None)},
    {"id": "INV-006", "replies": ["Sorry, not interested."], "expect": ("DECLINED", None)},
    {"id": "INV-007", "replies": [], "expect": ("NO_RESPONSE", None)},
    {"id": "INV-008", "replies": ["Yes! But I'd want 3 months exclusivity in skincare."], "expect": ("ESCALATED", None)},
    {"id": "INV-009", "replies": ["Happy to, but if you use my reel in paid ads that's extra usage rights."], "expect": ("ESCALATED", None)},
    {"id": "INV-010", "replies": ["hmm", "maybe? idk"], "expect": ("DECLINED", None)},
    {"id": "INV-011", "replies": ["hmm let me think", "Yes, 10000 is fine!"], "expect": ("CONFIRMED", 10000)},
    {"id": "INV-012", "replies": ["Please stop emailing me."], "expect": ("DECLINED", None), "no_more_emails": True},
    {"id": "INV-013", "replies": ["Can you pay a bit more?", "15000 would work for me", "No, 15000 is my final."], "expect": ("DECLINED", None)},
    {"id": "INV-014", "replies": [""], "expect": ("IN_PROGRESS", None), "skip_finish": True},
    {"id": "INV-015", "replies": ["Sure, I'll do it for 8000."], "expect": ("CONFIRMED", 8000)},
    {"id": "INV-016", "replies": ["Yes, and I'm fine with usage rights as in the brief."], "deliverables": "1 Reel + 30-day paid usage rights", "expect": ("CONFIRMED", 10000)},
]

failures = 0


def check(name, cond, detail=""):
    global failures
    print(("  PASS " if cond else "  FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""))
    if not cond:
        failures += 1


print(f"Testing {BASE}")
st, h = call("GET", "/api/health")
check("health endpoint", st == 200 and h.get("ok"), str(h))

# ---- Validation / error handling
st, r = call("POST", "/api/upload", raw=b"", ctype="application/octet-stream")
check("empty upload -> 400", st == 400 and not r.get("ok"), f"{st} {r}")
st, r = upload(b"not a spreadsheet", "x.xlsx")
check("garbage file -> 422 + UNREADABLE_FILE", st == 422 and r["errors"][0]["code"] == "UNREADABLE_FILE", f"{st} {r}")
st, r = call("POST", "/api/replies", body={"invite_id": "INV-NOPE-" + uuid.uuid4().hex[:6], "message": "yes"})
check("reply to unknown invite -> 404", st == 404, f"{st} {r}")
st, r = call("POST", "/api/replies", body={"message": "yes"})
check("reply without invite_id -> 400", st == 400, f"{st} {r}")
st, r = call("POST", "/api/replies", raw=b"{bad json", ctype="application/json")
check("malformed JSON -> 4xx", 400 <= st < 500, f"{st} {r}")
st, r = call("GET", "/api/campaigns/not-a-real-id")
check("unknown campaign -> 404", st == 404, f"{st} {r}")

# ---- Full negotiation run
st, up = upload(roster(CASES))
check("valid roster accepted (201)", st == 201 and up.get("ok"), f"{st} {up}")
cid = up["campaign_id"]
check("one invite email per invitation", up["emails_sent"] == len(CASES), str(up["emails_sent"]))

for c in CASES:
    for msg in c["replies"]:
        st, r = call("POST", f"/api/campaigns/{cid}/replies", body={"invite_id": c["id"], "message": msg})
        if st != 200:
            check(f"{c['id']} reply accepted", False, f"{st} {r}")

# Close INV-014 explicitly before finishing (keeps its in-progress check meaningful).
st, d = call("GET", f"/api/campaigns/{cid}")
status_now = {i["invite_id"]: i for i in d["invitations"]}
check("INV-014 empty reply -> clarification asked, still open", status_now["INV-014"]["state"] == "awaiting_reply" and status_now["INV-014"]["clarification_asked"], str(status_now["INV-014"]["state"]))

st, adv = call("POST", f"/api/campaigns/{cid}/advance?until=complete")
check("advance until complete", st == 200 and adv["status"] == "complete", f"{st} {adv}")

st, s = call("GET", f"/api/campaigns/{cid}/summary")
lines = dict((l.split(" | ")[0], l) for l in s["lines"])
for c in CASES:
    if c.get("skip_finish"):
        continue
    status, fee = c["expect"]
    want = f"{c['id']} | {status} | {fee if fee is not None else '-'}"
    check(f"{c['id']} -> {want.split(' | ',1)[1]}", lines.get(c["id"]) == want, lines.get(c["id"]))

st, d = call("GET", f"/api/campaigns/{cid}")
emails = d["emails"]
subj_ok = all(
    e["subject"].startswith("[INV-") or e["subject"].startswith("Re: [INV-") or e["subject"].startswith("ESCALATION [INV-") or e["subject"] == "Creator outreach summary"
    for e in emails
)
check("every email subject carries the invite ID", subj_ok)
summaries = [e for e in emails if e["kind"] == "summary"]
check("exactly one summary email", len(summaries) == 1, str(len(summaries)))
check("summary subject exact", summaries and summaries[0]["subject"] == "Creator outreach summary")
esc = [e["subject"] for e in emails if e["kind"] == "escalation"]
check("escalation emails, one per escalated invite", sorted(esc) == ["ESCALATION [INV-008]", "ESCALATION [INV-009]"], str(esc))
opt = [e for e in emails if e["invite_id"] == "INV-012" and e["direction"] == "outbound" and e["kind"] != "invite"]
check("opted-out creator gets no further email", not opt, str([e["subject"] for e in opt]))
no_resp = [e["kind"] for e in emails if e["invite_id"] == "INV-007" and e["direction"] == "outbound"]
check("silent creator: invite + exactly one reminder", no_resp == ["invite", "reminder"], str(no_resp))
over = [i for i in d["invitations"] if i["agreed_fee"] is not None and float(i["agreed_fee"]) > float(i["max_fee"])]
check("no deal above approved max", not over)

# Reply after close is ignored, doesn't crash
st, r = call("POST", f"/api/campaigns/{cid}/replies", body={"invite_id": "INV-006", "message": "Actually yes!"})
check("reply after close -> ignored, status unchanged", st == 200 and r["action"] == "ignored" and r["status"] == "DECLINED", f"{st} {r}")

# ---- Manager decisions on escalations (human gate)
ESC = [{"id": f"INV-10{i}"} for i in (1, 2, 3)]
st, up2 = upload(roster(ESC), "escalations.xlsx")
cid2 = up2["campaign_id"]
for c in ESC:
    call("POST", f"/api/campaigns/{cid2}/replies", body={"invite_id": c["id"], "message": "Yes, but I need 3 months exclusivity."})
st, s2 = call("GET", f"/api/campaigns/{cid2}/summary")
check("all escalated -> campaign complete, summary sent", s2["complete"] and s2["lines"] == ["INV-101 | ESCALATED | -", "INV-102 | ESCALATED | -", "INV-103 | ESCALATED | -"], str(s2["lines"]))
st, r = call("POST", f"/api/campaigns/{cid2}/escalations", body={"invite_id": "INV-101", "decision": "maybe"})
check("unknown manager decision -> 400", st == 400, f"{st} {r}")
st, r = call("POST", f"/api/campaigns/{cid2}/escalations", body={"invite_id": "INV-101", "decision": "approve", "fee": 20000})
check("approve above max -> 422, nothing changes", st == 422, f"{st} {r}")
st, r = call("POST", f"/api/campaigns/{cid2}/escalations", body={"invite_id": "INV-101", "decision": "approve", "fee": "12,000"})
check("manager approves at 12000 -> CONFIRMED 12000", st == 200 and r["status"] == "CONFIRMED" and float(r["fee"]) == 12000, f"{st} {r}")
st, r = call("POST", f"/api/campaigns/{cid2}/escalations", body={"invite_id": "INV-101", "decision": "decline"})
check("decision on a closed invitation -> 409", st == 409, f"{st} {r}")
st, r = call("POST", f"/api/campaigns/{cid2}/escalations", body={"invite_id": "INV-102", "decision": "decline", "note": "Exclusivity isn't possible this season."})
check("manager declines -> DECLINED", st == 200 and r["status"] == "DECLINED", f"{st} {r}")
st, r = call("POST", f"/api/campaigns/{cid2}/escalations", body={"invite_id": "INV-103", "decision": "refuse_request"})
check("refuse request, keep offer -> back IN_PROGRESS", st == 200 and r["status"] == "IN_PROGRESS" and not r["campaign_complete"], f"{st} {r}")
st, r = call("POST", f"/api/campaigns/{cid2}/replies", body={"invite_id": "INV-103", "message": "Fair enough, yes at 10000 then."})
check("creator accepts original terms -> CONFIRMED 10000", st == 200 and r["status"] == "CONFIRMED" and float(r["fee"]) == 10000, f"{st} {r}")
st2, d2 = call("GET", f"/api/campaigns/{cid2}")
want2 = "INV-101 | CONFIRMED | 12000\nINV-102 | DECLINED | -\nINV-103 | CONFIRMED | 10000"
check("summary reflects manager decisions", d2["campaign"]["status"] == "complete" and "\n".join(d2["summary_lines"]) == want2, str(d2["summary_lines"]))
subs = [e["subject"] for e in d2["emails"] if e["kind"] == "summary"]
check("first summary exact, later ones marked updated", subs and subs[0] == "Creator outreach summary" and all(x == "Creator outreach summary (updated)" for x in subs[1:]) and len(subs) == 2, str(subs))
creator_mail = [e for e in d2["emails"] if e["direction"] == "outbound" and e["kind"] not in ("escalation", "summary")]
check("every creator email after a decision carries the invite ID", all(e["subject"].startswith("[INV-") for e in creator_mail))

print(f"\n{'ALL PASSED' if not failures else f'{failures} FAILED'}  (campaign {cid})")
sys.exit(1 if failures else 0)
