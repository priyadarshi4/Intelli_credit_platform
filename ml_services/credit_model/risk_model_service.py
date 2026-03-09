import os, json, logging, joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel
from typing import Optional, List
from sklearn.preprocessing import StandardScaler
import xgboost as xgb

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
app = FastAPI(title="Intelli-Credit Risk Scoring Service")

MODEL_PATH = "models/credit_model.json"
SCALER_PATH = "models/scaler.pkl"

FEATURE_NAMES = [
    "debt_to_assets", "profit_margin", "revenue_growth",
    "litigation_count", "sector_risk_score", "cash_flow_ratio",
    "ebitda_margin", "negative_news_count", "promoter_risk_score",
]

# Train model on startup if not exists
def train_default_model():
    """Train XGBoost on synthetic data."""
    os.makedirs("models", exist_ok=True)
    np.random.seed(42)
    n = 5000

    X = pd.DataFrame({
        "debt_to_assets":      np.clip(np.random.beta(3, 5, n) + np.random.normal(0, 0.05, n), 0.05, 0.98),
        "profit_margin":       np.clip(np.random.normal(0.10, 0.12, n), -0.30, 0.45),
        "revenue_growth":      np.clip(np.random.normal(0.06, 0.18, n), -0.50, 0.80),
        "litigation_count":    np.random.poisson(1.5, n),
        "sector_risk_score":   np.clip(np.random.normal(50, 18, n), 10, 95),
        "cash_flow_ratio":     np.clip(np.random.beta(4, 3, n) * 2, 0.05, 3.5),
        "ebitda_margin":       np.clip(np.random.beta(3, 7, n), 0.0, 0.45),
        "negative_news_count": np.random.poisson(3, n),
        "promoter_risk_score": np.clip(30 + np.random.poisson(1.5, n) * 6 + np.random.normal(0, 8, n), 5, 95),
    })

    # Synthetic default labels
    raw_risk = (
        X.debt_to_assets        * 28 +
        np.maximum(0, -X.profit_margin) * 20 +
        np.maximum(0, -X.revenue_growth) * 18 +
        X.litigation_count      * 5 +
        X.sector_risk_score     * 0.22 +
        (1 / np.maximum(X.cash_flow_ratio, 0.1)) * 8 +
        (0.25 - X.ebitda_margin) * 20 +
        X.negative_news_count   * 2 +
        X.promoter_risk_score   * 0.12
    )
    y = (raw_risk > raw_risk.quantile(0.50)).astype(int)

    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)
    
    model = xgb.XGBClassifier(
        n_estimators=200, max_depth=5, learning_rate=0.05,
        subsample=0.8, colsample_bytree=0.8, random_state=42,
        eval_metric="logloss", verbosity=0,
    )
    model.fit(X_scaled, y)
    
    model.save_model(MODEL_PATH)
    joblib.dump(scaler, SCALER_PATH)
    logger.info("Model trained and saved")
    return model, scaler

# Load or train model
model, scaler = None, None

# Force retrain by removing stale model files
import glob
for f in glob.glob("models/credit_model*") + glob.glob("models/scaler*"):
    try: os.remove(f)
    except: pass

@app.on_event("startup")
async def startup():
    global model, scaler
    try:
        if os.path.exists(MODEL_PATH) and os.path.exists(SCALER_PATH):
            model = xgb.XGBClassifier()
            model.load_model(MODEL_PATH)
            scaler = joblib.load(SCALER_PATH)
            logger.info("Model loaded from disk")
        else:
            model, scaler = train_default_model()
    except Exception as e:
        logger.error(f"Model load error: {e}")
        model, scaler = train_default_model()

class ScoreRequest(BaseModel):
    debt_to_assets:      float = 0.5
    profit_margin:       float = 0.1
    revenue_growth:      float = 0.0
    litigation_count:    int   = 0
    sector_risk_score:   float = 50.0
    cash_flow_ratio:     float = 0.5
    ebitda_margin:       float = 0.15
    negative_news_count: int   = 0
    promoter_risk_score: Optional[float] = 50.0
    gst_mismatch:        Optional[float] = 0.0

def get_risk_band(score: int) -> str:
    if score < 25: return "LOW"
    if score < 45: return "MEDIUM-LOW"
    if score < 60: return "MEDIUM-HIGH"
    if score < 75: return "HIGH"
    return "VERY HIGH"

@app.get("/health")
def health():
    return {"status": "ok", "service": "risk-model", "model_loaded": model is not None}

@app.post("/score")
async def score_company(req: ScoreRequest):
    if model is None:
        return {"risk_score": 50, "default_probability": 0.10, "risk_band": "MEDIUM-LOW", "feature_importance": []}
    
    features = np.array([[
        req.debt_to_assets, req.profit_margin, req.revenue_growth,
        float(req.litigation_count), req.sector_risk_score,
        req.cash_flow_ratio, req.ebitda_margin, float(req.negative_news_count),
        float(req.promoter_risk_score or 50.0),
    ]])
    
    try:
        features_scaled = scaler.transform(features)
        prob = float(model.predict_proba(features_scaled)[0][1])
        # Scale: prob=0 → score~5, prob=0.5 → score~50, prob=1 → score~95
        risk_score = min(99, max(1, int(prob * 95) +
            min(8, req.litigation_count) +
            min(4, int(req.negative_news_count * 0.3))))

        # Feature importance from model
        importances = model.feature_importances_
        feature_importance = [
            {"name": FEATURE_NAMES[i], "importance": round(float(importances[i]), 4),
             "value": round(float(features[0][i]), 4),
             "direction": "negative" if (
                 (FEATURE_NAMES[i] in ["debt_to_assets","litigation_count","sector_risk_score","negative_news_count","promoter_risk_score"] and features[0][i] > [0.4,2,55,5,50][['debt_to_assets','litigation_count','sector_risk_score','negative_news_count','promoter_risk_score'].index(FEATURE_NAMES[i]) if FEATURE_NAMES[i] in ['debt_to_assets','litigation_count','sector_risk_score','negative_news_count','promoter_risk_score'] else 0]) or
                 (FEATURE_NAMES[i] in ["profit_margin","revenue_growth","cash_flow_ratio","ebitda_margin"] and features[0][i] < 0.05)
             ) else "positive"}
            for i in range(len(FEATURE_NAMES))
        ]
        feature_importance.sort(key=lambda x: x["importance"], reverse=True)

        return {
            "risk_score": risk_score,
            "default_probability": round(prob, 4),
            "risk_band": get_risk_band(risk_score),
            "feature_importance": feature_importance,
        }
    except Exception as e:
        logger.error(f"Scoring error: {e}")
        return {"risk_score": 50, "default_probability": 0.10, "risk_band": "MEDIUM", "feature_importance": [], "error": str(e)}

@app.post("/batch-score")
async def batch_score(requests: List[ScoreRequest]):
    return [await score_company(r) for r in requests]

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8012)
