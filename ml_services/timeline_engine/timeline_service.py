import logging
import numpy as np
from fastapi import FastAPI
from pydantic import BaseModel
from typing import List, Optional

logging.basicConfig(level=logging.INFO)
app = FastAPI(title="Intelli-Credit Early Warning System")

class FinancialYear(BaseModel):
    year: int
    revenue: float
    net_profit: float
    ebitda: float
    total_debt: float
    total_assets: float
    cash_flow: Optional[float] = 0

class TimelineRequest(BaseModel):
    company_id: str
    financials: List[FinancialYear]
    litigation_count: int = 0
    negative_news_count: int = 0
    sector_risk_score: float = 50

def compute_signal(fy, prev, meta):
    signals = []
    score = 0
    if prev:
        rd = (fy.revenue - prev.revenue) / max(prev.revenue, 1)
        if rd < -0.05:
            signals.append(f"Revenue declined {abs(rd)*100:.1f}%")
            score += abs(rd) * 60
        dd = (fy.total_debt - prev.total_debt) / max(prev.total_debt, 1)
        if dd > 0.15:
            signals.append(f"Debt grew {dd*100:.1f}%")
            score += dd * 40
    em = fy.ebitda / max(fy.revenue, 1)
    if em < 0.10:
        signals.append(f"EBITDA margin compressed to {em*100:.1f}%")
        score += 20
    dta = fy.total_debt / max(fy.total_assets, 1)
    if dta > 0.60:
        signals.append(f"D/A ratio elevated at {dta:.2f}x")
        score += (dta - 0.6) * 50
    score += meta.get("litigation_count", 0) * 3 + meta.get("negative_news_count", 0) * 1.5
    score = min(99, max(1, int(score)))
    type_ = "critical" if score >= 75 else "negative" if score >= 55 else "warning" if score >= 35 else "positive"
    return {"year": fy.year, "signal_score": score, "event_type": type_, "signals": signals, "metrics": {"revenue": fy.revenue, "debt": fy.total_debt, "ebitda_margin": round(fy.ebitda/max(fy.revenue,1)*100,1), "dta_ratio": round(fy.total_debt/max(fy.total_assets,1),2)}}

@app.get("/health")
def health():
    return {"status": "ok", "service": "timeline-engine"}

@app.post("/analyze")
async def analyze_timeline(req: TimelineRequest):
    meta = {"litigation_count": req.litigation_count, "negative_news_count": req.negative_news_count}
    sorted_fy = sorted(req.financials, key=lambda x: x.year)
    timeline = [compute_signal(fy, sorted_fy[i-1] if i > 0 else None, meta) for i, fy in enumerate(sorted_fy)]
    scores = [p["signal_score"] for p in timeline]
    # Use linear regression over all years to determine true trend direction
    if len(scores) >= 3:
        n = len(scores)
        xs = list(range(n))
        mean_x = sum(xs) / n
        mean_y = sum(scores) / n
        num   = sum((xs[i] - mean_x) * (scores[i] - mean_y) for i in range(n))
        denom = sum((xs[i] - mean_x) ** 2 for i in range(n))
        slope = num / denom if denom else 0
        trend = "deteriorating" if slope > 1.5 else "improving" if slope < -1.5 else "stable"
    elif len(scores) == 2:
        trend = "deteriorating" if scores[-1] > scores[-2] else "improving"
    else:
        trend = "stable"
    warnings = timeline[-1]["signals"] if timeline and timeline[-1]["signal_score"] > 60 else []
    return {"company_id": req.company_id, "timeline": timeline, "trend": trend, "current_signal": timeline[-1]["signal_score"] if timeline else 0, "active_warnings": warnings}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8013)
