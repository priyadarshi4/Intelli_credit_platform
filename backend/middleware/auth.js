const jwt = require("jsonwebtoken");

module.exports = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header) {
    // No token: set a default guest user so routes don't crash on req.user
    req.user = { id: "00000000-0000-0000-0000-000000000001", email: "guest@intellicredit.ai" };
    return next();
  }
  const token = header.split(" ")[1];
  if (!token) {
    req.user = { id: "00000000-0000-0000-0000-000000000001", email: "guest@intellicredit.ai" };
    return next();
  }
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET || "ic_jwt_secret_change_in_prod");
    next();
  } catch {
    // Invalid token: still allow through with guest identity
    req.user = { id: "00000000-0000-0000-0000-000000000001", email: "guest@intellicredit.ai" };
    next();
  }
};
