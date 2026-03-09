const express = require('express');
const router = express.Router();
const db = require('../config/database');
const axios = require('axios');

router.get('/', async (req, res) => {
  const services = {};

  // Check DB
  try {
    await db.query('SELECT 1');
    services.database = 'healthy';
  } catch (e) {
    services.database = 'unhealthy: ' + e.message;
  }

  // Check ML services
  const mlUrls = [
    { name: 'document_ai', url: process.env.ML_SERVICE_URL || 'http://localhost:8000' },
    { name: 'research_agent', url: process.env.RESEARCH_SERVICE_URL || 'http://localhost:8001' },
    { name: 'credit_model', url: process.env.MODEL_SERVICE_URL || 'http://localhost:8002' },
    { name: 'timeline_engine', url: process.env.TIMELINE_SERVICE_URL || 'http://localhost:8003' }
  ];

  for (const svc of mlUrls) {
    try {
      await axios.get(`${svc.url}/health`, { timeout: 2000 });
      services[svc.name] = 'healthy';
    } catch (e) {
      services[svc.name] = 'unavailable (demo mode)';
    }
  }

  res.json({
    status: 'ok',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    services
  });
});

module.exports = router;
