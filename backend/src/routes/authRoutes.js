
const express = require("express");
const router = express.Router();

const { registerUser, loginUser, googleAuth } = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/google", googleAuth);

router.get("/profile", protect, (req, res) => {
    res.status(200).json({
        message: "You accessed a protected route!",
        user: req.user,
    });
});

module.exports = router;
