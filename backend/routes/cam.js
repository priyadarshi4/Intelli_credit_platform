const router = require("express").Router();
const ctrl = require("../controllers/camController");
router.post("/generate/:companyId", ctrl.generate);
router.get("/download/:companyId/pdf", ctrl.downloadPDF);
router.get("/download/:companyId/docx", ctrl.downloadDOCX);
module.exports = router;
