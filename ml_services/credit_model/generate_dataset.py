"""
Intelli-Credit — Credit Risk Training Dataset Generator
Generates a realistic synthetic dataset of 5000 corporate credit applications.
Run: python generate_dataset.py
"""
import numpy as np
import pandas as pd
from pathlib import Path

np.random.seed(42)
N = 5000

# ── Feature Simulation ─────────────────────────────────────────────────────────

# Debt-to-Assets ratio: healthy firms < 0.5, stressed > 0.7
debt_to_assets = np.clip(np.random.beta(3, 5, N) + np.random.normal(0, 0.05, N), 0.05, 0.98)

# Profit margin: healthy > 10%, stressed can go negative
profit_margin = np.clip(np.random.normal(0.10, 0.12, N), -0.30, 0.45)

# Revenue growth YoY
revenue_growth = np.clip(np.random.normal(0.06, 0.18, N), -0.50, 0.80)

# Litigation count (Poisson distributed, higher for stressed firms)
litigation_count_base = np.random.poisson(1.5, N)

# Sector risk score (0-100)
sector_risk_score = np.random.choice(
    [25, 30, 35, 45, 48, 55, 58, 62, 68, 72],
    p=[0.08, 0.10, 0.10, 0.10, 0.12, 0.12, 0.10, 0.12, 0.08, 0.08],
    size=N
) + np.random.normal(0, 3, N)
sector_risk_score = np.clip(sector_risk_score, 10, 95)

# Cash flow ratio (EBITDA / Total Debt): >1 is healthy
cash_flow_ratio = np.clip(np.random.beta(4, 3, N) * 2 + np.random.normal(0, 0.1, N), 0.05, 3.5)

# EBITDA margin
ebitda_margin = np.clip(np.random.beta(3, 7, N) + np.random.normal(0, 0.03, N), 0.0, 0.45)

# Negative news count
negative_news_count = np.random.poisson(3, N)

# Promoter risk score (0-100)
promoter_risk_score = np.clip(
    30 + litigation_count_base * 6 + np.random.normal(0, 8, N),
    5, 95
)

# ── Label Generation (Default = 1 if high risk) ───────────────────────────────

raw_risk = (
    debt_to_assets        * 28 +
    np.maximum(0, -profit_margin) * 20 +
    np.maximum(0, -revenue_growth) * 18 +
    litigation_count_base * 5 +
    sector_risk_score     * 0.22 +
    (1 / np.maximum(cash_flow_ratio, 0.1)) * 8 +
    (0.25 - ebitda_margin) * 20 +
    negative_news_count   * 2 +
    promoter_risk_score   * 0.12
)

# Add noise
raw_risk += np.random.normal(0, 3, N)
threshold = np.percentile(raw_risk, 65)
default = (raw_risk > threshold).astype(int)

# ── Build DataFrame ────────────────────────────────────────────────────────────

df = pd.DataFrame({
    "debt_to_assets":      np.round(debt_to_assets, 4),
    "profit_margin":       np.round(profit_margin, 4),
    "revenue_growth":      np.round(revenue_growth, 4),
    "litigation_count":    litigation_count_base.astype(int),
    "sector_risk_score":   np.round(sector_risk_score, 1),
    "cash_flow_ratio":     np.round(cash_flow_ratio, 4),
    "ebitda_margin":       np.round(ebitda_margin, 4),
    "negative_news_count": negative_news_count.astype(int),
    "promoter_risk_score": np.round(promoter_risk_score, 1),
    "default":             default,
})

# Add sector labels
sectors = [
    "Infrastructure & Construction", "Real Estate", "Power & Energy",
    "IT & Technology", "FMCG", "Pharmaceuticals",
    "Banking & Finance", "Metals & Mining", "Textiles", "Automotive"
]
sector_idx = np.searchsorted(
    [28, 33, 38, 46, 50, 57, 61, 66, 70, 100],
    df["sector_risk_score"].values
)
sector_idx = np.clip(sector_idx, 0, len(sectors) - 1)
df["sector"] = [sectors[i] for i in sector_idx]

out_path = Path(__file__).parent / "data" / "credit_training_data.csv"
df.to_csv(out_path, index=False)
print(f"✅ Dataset saved: {out_path}")
print(f"   Rows: {len(df)}, Default rate: {df['default'].mean():.1%}")
print(f"\nFeature summary:")
print(df.describe().round(3))
