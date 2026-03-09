const express = require("express");
const router  = express.Router();
const auth    = require("../middleware/auth");
const { body } = require("express-validator");
const AuthController = require("../controllers/AuthController");

router.post("/register", [
  body("email").isEmail(),
  body("password").isLength({ min: 6 }),
  body("name").notEmpty(),
], AuthController.register);

router.post("/login", [
  body("email").isEmail(),
  body("password").isLength({ min: 6 }),
], AuthController.login);

router.get("/me", auth, AuthController.me);

module.exports = router;
