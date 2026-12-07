const express = require("express");
const router = express.Router();

const {
    createBooking,
    checkAvailability,
    getMyBookings,
    cancelBooking,
} = require("../controllers/bookingController");

const { protect } = require("../middleware/authMiddleware");

// Check property availability
router.get("/availability/:listingId", checkAvailability);

// Get logged-in guest's bookings
router.get("/my-bookings", protect, getMyBookings);

// Create a booking
router.post("/", protect, createBooking);

// Cancel a booking
router.patch("/:id/cancel", protect, cancelBooking);

module.exports = router;
