const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const Listing = require("../models/Listing");

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function toUtcMidnight(value) {
    if (!value) return null;

    const str = String(value).trim();
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);

    if (dateOnlyMatch) {
        const year = Number(dateOnlyMatch[1]);
        const month = Number(dateOnlyMatch[2]) - 1;
        const day = Number(dateOnlyMatch[3]);
        const utcDate = new Date(Date.UTC(year, month, day));

        if (
            utcDate.getUTCFullYear() !== year ||
            utcDate.getUTCMonth() !== month ||
            utcDate.getUTCDate() !== day
        ) {
            return null;
        }
        return utcDate;
    }

    const parsed = new Date(str);
    if (Number.isNaN(parsed.getTime())) {
        return null;
    }

    return new Date(
        Date.UTC(
            parsed.getUTCFullYear(),
            parsed.getUTCMonth(),
            parsed.getUTCDate()
        )
    );
}

function getTodayUtcMidnight() {
    const now = new Date();
    return new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
}

function validateDateRange(checkInStr, checkOutStr) {
    const checkIn = toUtcMidnight(checkInStr);
    const checkOut = toUtcMidnight(checkOutStr);

    if (!checkIn || !checkOut) {
        return { error: "Please provide valid check-in and check-out dates" };
    }

    const today = getTodayUtcMidnight();
    if (checkIn < today) {
        return { error: "Check-in date cannot be in the past" };
    }

    if (checkOut <= checkIn) {
        return { error: "Check-out date must be after check-in date" };
    }

    const totalNights = Math.round((checkOut - checkIn) / MS_PER_DAY);
    if (totalNights < 1) {
        return { error: "Booking must be for at least 1 night" };
    }

    return { checkIn, checkOut, totalNights };
}

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

// ==========================================
// 1. CREATE BOOKING (Authenticated + Transactional)
// ==========================================
const createBooking = async (req, res) => {
    const { listingId, checkInDate, checkOutDate, guests } = req.body;

    if (!listingId || !mongoose.Types.ObjectId.isValid(listingId)) {
        return res.status(400).json({ message: "Invalid listing ID" });
    }

    const dateCheck = validateDateRange(checkInDate, checkOutDate);
    if (dateCheck.error) {
        return res.status(400).json({ message: dateCheck.error });
    }

    const guestCount = Number(guests);
    if (!Number.isInteger(guestCount) || guestCount < 1) {
        return res.status(400).json({
            message: "Guest count must be a positive integer",
        });
    }

    const { checkIn, checkOut, totalNights } = dateCheck;
    const session = await mongoose.startSession();

    try {
        let createdBooking;

        await session.withTransaction(async () => {
            const listing = await Listing.findById(listingId).session(session);

            if (!listing) {
                throw new HttpError(404, "Listing not found");
            }

            if (listing.host.toString() === req.user.id) {
                throw new HttpError(400, "You cannot book your own listing");
            }

            if (guestCount > listing.maxGuests) {
                throw new HttpError(
                    400,
                    `This property allows at most ${listing.maxGuests} guests`
                );
            }

            const conflictingBooking = await Booking.findOne({
                listing: listing._id,
                status: "confirmed",
                checkInDate: { $lt: checkOut },
                checkOutDate: { $gt: checkIn },
            }).session(session);

            if (conflictingBooking) {
                throw new HttpError(
                    409,
                    "Selected dates overlap with an existing booking"
                );
            }

            // Always calculate prices on the backend
            const pricePerNight = Number(listing.pricePerNight);
            const totalPrice = totalNights * pricePerNight;

            const [booking] = await Booking.create(
                [
                    {
                        listing: listing._id,
                        guest: req.user.id,
                        host: listing.host,
                        checkInDate: checkIn,
                        checkOutDate: checkOut,
                        guests: guestCount,
                        totalNights,
                        pricePerNight,
                        totalPrice,
                        status: "confirmed",
                    },
                ],
                { session }
            );

            createdBooking = booking;
        });

        const populatedBooking = await Booking.findById(createdBooking._id)
            .populate("listing", "title location images pricePerNight propertyType")
            .populate("host", "name email");

        return res.status(201).json({
            message: "Booking confirmed successfully",
            booking: populatedBooking,
        });
    } catch (error) {
        if (error instanceof HttpError) {
            return res.status(error.status).json({ message: error.message });
        }
        console.error("Create booking error:", error.message);
        return res.status(500).json({
            message: "Server error while creating booking",
        });
    } finally {
        await session.endSession();
    }
};

// ==========================================
// 2. CHECK AVAILABILITY
// ==========================================
const checkAvailability = async (req, res) => {
    try {
        const { listingId } = req.params;
        const { checkInDate, checkOutDate } = req.query;

        if (!mongoose.Types.ObjectId.isValid(listingId)) {
            return res.status(400).json({ message: "Invalid listing ID" });
        }

        const listing = await Listing.findById(listingId).select(
            "pricePerNight maxGuests"
        );
        if (!listing) {
            return res.status(404).json({ message: "Listing not found" });
        }

        if (checkInDate || checkOutDate) {
            const dateCheck = validateDateRange(checkInDate, checkOutDate);
            if (dateCheck.error) {
                return res.status(400).json({
                    available: false,
                    message: dateCheck.error,
                });
            }

            const { checkIn, checkOut, totalNights } = dateCheck;

            const conflict = await Booking.findOne({
                listing: listingId,
                status: "confirmed",
                checkInDate: { $lt: checkOut },
                checkOutDate: { $gt: checkIn },
            });

            const pricePerNight = Number(listing.pricePerNight);

            return res.status(200).json({
                available: !conflict,
                totalNights,
                pricePerNight,
                totalPrice: totalNights * pricePerNight,
                message: conflict
                    ? "Selected dates are already booked"
                    : "Selected dates are available",
            });
        }

        const today = getTodayUtcMidnight();
        const bookedRanges = await Booking.find({
            listing: listingId,
            status: "confirmed",
            checkOutDate: { $gt: today },
        })
            .select("checkInDate checkOutDate -_id")
            .sort({ checkInDate: 1 });

        return res.status(200).json({
            bookedRanges,
        });
    } catch (error) {
        console.error("Check availability error:", error.message);
        return res.status(500).json({
            message: "Server error while checking availability",
        });
    }
};

// ==========================================
// 3. GUEST BOOKING HISTORY (Authenticated)
// ==========================================
const getMyBookings = async (req, res) => {
    try {
        const bookings = await Booking.find({ guest: req.user.id })
            .populate(
                "listing",
                "title location images pricePerNight propertyType"
            )
            .populate("host", "name email")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            count: bookings.length,
            bookings,
        });
    } catch (error) {
        console.error("Get my bookings error:", error.message);
        return res.status(500).json({
            message: "Server error while fetching bookings",
        });
    }
};

// ==========================================
// 4. CANCEL BOOKING (Authenticated + Authorized)
// ==========================================
const cancelBooking = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid booking ID" });
        }

        const booking = await Booking.findById(id);

        if (!booking) {
            return res.status(404).json({ message: "Booking not found" });
        }

        const isGuest = booking.guest.toString() === req.user.id;
        const isHost = booking.host.toString() === req.user.id;

        if (!isGuest && !isHost) {
            return res.status(403).json({
                message: "You are not authorized to cancel this booking",
            });
        }

        if (booking.status === "cancelled") {
            return res.status(400).json({
                message: "Booking is already cancelled",
            });
        }

        booking.status = "cancelled";
        await booking.save();

        return res.status(200).json({
            message: "Booking cancelled successfully",
            booking,
        });
    } catch (error) {
        console.error("Cancel booking error:", error.message);
        return res.status(500).json({
            message: "Server error while cancelling booking",
        });
    }
};

module.exports = {
    createBooking,
    checkAvailability,
    getMyBookings,
    cancelBooking,
};
