const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const CopilotController = require("../controllers/CopilotController");

// POST /api/copilot/chat - Send message to copilot
router.post("/chat", auth, CopilotController.chat);

// GET /api/copilot/:companyId/history - Get chat history
router.get("/:companyId/history", auth, CopilotController.getHistory);

// DELETE /api/copilot/:companyId/history - Clear history
router.delete("/:companyId/history", auth, CopilotController.clearHistory);

module.exports = router;
