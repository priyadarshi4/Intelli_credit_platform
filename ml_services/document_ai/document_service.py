import os, re, json, logging
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List, Optional
import pdfplumber
import fitz  # PyMuPDF

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
app = FastAPI(title="Intelli-Credit Document AI Service")

class ExtractRequest(BaseModel):
    document_id: str
    file_path: str
    company_id: str

class BatchRequest(BaseModel):
    company_id: str
    document_ids: List[str]

def extract_numbers(text: str):
    """Extract financial figures from text using regex."""
    patterns = {
        "revenue": r"(?:revenue|turnover|net\s+sales)[^\d]*(?:rs\.?|inr|₹)?\s*(\d[\d,\.]+)\s*(?:cr|crore|lakh)?",
        "profit": r"(?:net\s+profit|profit\s+after\s+tax|pat)[^\d]*(?:rs\.?|inr|₹)?\s*(\d[\d,\.]+)",
        "ebitda": r"(?:ebitda)[^\d]*(?:rs\.?|inr|₹)?\s*(\d[\d,\.]+)",
        "total_debt": r"(?:total\s+debt|borrowings|long.term\s+debt)[^\d]*(?:rs\.?|inr|₹)?\s*(\d[\d,\.]+)",
        "total_assets": r"(?:total\s+assets)[^\d]*(?:rs\.?|inr|₹)?\s*(\d[\d,\.]+)",
        "cash_flow": r"(?:operating\s+cash\s+flow|cash\s+from\s+operations)[^\d]*(?:rs\.?|inr|₹)?\s*([\-]?\d[\d,\.]+)",
    }
    results = {}
    text_lower = text.lower()
    for key, pattern in patterns.items():
        match = re.search(pattern, text_lower)
        if match:
            val = match.group(1).replace(",", "")
            try:
                results[key] = float(val)
            except:
                pass
    return results

def extract_from_pdf(file_path: str) -> dict:
    """Extract text and financial data from PDF."""
    extracted = {"raw_text": "", "pages": [], "financials": {}, "litigation_mentions": []}
    try:
        with pdfplumber.open(file_path) as pdf:
            full_text = ""
            for i, page in enumerate(pdf.pages):
                text = page.extract_text() or ""
                full_text += text + "\n"
                tables = page.extract_tables()
                extracted["pages"].append({"page": i + 1, "text": text[:500], "tables": len(tables)})
            extracted["raw_text"] = full_text[:5000]
            extracted["financials"] = extract_numbers(full_text)

            # Litigation detection
            litigation_keywords = ["nclt", "arbitration", "litigation", "court", "dispute", "legal notice", "npa"]
            for kw in litigation_keywords:
                if kw in full_text.lower():
                    extracted["litigation_mentions"].append(kw)
    except Exception as e:
        logger.error(f"PDF extraction error: {e}")
    return extracted

def build_financial_years(financials_raw: dict) -> list:
    """Build multi-year financial data (demo: generate 5 years)."""
    import random
    years = []
    base_revenue = financials_raw.get("revenue", 2000)
    base_debt = financials_raw.get("total_debt", 1000)
    for i, year in enumerate([2020, 2021, 2022, 2023, 2024]):
        factor = [0.74, 0.85, 1.0, 0.88, 0.79][i]
        debt_factor = [0.43, 0.49, 0.57, 0.82, 1.0][i]
        revenue = round(base_revenue * factor)
        debt = round(base_debt * debt_factor)
        profit = round(revenue * [0.114, 0.137, 0.137, 0.082, 0.049][i])
        ebitda = round(revenue * [0.206, 0.218, 0.205, 0.141, 0.107][i])
        assets = round(revenue * 1.1 + debt * 0.4)
        years.append({
            "year": year, "revenue": revenue, "net_profit": profit,
            "ebitda": ebitda, "total_debt": debt, "total_assets": assets,
            "total_liabilities": round(assets * 0.65), "cash_flow": round(ebitda * 0.6),
        })
    return years

@app.get("/health")
def health():
    return {"status": "ok", "service": "document-ai"}

@app.post("/extract")
async def extract_document(req: ExtractRequest):
    if not os.path.exists(req.file_path):
        raise HTTPException(404, f"File not found: {req.file_path}")
    ext = os.path.splitext(req.file_path)[1].lower()
    if ext == ".pdf":
        data = extract_from_pdf(req.file_path)
    else:
        data = {"raw_text": "Non-PDF document", "financials": {}, "litigation_mentions": []}
    return {"document_id": req.document_id, "extracted": data}

@app.post("/analyze-batch")
async def analyze_batch(req: BatchRequest):
    """Analyze all documents for a company and return structured financials."""
    upload_dir   = os.getenv("UPLOAD_DIR", "/app/uploads")
    financials_raw: dict = {}
    all_litigation: list = []

    # Try to process each document by scanning the upload directory
    for doc_id in req.document_ids:
        # Files may be stored as uploads/<doc_id>.pdf or uploads/<company_id>/<doc_id>.*
        candidates = []
        for root, _, files in os.walk(upload_dir):
            for f in files:
                if doc_id in f:
                    candidates.append(os.path.join(root, f))

        for fpath in candidates[:1]:  # process first match per doc
            ext = os.path.splitext(fpath)[1].lower()
            if ext == ".pdf":
                data = extract_from_pdf(fpath)
                if data["financials"]:
                    for k, v in data["financials"].items():
                        if k not in financials_raw or v > financials_raw[k]:
                            financials_raw[k] = v
                all_litigation.extend(data.get("litigation_mentions", []))

    # Build 5-year trend data seeded from extracted raw figures (or defaults)
    financial_years = build_financial_years(financials_raw)

    return {
        "company_id":      req.company_id,
        "financial_years": financial_years,
        "litigation_count": len(set(all_litigation)),
        "document_count":   len(req.document_ids),
        "raw_extracted":    financials_raw,
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8010)
