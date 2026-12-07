
const express = require("express");
const router = express.Router();

const {
    createListing,
    getAllListings,
    getListingById,
    searchListings,
    getMyListings,
    updateListing,
    deleteListing,
} = require("../controllers/listingController");

const { protect } = require("../middleware/authMiddleware");

// SEARCH listings
router.get("/search", searchListings);

// GET logged-in host's own listings (protected)
router.get("/my-listings", protect, getMyListings);

// GET all listings
router.get("/", getAllListings);

// GET single listing
router.get("/:id", getListingById);

// CREATE listing (protected)
router.post("/", protect, createListing);

// UPDATE listing (protected + owner only)
router.put("/:id", protect, updateListing);

// DELETE listing (protected + owner only)
router.delete("/:id", protect, deleteListing);

module.exports = router;
