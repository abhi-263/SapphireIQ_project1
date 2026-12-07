const mongoose = require("mongoose");
const Review = require("../models/Review");
const Booking = require("../models/Booking");
const Listing = require("../models/Listing");

function getTodayUtcMidnight() {
    const now = new Date();
    return new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
}

// ==========================================
// 1. SUBMIT REVIEW (Protected + Completed Stay)
// ==========================================
const createReview = async (req, res) => {
    try {
        const { listingId, bookingId, rating, comment } = req.body;

        if (!listingId || !mongoose.Types.ObjectId.isValid(listingId)) {
            return res.status(400).json({ message: "Invalid listing ID" });
        }

        const numericRating = Number(rating);
        if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
            return res.status(400).json({
                message: "Rating must be a whole number between 1 and 5",
            });
        }

        const trimmedComment = typeof comment === "string" ? comment.trim() : "";
        if (trimmedComment.length < 5 || trimmedComment.length > 1000) {
            return res.status(400).json({
                message: "Review comment must be between 5 and 1000 characters",
            });
        }

        const listing = await Listing.findById(listingId);
        if (!listing) {
            return res.status(404).json({ message: "Listing not found" });
        }

        if (listing.host.toString() === req.user.id) {
            return res.status(403).json({
                message: "You cannot review your own property",
            });
        }

        const today = getTodayUtcMidnight();
        let targetBooking = null;

        if (bookingId) {
            if (!mongoose.Types.ObjectId.isValid(bookingId)) {
                return res.status(400).json({ message: "Invalid booking ID" });
            }

            targetBooking = await Booking.findById(bookingId);
            if (!targetBooking) {
                return res.status(404).json({ message: "Booking not found" });
            }

            if (targetBooking.guest.toString() !== req.user.id) {
                return res.status(403).json({
                    message: "You are not authorized to review this booking",
                });
            }

            if (targetBooking.listing.toString() !== listingId) {
                return res.status(400).json({
                    message: "Booking does not belong to this property",
                });
            }

            if (targetBooking.status !== "confirmed") {
                return res.status(400).json({
                    message: "Cancelled bookings cannot be reviewed",
                });
            }

            if (targetBooking.checkOutDate > today) {
                return res.status(400).json({
                    message: "You can only review a property after your stay is completed",
                });
            }

            const existingReview = await Review.findOne({
                booking: targetBooking._id,
            });
            if (existingReview) {
                return res.status(409).json({
                    message: "A review has already been submitted for this booking",
                });
            }
        } else {
            const completedBookings = await Booking.find({
                listing: listingId,
                guest: req.user.id,
                status: "confirmed",
                checkOutDate: { $lte: today },
            }).sort({ checkOutDate: -1 });

            if (completedBookings.length === 0) {
                return res.status(403).json({
                    message: "Only guests with a completed stay can submit a review",
                });
            }

            const existingReviews = await Review.find({
                booking: { $in: completedBookings.map((b) => b._id) },
            }).select("booking");

            const reviewedBookingIds = new Set(
                existingReviews.map((r) => r.booking.toString())
            );

            targetBooking = completedBookings.find(
                (b) => !reviewedBookingIds.has(b._id.toString())
            );

            if (!targetBooking) {
                return res.status(409).json({
                    message: "You have already reviewed your completed stay for this property",
                });
            }
        }

        const review = await Review.create({
            listing: listingId,
            guest: req.user.id,
            booking: targetBooking._id,
            rating: numericRating,
            comment: trimmedComment,
        });

        const populatedReview = await Review.findById(review._id).populate(
            "guest",
            "name profileImage"
        );

        return res.status(201).json({
            message: "Review submitted successfully",
            review: populatedReview,
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                message: "A review has already been submitted for this booking",
            });
        }
        console.error("Create review error:", error.message);
        return res.status(500).json({
            message: "Server error while submitting review",
        });
    }
};

// ==========================================
// 2. GET REVIEWS FOR A LISTING (Public)
// ==========================================
const getListingReviews = async (req, res) => {
    try {
        const { listingId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(listingId)) {
            return res.status(400).json({ message: "Invalid listing ID" });
        }

        const listingExists = await Listing.exists({ _id: listingId });
        if (!listingExists) {
            return res.status(404).json({ message: "Listing not found" });
        }

        const reviews = await Review.find({ listing: listingId })
            .populate("guest", "name profileImage")
            .sort({ createdAt: -1 });

        const reviewCount = reviews.length;
        const averageRating =
            reviewCount > 0
                ? Number(
                      (
                          reviews.reduce((sum, r) => sum + r.rating, 0) /
                          reviewCount
                      ).toFixed(2)
                  )
                : 0;

        return res.status(200).json({
            averageRating,
            reviewCount,
            reviews,
        });
    } catch (error) {
        console.error("Get listing reviews error:", error.message);
        return res.status(500).json({
            message: "Server error while fetching reviews",
        });
    }
};

// ==========================================
// 3. CHECK REVIEW ELIGIBILITY (Protected)
// ==========================================
const getReviewEligibility = async (req, res) => {
    try {
        const { listingId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(listingId)) {
            return res.status(400).json({ message: "Invalid listing ID" });
        }

        const listing = await Listing.findById(listingId).select("host");
        if (!listing) {
            return res.status(404).json({ message: "Listing not found" });
        }

        if (listing.host.toString() === req.user.id) {
            return res.status(200).json({
                eligible: false,
                eligibleBookingId: null,
                reason: "Hosts cannot review their own properties.",
            });
        }

        const today = getTodayUtcMidnight();
        const completedBookings = await Booking.find({
            listing: listingId,
            guest: req.user.id,
            status: "confirmed",
            checkOutDate: { $lte: today },
        }).sort({ checkOutDate: -1 });

        if (completedBookings.length === 0) {
            return res.status(200).json({
                eligible: false,
                eligibleBookingId: null,
                reason: "Only guests who have completed a stay here can leave a review.",
            });
        }

        const existingReviews = await Review.find({
            booking: { $in: completedBookings.map((b) => b._id) },
        }).select("booking");

        const reviewedIds = new Set(
            existingReviews.map((r) => r.booking.toString())
        );

        const unreviewedBooking = completedBookings.find(
            (b) => !reviewedIds.has(b._id.toString())
        );

        if (!unreviewedBooking) {
            return res.status(200).json({
                eligible: false,
                eligibleBookingId: null,
                reason: "You have already reviewed your completed stay.",
            });
        }

        return res.status(200).json({
            eligible: true,
            eligibleBookingId: unreviewedBooking._id,
        });
    } catch (error) {
        console.error("Review eligibility error:", error.message);
        return res.status(500).json({
            message: "Server error while checking review eligibility",
        });
    }
};

module.exports = {
    createReview,
    getListingReviews,
    getReviewEligibility,
};
