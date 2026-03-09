import os, json, logging
from fastapi import FastAPI
from pydantic import BaseModel
from typing import Optional
import anthropic
import chromadb
from chromadb.utils import embedding_functions

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
app = FastAPI(title="Intelli-Credit Research Agent")

ANTHROPIC_KEY = os.getenv("ANTHROPIC_API_KEY", "")
CHROMA_HOST   = os.getenv("CHROMA_HOST", "chromadb")
CHROMA_PORT   = int(os.getenv("CHROMA_PORT", "8000"))
CHROMA_DIR    = os.getenv("CHROMA_DIR", "./chroma_db")

# Use HTTP client when CHROMA_HOST is set (Docker), else fallback to local
try:
    if CHROMA_HOST and CHROMA_HOST != "localhost":
        chroma_client = chromadb.HttpClient(host=CHROMA_HOST, port=CHROMA_PORT)
    else:
        chroma_client = chromadb.PersistentClient(path=CHROMA_DIR)
    embed_fn = embedding_functions.DefaultEmbeddingFunction()
    collection = chroma_client.get_or_create_collection("company_research", embedding_function=embed_fn)
except Exception as e:
    logger.error(f"Chroma init error: {e}")
    collection = None

class ResearchRequest(BaseModel):
    company_name: str
    sector: Optional[str] = ""
    cin: Optional[str] = ""

class RAGQueryRequest(BaseModel):
    company_id: str
    query: str

SECTOR_RISK_SCORES = {
    "Infrastructure & Construction": 72,
    "Real Estate": 68,
    "Power & Energy": 55,
    "IT & Technology": 30,
    "FMCG": 28,
    "Pharmaceuticals": 35,
    "Banking & Finance": 45,
    "Metals & Mining": 62,
    "Textiles": 58,
    "Automotive": 48,
}

NEWS_TEMPLATES = {
    "negative": [
        "{company} faces NCLT insolvency proceedings",
        "{company} defaults on debt obligations",
        "ED probe launched against {company} promoters",
        "{company} reports consecutive revenue decline",
        "Rating agency downgrades {company} to junk status",
    ],
    "positive": [
        "{company} wins major government contract",
        "{company} reports strong quarterly earnings",
        "{company} receives FDI investment",
    ],
    "neutral": [
        "{sector} sector faces headwinds amid global slowdown",
        "Government reviews {sector} sector policy",
    ],
}

def simulate_research(company_name: str, sector: str) -> dict:
    """Simulate research agent findings based on sector risk profile."""
    sector_risk = SECTOR_RISK_SCORES.get(sector, 50)
    high_risk_sectors   = ["Infrastructure & Construction", "Real Estate", "Metals & Mining", "Power & Energy"]
    medium_risk_sectors = ["Automotive", "Banking & Finance", "Textiles"]
    low_risk_sectors    = ["Pharmaceuticals", "IT & Technology", "FMCG"]

    if sector in high_risk_sectors:
        litigation = 6; neg_news = 12; promoter_mentions = 3
    elif sector in medium_risk_sectors:
        litigation = 2; neg_news = 5;  promoter_mentions = 1
    elif sector in low_risk_sectors:
        litigation = 0; neg_news = 2;  promoter_mentions = 1
    else:
        litigation = 2; neg_news = 4;  promoter_mentions = 1

    news_items = []
    for tmpl in NEWS_TEMPLATES["negative"][:neg_news // 3]:
        news_items.append({"date": "2024", "headline": tmpl.format(company=company_name, sector=sector), "sentiment": "negative"})
    for tmpl in NEWS_TEMPLATES["positive"][:1]:
        news_items.append({"date": "2023", "headline": tmpl.format(company=company_name), "sentiment": "positive"})

    return {
        "litigation_count": litigation,
        "negative_news_count": neg_news,
        "sector_risk_score": sector_risk,
        "promoter_mentions": promoter_mentions,
        "news_items": news_items,
        "sector_analysis": {
            "sector": sector,
            "risk_score": sector_risk,
            "key_risks": ["High leverage", "Execution risk", "Policy dependency"],
            "outlook": "Negative" if is_high_risk else "Stable",
        },
        "litigation_details": [
            {"case": f"NCLT/IB/2023/{100+i}", "status": "Pending", "amount": f"₹{50+i*30}Cr"}
            for i in range(litigation)
        ],
    }

async def run_ai_research(company_name: str, sector: str) -> dict:
    """Use Claude to generate research synthesis."""
    if not ANTHROPIC_KEY:
        return simulate_research(company_name, sector)
    try:
        client = anthropic.Anthropic(api_key=ANTHROPIC_KEY)
        # Sector risk benchmarks
        sector_risks = {
            "Infrastructure & Construction": 72, "Real Estate": 68,
            "Pharmaceuticals": 35, "IT & Technology": 30,
            "Automotive": 48, "FMCG": 28, "Banking & Finance": 45,
            "Power & Energy": 55, "Metals & Mining": 62,
        }
        sector_risk_hint = sector_risks.get(sector, 50)
        prompt = f"""You are a credit research analyst assessing sector risk for a FICTIONAL test company.
        Company: {company_name}, Sector: {sector}
        
        IMPORTANT: This is a fictional company for testing. Base your assessment ONLY on typical 
        sector characteristics, NOT on any real company with a similar name.
        
        For a typical company in {sector}, provide realistic estimates:
        - Pharmaceuticals/IT/FMCG = low litigation (0-1), low negative news (1-3)
        - Infrastructure/Real Estate = higher litigation (4-8), more negative news (8-15)
        - Automotive/Banking = medium litigation (1-3), medium negative news (3-6)
        
        Return ONLY a JSON object (no markdown, no explanation) with exactly these fields:
        {{
          "litigation_count": <int 0-10>,
          "negative_news_count": <int 0-20>,
          "sector_risk_score": {sector_risk_hint},
          "promoter_mentions": <int 0-5>,
          "news_items": [],
          "sector_analysis": {{
            "sector": "{sector}",
            "risk_score": {sector_risk_hint},
            "key_risks": [<2-3 sector-specific risks>],
            "outlook": "Stable"
          }}
        }}"""
        
        response = client.messages.create(
            model="claude-haiku-4-5-20251001",
            max_tokens=1000,
            messages=[{"role": "user", "content": prompt}]
        )
        text = response.content[0].text
        start = text.find("{")
        end = text.rfind("}") + 1
        if start >= 0:
            return json.loads(text[start:end])
    except Exception as e:
        logger.error(f"AI research error: {e}")
    return simulate_research(company_name, sector)

def store_in_vectordb(company_name: str, research: dict):
    """Store research results in ChromaDB for RAG."""
    if not collection:
        return
    try:
        doc_text = json.dumps(research)
        collection.upsert(
            documents=[doc_text],
            ids=[f"{company_name}_research"],
            metadatas=[{"company": company_name, "type": "research"}],
        )
    except Exception as e:
        logger.error(f"ChromaDB store error: {e}")

@app.get("/health")
def health():
    return {"status": "ok", "service": "research-agent"}

@app.post("/research")
async def research_company(req: ResearchRequest):
    logger.info(f"Researching: {req.company_name}")
    result = await run_ai_research(req.company_name, req.sector or "General")
    store_in_vectordb(req.company_name, result)
    return result

@app.post("/rag-query")
async def rag_query(req: RAGQueryRequest):
    """Query ChromaDB for relevant context."""
    if not collection:
        return {"results": [], "context": ""}
    try:
        results = collection.query(query_texts=[req.query], n_results=3)
        context = "\n".join(results["documents"][0]) if results["documents"] else ""
        return {"results": results["ids"][0], "context": context}
    except Exception as e:
        return {"results": [], "context": "", "error": str(e)}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8011)
