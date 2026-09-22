"""Build the cached extraction fixture for the seven sample case documents.

This is the offline stand-in for the extraction step. It reads each sample PDF
with PyMuPDF, pulls the labeled facts the balance sheet agent needs, and records
the page and bounding box of every value so the prototype can show its source.

It deliberately does *not* decide anything: no opening balances, no checks, no
reconciliation. Those run at runtime in js/engine.js against this output, the
same way they would run against output from the live (Claude) extraction path.

    pip install pymupdf
    python3 tools/extract_samples.py

Writes js/data/sample-extractions.js and assets/docs/*.png.
"""

import hashlib
import json
import os
import re
import sys

import pymupdf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAMPLES = os.path.join(ROOT, "samples")
OUT_JS = os.path.join(ROOT, "js", "data", "sample-extractions.js")
OUT_IMG = os.path.join(ROOT, "assets", "docs")
RENDER_DPI = 144

MONEY = re.compile(r"^\(?-?\$?[\d,]+\.\d{2}\)?$")
DATE_MDY = re.compile(r"^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$")


# ---------------------------------------------------------------- helpers


def cents(text):
    t = text.strip().replace("$", "").replace(",", "")
    neg = t.startswith("(") and t.endswith(")")
    t = t.strip("()")
    if t.endswith("."):
        t = t[:-1]
    if "." in t:
        whole, frac = t.split(".")
        frac = (frac + "00")[:2]
    else:
        whole, frac = t, "00"
    v = int(whole or "0") * 100 + int(frac)
    return -v if neg else v


def iso(text, century=2000):
    m = DATE_MDY.match(text.strip())
    if not m:
        raise ValueError(f"not a date: {text!r}")
    mo, d, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if y < 100:
        y += century
    return f"{y:04d}-{mo:02d}-{d:02d}"


def rows(page, tol=2.5, gap=5.0):
    """Cluster words into visual rows, then into cells separated by x gaps."""
    words = sorted(page.get_text("words"), key=lambda w: ((w[1] + w[3]) / 2, w[0]))
    grouped = []
    for w in words:
        yc = (w[1] + w[3]) / 2
        if grouped and abs(grouped[-1]["yc"] - yc) <= tol:
            grouped[-1]["words"].append(w)
        else:
            grouped.append({"yc": yc, "words": [w]})
    out = []
    for g in grouped:
        cells = []
        for w in sorted(g["words"], key=lambda w: w[0]):
            if cells and w[0] - cells[-1]["x1"] <= gap:
                c = cells[-1]
                c["t"] += " " + w[4]
                c["x1"] = w[2]
                c["y0"] = min(c["y0"], w[1])
                c["y1"] = max(c["y1"], w[3])
            else:
                cells.append({"t": w[4], "x0": w[0], "y0": w[1], "x1": w[2], "y1": w[3]})
        out.append(cells)
    return out


def box(*cells):
    cells = [c for c in cells if c]
    return [
        round(min(c["x0"] for c in cells), 1),
        round(min(c["y0"] for c in cells), 1),
        round(max(c["x1"] for c in cells), 1),
        round(max(c["y1"] for c in cells), 1),
    ]


def ref(page_no, *cells):
    return {"page": page_no, "bbox": box(*cells)}


def find_row(rs, text, start=0):
    for i in range(start, len(rs)):
        if any(c["t"] == text or c["t"].startswith(text) for c in rs[i]):
            return i
    raise KeyError(text)


def labeled(rs, label, page_no, occurrence=0):
    """Value in the cell right after a label cell on the same visual row."""
    seen = 0
    for r in rs:
        for i, c in enumerate(r):
            if c["t"] == label or c["t"].rstrip(":") == label.rstrip(":"):
                if seen == occurrence:
                    v = r[i + 1] if i + 1 < len(r) else None
                    return v, ref(page_no, c, v)
                seen += 1
    raise KeyError(label)


def search_ref(page, page_no, text, near_y=None):
    hits = page.search_for(text)
    if not hits:
        raise KeyError(text)
    if near_y is not None:
        hits.sort(key=lambda r: abs((r.y0 + r.y1) / 2 - near_y))
    r = hits[0]
    return {"page": page_no, "bbox": [round(r.x0, 1), round(r.y0, 1), round(r.x1, 1), round(r.y1, 1)]}


def amount(field, label, value_cells, page_no, label_cell=None, **extra):
    v = value_cells if isinstance(value_cells, dict) else value_cells
    d = {"field": field, "label": label, "valueCents": cents(v["t"]), "ref": ref(page_no, label_cell, v)}
    d.update({k: val for k, val in extra.items() if val is not None})
    return d


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        h.update(f.read())
    return h.hexdigest()


# ------------------------------------------------------- per-document parsers


def john_deere(doc):
    page = doc[0]
    rs = rows(page)
    accounts = []
    names = []
    for i, r in enumerate(rs):
        t = r[0]["t"]
        if t == "Multi-Use Account" or t.startswith("John Deere "):
            names.append(i)
    names.append(len(rs))
    for n, start in enumerate(names[:-1]):
        block = rs[start : names[n + 1]]
        name_cell = block[0][0]
        acct = {"lender": "John Deere Financial", "name": {"value": name_cell["t"], "ref": ref(1, name_cell)}, "amounts": [], "schedule": []}
        for r in block[1:]:
            t0 = r[0]["t"]
            if t0.startswith("Account Number:"):
                num = t0.split(":", 1)[1].strip()
                acct["accountNumber"] = {"value": num, "ref": ref(1, r[0])}
            elif t0.startswith("Balance"):
                val = r[-1]
                acct["amounts"].append({"field": "balance", "label": "Balance", "valueCents": cents(val["t"]), "asOf": None, "dateSource": "none_printed", "ref": ref(1, *r)})
            elif t0.startswith("Principal Balance"):
                cells = " ".join(c["t"] for c in r)
                m = re.search(r"Principal Balance\s+(\S+)\s+(\$[\d,]+\.\d{2})", cells)
                acct["amounts"].append({"field": "principal_balance", "label": "Principal Balance", "valueCents": cents(m.group(2)), "asOf": iso(m.group(1)), "dateSource": "printed_with_amount", "ref": ref(1, *r)})
            elif t0.startswith("Payment Due"):
                due = iso(" ".join(c["t"] for c in r).split()[-1])
                acct["_due"] = (due, r)
            elif t0.startswith("Amount"):
                val = " ".join(c["t"] for c in r).split()[-1]
                due, due_row = acct.pop("_due")
                acct["schedule"].append({"field": "next_payment", "label": "Payment Due / Amount", "dueDate": due, "amountCents": cents(val), "ref": ref(1, *(due_row + r))})
        is_multi = acct["name"]["value"] == "Multi-Use Account"
        acct["productHint"] = "revolving" if is_multi else "installment_loan"
        acct["collateralHint"] = None if is_multi else acct["name"]["value"].replace("John Deere ", "")
        acct["key"] = "jd_" + re.sub(r"\D", "", acct["accountNumber"]["value"])
        accounts.append(acct)
    header = rs[0]
    return {
        "docType": "lender_portal_summary",
        "docTypeLabel": "Lender account summary (online portal printout)",
        "issuer": {"value": "John Deere Financial", "ref": ref(1, *header)},
        "parties": [],
        "documentDate": None,
        "notes": ["No customer name, address, or print date appears on the page."],
        "pages": {"supplied": [1], "declaredTotal": None},
        "accounts": accounts,
    }


def first_state_bank(doc):
    pages = [rows(p) for p in doc]
    rs = pages[0]
    borrower = rs[find_row(rs, "REDWOOD BEND FARM LLC")][0]
    member = rs[find_row(rs, "NATHAN T COLEMAN MEMBER")][0]
    acctno, acctno_ref = labeled(rs, "Account Number:", 1)
    rng, rng_ref = labeled(rs, "Date Range:", 1)
    start, end = rng["t"].split("-")
    fields = {}
    for label, key in [("Original Amount:", "original_amount"), ("Current Balance:", "current_balance"), ("Accrued Interest:", "accrued_interest"), ("Daily Per Diem:", "per_diem")]:
        v, r = labeled(rs, label, 1)
        fields[key] = {"field": key, "label": label.rstrip(":"), "valueCents": cents(v["t"]), "ref": r}
    rate, rate_ref = labeled(rs, "Interest Rate:", 1)
    due, due_ref = labeled(rs, "Payment Due Date:", 1)
    ptype, ptype_ref = labeled(rs, "Payment Type:", 1)
    purpose, purpose_ref = labeled(rs, "Loan Purpose:", 1)
    collateral, collateral_ref = labeled(rs, "Collateral:", 1)
    orig, orig_ref = labeled(rs, "Origination Date:", 1)
    term, term_ref = labeled(rs, "Loan Term:", 1)

    history = []
    for page_no, prs in enumerate(pages, start=1):
        in_breakdown = False
        for r in prs:
            first = r[0]["t"]
            if DATE_MDY.match(first) and len(r) >= 3 and r[0]["x0"] < 60:
                in_breakdown = False
                desc = r[1]["t"]
                amt_cell, bal_cell = r[-2], r[-1]
                is_rate = amt_cell["t"].endswith("%")
                row = {
                    "date": iso(first),
                    "description": desc,
                    "amountKind": "rate" if is_rate else "money",
                    "amountCents": None if is_rate else cents(amt_cell["t"]),
                    "rate": amt_cell["t"] if is_rate else None,
                    "balanceCents": cents(bal_cell["t"]),
                    "ref": ref(page_no, *r),
                    "breakdown": [],
                }
                history.append(row)
            elif first == "Payment Break Down":
                in_breakdown = True
            elif in_breakdown and r[0]["x0"] > 100 and first.endswith("Split Out"):
                history[-1]["breakdown"].append({
                    "label": first,
                    "component": {"Principal": "principal", "Interest Payment": "interest", "Late Charge": "late_charge"}[r[1]["t"]],
                    "affects": r[1]["t"],
                    "amountCents": cents(r[2]["t"]),
                    "balanceCents": cents(r[3]["t"]),
                    "ref": ref(page_no, *r),
                })
    printed = []
    for page_no, p in enumerate(doc, start=1):
        m = re.search(r"(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), (\d{4})", p.get_text())
        if m:
            printed.append((page_no, m))
    months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    pm = printed[0][1]
    doc_date = f"{int(pm.group(3)):04d}-{months.index(pm.group(1)) + 1:02d}-{int(pm.group(2)):02d}"

    account = {
        "key": "fsb_7318",
        "lender": "First State Bank of Middlebury",
        "name": {"value": "Line of credit (" + purpose["t"].title() + ")", "ref": purpose_ref},
        "accountNumber": {"value": acctno["t"], "ref": acctno_ref},
        "productHint": "line_of_credit",
        "collateralHint": collateral["t"],
        "terms": {
            "interestRate": {"value": rate["t"], "ref": rate_ref},
            "loanTermMonths": {"value": term["t"], "ref": term_ref},
            "originationDate": {"value": iso(orig["t"]), "ref": orig_ref},
            "paymentType": {"value": ptype["t"], "ref": ptype_ref},
            "maturityOrNextDue": {"value": iso(due["t"]), "ref": due_ref},
        },
        "amounts": [
            dict(fields["current_balance"], asOf=doc_date, dateSource="statement_print_date"),
            dict(fields["accrued_interest"], asOf=doc_date, dateSource="statement_print_date"),
            dict(fields["original_amount"]),
            dict(fields["per_diem"]),
        ],
        "schedule": [{"field": "next_payment", "label": "Payment Due Date", "dueDate": iso(due["t"]), "amountCents": 0, "ref": due_ref}],
        "history": {
            "coverageStart": iso(start),
            "coverageEnd": iso(end),
            "coverageRef": rng_ref,
            "columns": "signed amount as printed; running principal balance",
            "rows": history,
        },
    }
    return {
        "docType": "loan_activity_statement",
        "docTypeLabel": "Line of credit activity statement",
        "issuer": {"value": "First State Bank of Middlebury", "ref": ref(1, *rs[0])},
        "parties": [
            {"name": "Redwood Bend Farm LLC", "role": "borrower", "ref": ref(1, borrower)},
            {"name": "Nathan T Coleman", "role": "member", "ref": ref(1, member)},
        ],
        "documentDate": doc_date,
        "notes": ["Pages are numbered 1-3 with no stated total; every page carries the Jan 8, 2026 print date."],
        "pages": {"supplied": [1, 2, 3], "declaredTotal": None},
        "accounts": [account],
    }


def agdirect(doc):
    p1, p2 = rows(doc[0]), rows(doc[1])
    party = p1[find_row(p1, "CASCADE VALLEY SEED CO.")][0]
    title = p1[find_row(p1, "5182640 Air Drill")][0]
    vals = {}
    for label in ["Statement Date", "Account Interest Rate", "YTD Interest Paid", "Principal Balance", "Due Date", "Payoff As Of Date", "Payoff Amount", "Per Diem", "Principal Due", "+ Interest Due", "+ Fees Due", "+ Previous Past Due", "Total Amount Due"]:
        vals[label] = labeled(p1, label, 1)
    stmt = iso(vals["Statement Date"][0]["t"])
    due = iso(vals["Due Date"][0]["t"])
    payoff_date = iso(vals["Payoff As Of Date"][0]["t"])

    def amt(label, field, **kw):
        v, r = vals[label]
        d = {"field": field, "label": label.lstrip("+ "), "valueCents": cents(v["t"]), "ref": r}
        d.update(kw)
        return d

    hist = []
    for r in p2:
        if DATE_MDY.match(r[0]["t"]) and len(r) >= 3:
            desc = r[1]["t"]
            # Columns (points, right-aligned): Payments / Credits ends ~368, Advances / Other ~466, Principal Balance ~565
            pay = next((c for c in r[2:] if 290 < c["x1"] <= 380), None)
            adv = next((c for c in r[2:] if 380 < c["x1"] <= 480), None)
            bal = r[-1]
            hist.append({
                "date": iso(r[0]["t"]),
                "description": desc,
                "amountKind": "money",
                "paymentsCents": cents(pay["t"]) if pay else None,
                "advancesCents": cents(adv["t"]) if adv else None,
                "amountCents": (cents(adv["t"]) if adv else 0) - (cents(pay["t"]) if pay else 0) if (pay or adv) else None,
                "balanceCents": cents(bal["t"]),
                "ref": ref(2, *r),
                "breakdown": [],
            })
    account = {
        "key": "agd_5182640",
        "lender": "AgDirect",
        "name": {"value": "Air Drill", "ref": ref(1, title)},
        "accountNumber": {"value": "5182640", "ref": ref(1, title)},
        "productHint": "installment_loan",
        "collateralHint": "Air Drill",
        "terms": {"interestRate": {"value": vals["Account Interest Rate"][0]["t"], "ref": vals["Account Interest Rate"][1]}},
        "amounts": [
            amt("Principal Balance", "principal_balance", asOf=stmt, dateSource="statement_date"),
            amt("Payoff Amount", "payoff_amount", asOf=payoff_date, dateSource="printed_with_amount"),
            amt("Total Amount Due", "amount_due", dueDate=due),
            amt("Principal Due", "principal_due", dueDate=due),
            amt("+ Interest Due", "interest_due", dueDate=due),
            amt("+ Fees Due", "fees_due", dueDate=due),
            amt("+ Previous Past Due", "past_due", dueDate=due),
            amt("YTD Interest Paid", "ytd_interest_paid", asOf=stmt, dateSource="statement_date"),
            amt("Per Diem", "per_diem"),
        ],
        "schedule": [{"field": "next_payment", "label": "Total Amount Due", "dueDate": due, "amountCents": cents(vals["Total Amount Due"][0]["t"]), "principalCents": cents(vals["Principal Due"][0]["t"]), "ref": vals["Total Amount Due"][1]}],
        "history": {
            "coverageStart": hist[0]["date"],
            "coverageEnd": stmt,
            "sinceOrigination": True,
            "columns": "payments/credits and advances/other; running principal balance",
            "rows": hist,
        },
    }
    return {
        "docType": "loan_statement",
        "docTypeLabel": "Equipment loan statement",
        "issuer": {"value": "AgDirect (Farm Credit Services of America)", "ref": search_ref(doc[1], 2, "AgDirect")},
        "parties": [{"name": "Cascade Valley Seed Co.", "role": "borrower", "ref": ref(1, party)}],
        "documentDate": stmt,
        "notes": [],
        "pages": {"supplied": [1, 2], "declaredTotal": 2},
        "accounts": [account],
    }


def sheffield(doc):
    page = doc[0]
    text = page.get_text()
    name_ref = search_ref(page, 1, "MARCUS D REEDER")

    def after(label, pattern=r"[\$\(]?[\d,]+\.\d{2,3}\)?"):
        hits = page.search_for(label)
        r = hits[0]
        # value is on the next text line directly below or to the right
        words = page.get_text("words")
        cands = [w for w in words if w[1] > r.y0 - 1 and w[1] < r.y1 + 16 and w[0] >= r.x0 - 2 and re.match(pattern, w[4])]
        cands.sort(key=lambda w: (w[1], w[0]))
        w = cands[0]
        return w[4], {"page": 1, "bbox": [round(min(r.x0, w[0]), 1), round(r.y0, 1), round(max(r.x1, w[2]), 1), round(w[3], 1)]}

    stmt_v, stmt_r = after("Statement Date", r"\d{2}-\d{2}-\d{2}")
    cur_v, cur_r = after("Current Principal Balance")
    prev_v, prev_r = after("Previous Principal Balance")
    payoff_v, payoff_r = after("Payoff")
    thru_v, thru_r = after("Payoff good through", r"\d{2}-\d{2}-\d{2}")
    due_v, due_r = after("Total Amount Due")
    contract_v, contract_r = after("Contract Payment Amount")
    stmt = iso(stmt_v)
    m = re.search(r"Interest Paid In (\d{4}): (\$[\d,]+\.\d{2})", text)
    int_r = search_ref(page, 1, m.group(0))
    pay_r = search_ref(page, 1, "Payment $708.86")
    prin_r = search_ref(page, 1, "($680.19)")
    int2_r = search_ref(page, 1, "$28.67")
    account = {
        "key": "sfc_147482559",
        "lender": "Sheffield Financial",
        "name": {"value": "Installment loan", "ref": search_ref(page, 1, "INSTALLMENT LOAN STATEMENT")},
        "accountNumber": {"value": "14 748255 9", "ref": search_ref(page, 1, "14 748255 9")},
        "productHint": "installment_loan",
        "collateralHint": None,
        "terms": {"interestRate": {"value": "3.99%", "ref": search_ref(page, 1, "3.99%")}},
        "amounts": [
            {"field": "principal_balance", "label": "Current Principal Balance", "valueCents": cents(cur_v), "asOf": stmt, "dateSource": "statement_date", "ref": cur_r},
            {"field": "previous_principal_balance", "label": "Previous Principal Balance", "valueCents": cents(prev_v), "ref": prev_r},
            {"field": "payoff_amount", "label": "Payoff", "valueCents": cents(payoff_v), "asOf": iso(thru_v), "dateSource": "printed_with_amount", "ref": payoff_r},
            {"field": "amount_due", "label": "Total Amount Due", "valueCents": cents(due_v), "dueDate": "2024-01-25", "ref": due_r},
            {"field": "contract_payment", "label": "Contract Payment Amount", "valueCents": cents(contract_v), "ref": contract_r},
            {"field": "interest_paid_prior_year", "label": f"Interest Paid In {m.group(1)}", "valueCents": cents(m.group(2)), "ref": int_r},
        ],
        "schedule": [{"field": "next_payment", "label": "Payment Due", "dueDate": "2024-01-25", "amountCents": cents(due_v), "ref": search_ref(page, 1, "01-25-24")}],
        "history": {
            "coverageStart": None,
            "coverageEnd": stmt,
            "columns": "recent transactions since the previous statement",
            "openingBalanceCents": cents(prev_v),
            "rows": [{
                "date": "2023-12-20",
                "description": "Payment $708.86 - Thank You",
                "amountKind": "money",
                "amountCents": -70886,
                "balanceCents": cents(cur_v),
                "ref": {"page": 1, "bbox": [pay_r["bbox"][0] - 60, pay_r["bbox"][1], int2_r["bbox"][2] + 60, int2_r["bbox"][3]]},
                "breakdown": [
                    {"label": "Applied to Principal", "component": "principal", "amountCents": -68019, "ref": prin_r},
                    {"label": "Applied to Interest", "component": "interest", "amountCents": -2867, "ref": int2_r},
                ],
            }],
        },
    }
    return {
        "docType": "loan_statement",
        "docTypeLabel": "Installment loan statement",
        "issuer": {"value": "Sheffield Financial", "ref": search_ref(page, 1, "Sheffield")},
        "parties": [{"name": "Marcus D Reeder", "role": "borrower", "ref": name_ref}],
        "documentDate": stmt,
        "notes": ["Two years before the most common start dates (Jan 1, 2025 / Jan 1, 2026)."],
        "pages": {"supplied": [1], "declaredTotal": None},
        "accounts": [account],
    }


def choice_bank(doc):
    p1 = doc[0]
    rs1, rs2 = rows(doc[0]), rows(doc[1])
    name = rs1[find_row(rs1, "Gerald P. Hensley")][0]
    page_lbl = search_ref(p1, 1, "1 of 5")
    t1 = p1.get_text()

    def summary(label):
        r = rs1[find_row(rs1, label)]
        return r

    beg = summary("Beginning Balance")
    end = summary("Ending Balance")
    dep = summary("Deposits / Misc Credits")
    wd = summary("Withdrawals / Misc Debits")
    beg_date = iso(beg[1]["t"] + "", 2000) if "/" in beg[1]["t"] else None

    def mdy(md, year=2025):
        parts = md.split("/")
        if len(parts) == 3:
            return iso(md)
        return f"{year:04d}-{int(parts[0]):02d}-{int(parts[1]):02d}"

    deposits = []
    i = find_row(rs1, "Deposits and Other Credits") + 2
    while i < len(rs1) and rs1[i][0]["t"] != "Checks":
        r = rs1[i]
        if not re.match(r"^\d{1,2}/\d{2}$", r[0]["t"]):
            # wrapped description line
            deposits[-1]["description"] += " " + " ".join(c["t"] for c in r)
            deposits[-1]["ref"] = {"page": 1, "bbox": box(*r, {"x0": deposits[-1]["ref"]["bbox"][0], "y0": deposits[-1]["ref"]["bbox"][1], "x1": deposits[-1]["ref"]["bbox"][2], "y1": deposits[-1]["ref"]["bbox"][3]})}
            i += 1
            continue
        amt_desc = " ".join(c["t"] for c in r[1:])
        m = re.match(r"([\d,]+\.\d{2})\s+(.*)", amt_desc)
        deposits.append({"date": mdy(r[0]["t"]), "amountCents": cents(m.group(1)), "description": m.group(2), "ref": ref(1, *r)})
        i += 1
    checks = []
    for page_no, rs in [(1, rs1), (2, rs2)]:
        for r in rs:
            line = " ".join(c["t"] for c in r)
            for m in re.finditer(r"(\d{1,2}/\d{2})\s+(\d{4})(\*?)\s+([\d,]+\.\d{2})", line):
                cells = [c for c in r if c["t"] in (m.group(1), m.group(2) + m.group(3), m.group(4)) or m.group(0).find(c["t"]) >= 0]
                checks.append({"date": mdy(m.group(1)), "checkNo": m.group(2), "gapBefore": bool(m.group(3)), "amountCents": cents(m.group(4)), "ref": ref(page_no, *cells) if cells else ref(page_no, *r)})
    debits = []
    i = find_row(rs2, "Debits and Other Withdrawals") + 2
    while i < len(rs2) and re.match(r"^\d{1,2}/\d{2}$", rs2[i][0]["t"]):
        r = rs2[i]
        amt_desc = " ".join(c["t"] for c in r[1:])
        m = re.match(r"([\d,]+\.\d{2})\s+(.*)", amt_desc)
        debits.append({"date": mdy(r[0]["t"]), "amountCents": cents(m.group(1)), "description": m.group(2), "ref": ref(2, *r)})
        i += 1
    daily = []
    i = find_row(rs2, "Daily Balance Summary") + 2
    while i < len(rs2):
        r = rs2[i]
        line = " ".join(c["t"] for c in r)
        found = list(re.finditer(r"(\d{1,2}/\d{2})\s+([\d,]+\.\d{2})", line))
        if not found:
            break
        for m in found:
            cells = [c for c in r if c["t"] in (m.group(1), m.group(2))]
            daily.append({"date": mdy(m.group(1)), "balanceCents": cents(m.group(2)), "ref": ref(2, *cells)})
        i += 1
    daily.sort(key=lambda d: d["date"])
    account = {
        "key": "choice_8172",
        "lender": "Choice Bank",
        "name": {"value": "CHOICE BASIC checking", "ref": search_ref(p1, 1, "C H O I C E B A S I C")},
        "accountNumber": {"value": "*******8172", "ref": search_ref(p1, 1, "*******8172")},
        "productHint": "deposit",
        "amounts": [
            {"field": "beginning_balance", "label": "Beginning Balance", "valueCents": cents(beg[-1]["t"]), "asOf": mdy(beg[1]["t"]), "dateSource": "printed_with_amount", "ref": ref(1, *beg)},
            {"field": "ending_balance", "label": "Ending Balance", "valueCents": cents(end[-1]["t"]), "asOf": mdy(end[1]["t"]), "dateSource": "printed_with_amount", "ref": ref(1, *end)},
        ],
        "summary": {
            "depositsCount": int(dep[1]["t"]), "depositsCents": cents(dep[-1]["t"]), "depositsRef": ref(1, *dep),
            "withdrawalsCount": int(wd[1]["t"]), "withdrawalsCents": cents(wd[-1]["t"]), "withdrawalsRef": ref(1, *wd),
        },
        "deposits": deposits,
        "checks": checks,
        "debits": debits,
        "dailyBalances": daily,
        "period": {"start": mdy(beg[1]["t"]), "end": mdy(end[1]["t"])},
    }
    return {
        "docType": "bank_statement",
        "docTypeLabel": "Checking account statement",
        "issuer": {"value": "Choice Bank", "ref": search_ref(p1, 1, "CHOICE BANK")},
        "parties": [{"name": "Gerald P. Hensley", "role": "account holder", "ref": ref(1, name)}],
        "documentDate": "2025-02-10",
        "notes": [],
        "pages": {"supplied": [1, 2], "declaredTotal": 5, "ref": page_lbl},
        "accounts": [account],
    }


DEP_COLS = [
    ("assetNo", 36.6, 72.7), ("description", 72.7, 154.5), ("dateAcquired", 154.5, 198.3), ("method", 198.3, 231.7),
    ("life", 231.7, 257.2), ("conv", 257.2, 286.7), ("line", 286.7, 312.9), ("cost", 312.9, 371.1),
    ("busPct", 371.1, 405.2), ("sec179", 405.2, 452.9), ("basisReduction", 452.9, 497.5), ("basis", 497.5, 549.2),
    ("begAccum", 549.2, 604.1), ("curSec179", 604.1, 651.9), ("curDeduction", 651.9, 699.7), ("endAccum", 699.7, 755.3),
]
MONEY_COLS = ["cost", "sec179", "basisReduction", "basis", "begAccum", "curSec179", "curDeduction", "endAccum"]


def dep_col(cell):
    xc = (cell["x0"] + cell["x1"]) / 2
    for name, a, b in DEP_COLS:
        if a <= xc < b:
            return name
    return None


def redwood_depreciation(doc):
    assets, subtotals, grand, activity = [], [], None, []
    section = None
    for page_no, page in enumerate(doc, start=1):
        rs = rows(page)
        for r in rs:
            t0 = r[0]["t"]
            if t0 in ("REAL ESTATE & LAND", "MACHINERY & EQUIPMENT", "TRANSPORTATION EQUIPMENT"):
                section = t0
                continue
            if re.match(r"^\d+$", t0) and r[0]["x0"] < 70 and len(r) > 3:
                rec = {"section": section, "ref": ref(page_no, *r)}
                for c in r:
                    col = dep_col(c)
                    if col is None:
                        continue
                    rec[col] = cents(c["t"]) if col in MONEY_COLS else c["t"]
                desc = rec["description"]
                rec["disposed"] = desc.startswith("(D)")
                rec["description"] = desc[3:] if rec["disposed"] else desc
                rec["assetNo"] = int(rec["assetNo"])
                rec["dateAcquired"] = iso(rec["dateAcquired"])
                for k in MONEY_COLS:
                    rec.setdefault(k, None)
                assets.append(rec)
            elif t0.startswith("* SCH F TOTAL") or t0.startswith("* GRAND TOTAL"):
                rec = {"label": t0.lstrip("* ").strip(), "section": section, "ref": ref(page_no, *r)}
                for c in r[1:]:
                    col = dep_col(c)
                    if col in MONEY_COLS:
                        rec[col] = cents(c["t"])
                for k in MONEY_COLS:
                    rec.setdefault(k, None)
                if t0.startswith("* GRAND"):
                    grand = rec
                else:
                    subtotals.append(rec)
    return {
        "docType": "depreciation_schedule",
        "docTypeLabel": "Tax depreciation schedule (Schedule F, 2024)",
        "issuer": {"value": "Tax preparer report (2024 Depreciation and Amortization Report)", "ref": search_ref(doc[0], 1, "2024 DEPRECIATION AND AMORTIZATION REPORT")},
        "parties": [{"name": "Redwood Bend Farm LLC", "role": "taxpayer", "ref": search_ref(doc[0], 1, "REDWOOD BEND FARM LLC")}],
        "documentDate": None,
        "taxYear": 2024,
        "periodEnd": "2024-12-31",
        "notes": ["'(D) - Asset disposed' legend appears in the footer of each page."],
        "pages": {"supplied": [1, 2, 3], "declaredTotal": None},
        "accounts": [],
        "assets": assets,
        "subtotals": subtotals,
        "grandTotal": grand,
    }


def york_valuation(doc):
    years = []
    for page_no, page in enumerate(doc, start=1):
        rs = rows(page)
        title = rs[find_row(rs, "PERSONAL PROPERTY TAX VALUATION REPORT")]
        year = int(re.search(r"TAX YEAR (\d{4})", " ".join(c["t"] for c in title)).group(1))
        items = []
        start = find_row(rs, "Description") + 1
        i = start
        while i < len(rs) and not rs[i][0]["t"].startswith("Total Valuation"):
            r = rs[i]
            if len(r) >= 7:
                items.append({
                    "description": r[0]["t"], "type": r[1]["t"], "year": int(r[2]["t"]), "units": int(r[3]["t"]),
                    "adjBasisCents": cents(r[4]["t"]), "recovery": r[5]["t"], "deprPct": r[6]["t"],
                    "taxValueCents": cents(r[7]["t"]), "ref": ref(page_no, *r),
                })
            i += 1
        total_row = rs[i]
        total = cents(total_row[-1]["t"].split()[-1] if total_row[-1]["t"].startswith("Total") else total_row[-1]["t"])
        adds = []
        j = find_row(rs, "+ Add", i) + 1
        while j < len(rs) and not rs[j][0]["t"].startswith("York County Assessor"):
            line = " ".join(c["t"] for c in rs[j]).strip()
            m = re.match(r"^(\?\s*)?(.*?)\s+\$?([\d,]+(?:\.\d{2})?)$", line)
            if m:
                adds.append({"text": line, "uncertain": bool(m.group(1)), "description": m.group(2).strip(), "amountCents": cents(m.group(3)), "handwritten": True, "ref": ref(page_no, *rs[j])})
            else:
                adds.append({"text": line, "uncertain": False, "description": line, "amountCents": None, "handwritten": True, "nonAsset": True, "ref": ref(page_no, *rs[j])})
            j += 1
        printed = re.search(r"Printed \w+, (\d+/\d+/\d{4})", page.get_text())
        years.append({"taxYear": year, "printed": iso(printed.group(1)), "items": items, "totalValuationCents": total, "totalRef": ref(page_no, *total_row), "handwrittenAdditions": adds, "page": page_no})
    return {
        "docType": "property_tax_valuation",
        "docTypeLabel": "County personal property tax valuation report",
        "issuer": {"value": "York County Assessor, NE", "ref": search_ref(doc[0], 1, "York County, NE")},
        "parties": [{"name": "Marcus Reeder", "role": "owner", "ref": search_ref(doc[0], 1, "REEDER/MARCUS")}],
        "documentDate": years[-1]["printed"],
        "notes": [
            "File is named 'Depreciation Schedule' but contains county property-tax valuation reports.",
            "Both pages are labeled 'Page 2' and cover different tax years (2023 and 2024).",
            "Handwritten '+ Add' lists include question marks and non-asset notes.",
        ],
        "pages": {"supplied": [1, 2], "declaredTotal": None},
        "accounts": [],
        "valuationYears": years,
    }


DOCS = [
    ("loan_statement_1", "Loan Statement 1.pdf", john_deere),
    ("statement_2", "Statement 2.pdf", first_state_bank),
    ("depreciation_schedule_2", "Depreciation Schedule 2.pdf", redwood_depreciation),
    ("loan_statement_2", "Loan Statement 2.pdf", agdirect),
    ("statement_1", "Statement 1.pdf", sheffield),
    ("statement_3", "Statement 3.pdf", choice_bank),
    ("depreciation_schedule_1", "Depreciation Schedule 1.pdf", york_valuation),
]


def main():
    os.makedirs(OUT_IMG, exist_ok=True)
    os.makedirs(os.path.dirname(OUT_JS), exist_ok=True)
    out = {}
    for doc_id, filename, parser in DOCS:
        path = os.path.join(SAMPLES, filename)
        doc = pymupdf.open(path)
        images = []
        for i, page in enumerate(doc, start=1):
            name = f"{doc_id}_p{i}.png"
            page.get_pixmap(dpi=RENDER_DPI).save(os.path.join(OUT_IMG, name))
            images.append("assets/docs/" + name)
        extraction = parser(doc)
        out[doc_id] = {
            "id": doc_id,
            "filename": filename,
            "sha256": sha256(path),
            "pageCount": len(doc),
            "pageSize": [round(doc[0].rect.width, 1), round(doc[0].rect.height, 1)],
            "pageImages": images,
            "pdf": "samples/" + filename,
            "extraction": dict(extraction, extractor="cached: tools/extract_samples.py (PyMuPDF)"),
        }
        print(f"{doc_id:26s} {extraction['docType']:24s} accounts={len(extraction.get('accounts', []))}", file=sys.stderr)
    body = json.dumps(out, indent=1)
    with open(OUT_JS, "w") as f:
        f.write("// Generated by tools/extract_samples.py - do not edit by hand.\n")
        f.write("// Cached extraction of the seven sample case documents, with page/bbox provenance.\n")
        f.write("(function (root) {\nconst SAMPLE_EXTRACTIONS = " + body + ";\n")
        f.write("root.SAMPLE_EXTRACTIONS = SAMPLE_EXTRACTIONS;\n")
        f.write("if (typeof module !== 'undefined') module.exports = SAMPLE_EXTRACTIONS;\n")
        f.write("})(typeof window !== 'undefined' ? window : globalThis);\n")
    print("wrote", OUT_JS, file=sys.stderr)


if __name__ == "__main__":
    main()
