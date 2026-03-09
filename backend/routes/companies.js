const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const CompanyController = require("../controllers/CompanyController");

router.get("/", auth, CompanyController.list);
router.post("/", auth, CompanyController.create);
router.get("/:id", auth, CompanyController.getById);
router.put("/:id", auth, CompanyController.update);
router.delete("/:id", auth, CompanyController.remove);

module.exports = router;
