import os
import logging
import json
from fastapi import FastAPI
from pydantic import BaseModel
from typing import List, Optional, Any
from neo4j import GraphDatabase

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
app = FastAPI(title="Intelli-Credit Corporate Graph Engine")

NEO4J_URI  = os.getenv("NEO4J_URI",      "bolt://localhost:7687")
NEO4J_USER = os.getenv("NEO4J_USER",     "neo4j")
NEO4J_PASS = os.getenv("NEO4J_PASSWORD", "neo4jpassword")

driver = None

def get_driver():
    global driver
    if driver is None:
        try:
            driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USER, NEO4J_PASS))
            driver.verify_connectivity()
            logger.info("Neo4j connected")
        except Exception as e:
            logger.warning(f"Neo4j unavailable: {e}")
            driver = None
    return driver

# ── Pydantic Models ───────────────────────────────────────────────────────────

class GraphRequest(BaseModel):
    company_id: str
    company_name: str
    sector: Optional[str] = "General"
    cin: Optional[str] = ""
    research: Optional[Any] = {}

class PageRankRequest(BaseModel):
    company_id: str

# ── Neo4j Graph Builder ───────────────────────────────────────────────────────

DEMO_PROMOTERS = [
    {"name": "Rajesh Kumar",   "din": "DIN00123456", "role": "Managing Director", "other_companies": 3},
    {"name": "Sunita Sharma",  "din": "DIN00234567", "role": "Executive Director", "other_companies": 1},
    {"name": "Anil Mehta",     "din": "DIN00345678", "role": "Non-Executive Director", "other_companies": 5},
]

DEMO_SUBSIDIARIES = [
    {"name": "Alpha Infra Pvt Ltd",    "cin": "U45100DL2010PTC201234", "holding": 74.0},
    {"name": "Beta Projects Ltd",       "cin": "U45100MH2015PLC312345", "holding": 51.0},
]

DEMO_SHAREHOLDERS = [
    {"name": "Promoter Group",     "type": "promoter",       "stake": 52.4},
    {"name": "FII Holdings",       "type": "institutional",  "stake": 18.7},
    {"name": "DII / Mutual Funds", "type": "institutional",  "stake": 14.2},
    {"name": "Public Float",       "type": "public",         "stake": 14.7},
]

def build_graph_in_neo4j(tx, company_id, company_name, sector, promoters, subsidiaries, shareholders):
    """Create/update nodes and relationships in Neo4j."""
    # Company node
    tx.run("""
        MERGE (c:Company {id: $id})
        SET c.name = $name, c.sector = $sector, c.updatedAt = datetime()
    """, id=company_id, name=company_name, sector=sector)

    for p in promoters:
        tx.run("""
            MERGE (d:Director {din: $din})
            SET d.name = $name, d.role = $role, d.other_companies = $oc
            WITH d
            MATCH (c:Company {id: $cid})
            MERGE (d)-[:DIRECTS {since: '2018'}]->(c)
        """, din=p["din"], name=p["name"], role=p["role"],
             oc=p["other_companies"], cid=company_id)

    for s in subsidiaries:
        tx.run("""
            MERGE (sub:Company {cin: $cin})
            SET sub.name = $name
            WITH sub
            MATCH (c:Company {id: $cid})
            MERGE (c)-[:OWNS {holding_pct: $holding}]->(sub)
        """, cin=s["cin"], name=s["name"], holding=s["holding"], cid=company_id)

    for sh in shareholders:
        tx.run("""
            MERGE (s:Shareholder {name: $name})
            SET s.type = $type, s.stake = $stake
            WITH s
            MATCH (c:Company {id: $cid})
            MERGE (s)-[:HOLDS_STAKE {pct: $stake}]->(c)
        """, name=sh["name"], type=sh["type"], stake=sh["stake"], cid=company_id)

def get_graph_from_neo4j(session, company_id):
    """Retrieve graph data for a company from Neo4j."""
    result = session.run("""
        MATCH (c:Company {id: $cid})
        OPTIONAL MATCH (d:Director)-[:DIRECTS]->(c)
        OPTIONAL MATCH (c)-[:OWNS]->(sub:Company)
        OPTIONAL MATCH (sh:Shareholder)-[:HOLDS_STAKE]->(c)
        RETURN c, collect(DISTINCT d) as directors,
               collect(DISTINCT sub) as subsidiaries,
               collect(DISTINCT sh) as shareholders
    """, cid=company_id)
    record = result.single()
    if not record:
        return None
    return record

# ── Risk Score Computation ────────────────────────────────────────────────────

def compute_promoter_risk(promoters, research):
    """Score promoter risk based on inter-company exposure and litigation."""
    base = 30
    for p in promoters:
        # Each additional directorship adds risk
        extra = p.get("other_companies", 0)
        base += extra * 5

    litigation = 0
    if isinstance(research, dict):
        litigation = research.get("litigation_count", research.get("litigation_cases", 0))

    base += min(litigation * 8, 40)
    return min(99, max(5, base))

def build_nodes_edges(company_id, company_name, promoters, subsidiaries, shareholders):
    """Build frontend-friendly nodes/edges arrays."""
    nodes = [{
        "id": company_id, "label": company_name,
        "type": "company", "color": "#1e40af", "size": 30
    }]
    edges = []

    for p in promoters:
        nid = f"dir_{p['din']}"
        nodes.append({"id": nid, "label": p["name"], "type": "director",
                       "subtitle": p["role"], "color": "#7c3aed", "size": 20})
        edges.append({"from": nid, "to": company_id, "label": "DIRECTS",
                       "color": "#7c3aed"})

    for s in subsidiaries:
        nid = f"sub_{s['cin']}"
        nodes.append({"id": nid, "label": s["name"], "type": "subsidiary",
                       "subtitle": f"{s['holding']}% owned", "color": "#059669", "size": 18})
        edges.append({"from": company_id, "to": nid, "label": f"OWNS {s['holding']}%",
                       "color": "#059669"})

    for sh in shareholders:
        nid = f"sh_{sh['name'].replace(' ', '_')}"
        nodes.append({"id": nid, "label": sh["name"], "type": "shareholder",
                       "subtitle": f"{sh['stake']}% stake", "color": "#d97706", "size": 16})
        edges.append({"from": nid, "to": company_id, "label": f"HOLDS {sh['stake']}%",
                       "color": "#d97706"})

    return nodes, edges

# ── Endpoints ─────────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    drv = get_driver()
    return {
        "status": "ok",
        "service": "graph-engine",
        "neo4j_connected": drv is not None
    }

@app.post("/build-graph")
async def build_graph(req: GraphRequest):
    promoters    = DEMO_PROMOTERS
    subsidiaries = DEMO_SUBSIDIARIES
    shareholders = DEMO_SHAREHOLDERS

    # Try to write to Neo4j
    drv = get_driver()
    if drv:
        try:
            with drv.session() as session:
                session.execute_write(
                    build_graph_in_neo4j,
                    req.company_id, req.company_name,
                    req.sector or "General",
                    promoters, subsidiaries, shareholders
                )
            logger.info(f"Graph built in Neo4j for {req.company_name}")
        except Exception as e:
            logger.warning(f"Neo4j write error: {e}")

    nodes, edges = build_nodes_edges(
        req.company_id, req.company_name,
        promoters, subsidiaries, shareholders
    )

    promoter_risk = compute_promoter_risk(promoters, req.research or {})

    relationship_risk = min(99, promoter_risk + len(subsidiaries) * 3)

    return {
        "company_id": req.company_id,
        "company_name": req.company_name,
        "nodes": nodes,
        "edges": edges,
        "promoter_risk_score": promoter_risk,
        "relationship_risk": relationship_risk,
        "promoters": promoters,
        "subsidiaries": subsidiaries,
        "shareholders": shareholders,
        "stats": {
            "total_directors": len(promoters),
            "total_subsidiaries": len(subsidiaries),
            "promoter_holding_pct": sum(
                s["stake"] for s in shareholders if s["type"] == "promoter"
            ),
        }
    }

@app.get("/graph/{company_id}")
async def get_graph(company_id: str):
    drv = get_driver()
    if drv:
        try:
            with drv.session() as session:
                record = get_graph_from_neo4j(session, company_id)
            if record:
                company = dict(record["c"])
                directors = [dict(d) for d in record["directors"] if d]
                subsidiaries = [dict(s) for s in record["subsidiaries"] if s]
                shareholders = [dict(sh) for sh in record["shareholders"] if sh]
                nodes, edges = build_nodes_edges(
                    company_id, company.get("name", "Company"),
                    [{"din": d.get("din",""), "name": d.get("name",""),
                      "role": d.get("role","Director"), "other_companies": d.get("other_companies",0)}
                     for d in directors],
                    [{"cin": s.get("cin",""), "name": s.get("name",""), "holding": 51.0}
                     for s in subsidiaries],
                    [{"name": sh.get("name",""), "type": sh.get("type","public"),
                      "stake": sh.get("stake", 0)} for sh in shareholders]
                )
                return {"company_id": company_id, "nodes": nodes, "edges": edges,
                        "promoters": directors, "subsidiaries": subsidiaries,
                        "shareholders": shareholders, "from_neo4j": True}
        except Exception as e:
            logger.warning(f"Neo4j read error: {e}")

    return {"company_id": company_id, "nodes": [], "edges": [],
            "message": "Graph not yet built. Run /build-graph first."}

@app.post("/pagerank")
async def compute_pagerank(req: PageRankRequest):
    """Run Neo4j GDS PageRank on the corporate graph."""
    drv = get_driver()
    if not drv:
        return {"company_id": req.company_id, "pagerank": {}, "error": "Neo4j unavailable"}
    try:
        with drv.session() as session:
            result = session.run("""
                CALL gds.pageRank.stream({
                    nodeProjection: ['Company','Director','Shareholder'],
                    relationshipProjection: {
                        DIRECTS: {orientation: 'NATURAL'},
                        OWNS:    {orientation: 'NATURAL'},
                        HOLDS_STAKE: {orientation: 'NATURAL'}
                    }
                })
                YIELD nodeId, score
                RETURN gds.util.asNode(nodeId).name AS name, score
                ORDER BY score DESC LIMIT 20
            """)
            ranks = [{"name": r["name"], "score": round(r["score"], 4)}
                     for r in result]
        return {"company_id": req.company_id, "pagerank": ranks}
    except Exception as e:
        logger.error(f"PageRank error: {e}")
        return {"company_id": req.company_id, "pagerank": [], "error": str(e)}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8014)
