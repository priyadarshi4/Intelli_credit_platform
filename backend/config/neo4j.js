const neo4j = require("neo4j-driver");
const logger = require("./logger");

let driver;

async function connectNeo4j() {
  driver = neo4j.driver(
    process.env.NEO4J_URI || "bolt://localhost:7687",
    neo4j.auth.basic(
      process.env.NEO4J_USER     || "neo4j",
      process.env.NEO4J_PASSWORD || "neo4jpassword"
    )
  );
  await driver.verifyConnectivity();
  return driver;
}

function getDriver() {
  return driver; // may be null if Neo4j is down
}

function getSession() {
  if (!driver) throw new Error("Neo4j driver not initialized");
  return driver.session();
}

module.exports = { connectNeo4j, getDriver, getSession };
