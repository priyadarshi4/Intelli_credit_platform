# 🏦 Intelli-Credit — AI Corporate Credit Underwriting Platform

A production-ready full-stack platform for AI-powered corporate credit underwriting.

## Architecture

```
Frontend (React + Vite :3000)
        ↓
Node.js API Gateway (:4000)
        ↓
┌───────────────┬──────────────┬────────────────┐
Document AI     Research AI    Credit ML Model
(:8001)         (:8002)        (:8003)
        ↓
Timeline Engine (:8004) | CAM Generator (:8005)
        ↓
PostgreSQL | Neo4j | Redis | ChromaDB
```

## Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js 20+ (for local dev)
- Python 3.11+ (for local ML dev)
- An Anthropic API key

### 1. Clone & Configure

```bash
git clone <repo>
cd intelli-credit
cp .env.example .env
# Edit .env and add your ANTHROPIC_API_KEY
```

### 2. Start with Docker Compose (Recommended)

```bash
docker compose up --build
```

Services will start:
- Frontend: http://localhost:3000
- Backend API: http://localhost:4000
- Neo4j Browser: http://localhost:7474 (neo4j / ic_neo4j_2024)
- Document AI: http://localhost:8001
- Research Agent: http://localhost:8002
- Risk Model: http://localhost:8003
- Timeline Engine: http://localhost:8004
- CAM Generator: http://localhost:8005

### 3. Local Development (No Docker)

#### Start Infrastructure
```bash
# PostgreSQL
docker run -d -p 5432:5432 -e POSTGRES_USER=intellicredit -e POSTGRES_PASSWORD=ic_secret_2024 -e POSTGRES_DB=intellicredit postgres:15

# Redis
docker run -d -p 6379:6379 redis:7-alpine

# Neo4j
docker run -d -p 7474:7474 -p 7687:7687 -e NEO4J_AUTH=neo4j/ic_neo4j_2024 neo4j:5-community
```

#### Backend
```bash
cd backend
cp .env.example .env  # Edit with your values
npm install
npm run dev           # API on :4000
node workers/analysisWorker.js  # Start worker (separate terminal)
```

#### ML Services
```bash
# Run each in its own terminal
cd ml_services/document_ai && pip install -r requirements.txt && uvicorn document_service:app --port 8001 --reload
cd ml_services/research_agent && pip install -r requirements.txt && uvicorn research_service:app --port 8002 --reload
cd ml_services/credit_model && pip install -r requirements.txt && uvicorn risk_model_service:app --port 8003 --reload
cd ml_services/timeline_engine && pip install -r requirements.txt && uvicorn timeline_service:app --port 8004 --reload
cd ml_services/cam_generator && pip install -r requirements.txt && uvicorn cam_service:app --port 8005 --reload
```

#### Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev   # http://localhost:3000
```

## Usage Flow

1. **Dashboard** → Enter company name, upload financial documents (PDF/DOCX), click "Run Full Analysis"
2. System automatically:
   - Extracts financial data from uploaded documents
   - Runs research agent (news, litigation, sector analysis)
   - Builds corporate relationship graph in Neo4j
   - Scores credit risk using XGBoost ML model
   - Generates recommendation using Five Cs framework
3. **Risk Analysis** tab → View risk gauge, feature importance, Five Cs radar, financials chart
4. **Risk Timeline** → Early warning signal evolution over time
5. **Corporate Graph** → Interactive relationship visualization
6. **CAM Report** → Generate and download PDF/DOCX credit appraisal memo
7. **✦ Copilot** → Chat with AI about the credit application (powered by Claude)

## API Endpoints

```
POST /api/companies               Create company
GET  /api/companies               List companies
GET  /api/companies/:id/summary   Full company summary
POST /api/documents/upload/:id    Upload documents
POST /api/analysis/start/:id      Start analysis pipeline
GET  /api/analysis/status/:jobId  Poll job status
GET  /api/risk/:id                Get risk report
GET  /api/risk/:id/timeline       Get risk timeline
POST /api/cam/generate/:id        Generate CAM report
GET  /api/cam/download/:id/pdf    Download PDF
GET  /api/cam/download/:id/docx   Download DOCX
POST /api/copilot/chat/:id        Chat with AI copilot
POST /api/graph/build/:id         Build Neo4j graph
GET  /api/graph/:id               Get graph data
```

## Environment Variables

See `.env.example` for all configuration options.

Key variables:
- `ANTHROPIC_API_KEY` — Required for AI Copilot and Research Agent
- `DATABASE_URL` — PostgreSQL connection string
- `NEO4J_URI` — Neo4j bolt URI
- `REDIS_URL` — Redis connection URL

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, TailwindCSS, Recharts, React Query |
| API Gateway | Node.js, Express, BullMQ |
| Document AI | FastAPI, pdfplumber, PyMuPDF, Tesseract |
| Research Agent | FastAPI, Anthropic Claude, ChromaDB |
| Credit Model | FastAPI, XGBoost, scikit-learn, SHAP |
| Timeline Engine | FastAPI, NumPy, Pandas |
| CAM Generator | FastAPI, ReportLab, python-docx |
| Database | PostgreSQL 15 |
| Graph DB | Neo4j 5 + GDS plugin |
| Queue | Redis + BullMQ |
| AI | Anthropic Claude (Copilot + Research) |

## License
MIT
