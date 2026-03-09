const router = require("express").Router();
const ctrl = require("../controllers/riskController");
router.get("/:companyId", ctrl.getRiskReport);
router.get("/:companyId/timeline", ctrl.getTimeline);
router.get("/:companyId/features", ctrl.getFeatureImportance);
module.exports = router;
