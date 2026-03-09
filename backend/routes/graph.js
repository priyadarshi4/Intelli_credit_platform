const router = require("express").Router();
const ctrl = require("../controllers/graphController");
router.post("/build/:companyId", ctrl.buildGraph);
router.get("/:companyId", ctrl.getGraph);
router.get("/:companyId/pagerank", ctrl.getPageRank);
module.exports = router;
