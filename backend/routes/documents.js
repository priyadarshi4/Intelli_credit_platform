const express = require("express");
const router = express.Router();
const upload = require("../middleware/upload");
const auth = require("../middleware/auth");
const DocumentController = require("../controllers/DocumentController");

// POST /api/documents/upload - Upload company documents
router.post("/upload", auth, upload.array("files", 10), DocumentController.upload);

// GET /api/documents/:companyId - List documents for company
router.get("/:companyId", auth, DocumentController.list);

// DELETE /api/documents/:id - Delete document
router.delete("/:id", auth, DocumentController.remove);

module.exports = router;
