const express = require("express");
const router = express.Router();

const {
    createReview,
    getListingReviews,
    getReviewEligibility,
} = require("../controllers/reviewController");

const { protect } = require("../middleware/authMiddleware");

// GET reviews and average rating for a property
router.get("/listing/:listingId", getListingReviews);

// CHECK if logged-in guest can review a property
router.get("/eligibility/:listingId", protect, getReviewEligibility);

// SUBMIT a review (protected)
router.post("/", protect, createReview);

module.exports = router;
