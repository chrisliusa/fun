# Hey Nouri CoS exercise: capacity & cost teardown

Objective from the brief: deliver as much high-quality care as possible per dollar of clinician spend.

## Headline metrics

| Metric | Today | 90-day target | What it is |
|---|---|---|---|
| **Care per Dollar (CPD)** | 65.8¢ | ~80¢ | Care delivered (session + messaging hours at contracted rates) per $1 of clinician pay |
| slash line FILL / SHOW / RATE | .830 / .851 / .932 | .960 / .869 / .960 | CPD = FILL × SHOW × RATE, one factor per leak |
| **Quality Start rate (QS%)** | 36% | ~56% | First RD session delivered ≤ 8 days after first MD booking |
| **Show-Rate Lift (SRL)** | spread ±7.5 pts | — | RD attendance above expected for the same tenure / time slot / month |

## Files

- `analysis.py`: recomputes every number from the raw workbook (`data/`, not committed) and writes `output/metrics.json` and `output/tables/*.csv`
- `build_model.py`: builds `output/HeyNouri_Capacity_Model.xlsx` (live formulas driven from the Inputs tab)
- `build_page.py` + `page_template.html`: build `output/nouri_capacity_teardown.html` (the write-up)

```
python analysis.py path/to/HeyNouri_CoS_Exercise_Data.xlsx
python build_model.py
python build_page.py
```

Pay rates in the brief are unspecified; $45/hr RD and $120/hr MD contracted (hourly × 1.2) are placeholders you can change on the Inputs tab.
