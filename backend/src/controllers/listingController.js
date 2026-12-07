
const mongoose = require("mongoose");
const Listing = require("../models/Listing");

function parseAndValidateCoordinates(coordinates) {
    if (!coordinates || (coordinates.lat === undefined && coordinates.lng === undefined)) {
        return { value: undefined };
    }

    const hasLat = coordinates.lat !== undefined && coordinates.lat !== null && coordinates.lat !== "";
    const hasLng = coordinates.lng !== undefined && coordinates.lng !== null && coordinates.lng !== "";

    if (!hasLat && !hasLng) {
        return { value: { lat: null, lng: null } };
    }

    if (hasLat !== hasLng) {
        return { error: "Both latitude and longitude must be provided together" };
    }

    const lat = Number(coordinates.lat);
    const lng = Number(coordinates.lng);

    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        return { error: "Latitude must be between -90 and 90" };
    }

    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
        return { error: "Longitude must be between -180 and 180" };
    }

    return { value: { lat, lng } };
}

// ==========================================
// 1. CREATE LISTING
// ==========================================
const createListing = async (req, res) => {
    try {
        const {
            title,
            description,
            location,
            pricePerNight,
            images,
            propertyType,
            maxGuests,
            bedrooms,
            bathrooms,
        } = req.body;

        if (
            !title ||
            !description ||
            !location?.address ||
            !location?.city ||
            !location?.country ||
            pricePerNight === undefined ||
            maxGuests === undefined ||
            bedrooms === undefined ||
            bathrooms === undefined
        ) {
            return res.status(400).json({
                message: "Please provide all required listing details",
            });
        }

        if (
            !Number.isFinite(Number(pricePerNight)) ||
            Number(pricePerNight) < 1 ||
            !Number.isInteger(Number(maxGuests)) ||
            Number(maxGuests) < 1 ||
            !Number.isInteger(Number(bedrooms)) ||
            Number(bedrooms) < 0 ||
            !Number.isFinite(Number(bathrooms)) ||
            Number(bathrooms) < 0
        ) {
            return res.status(400).json({
                message: "Please provide valid property values",
            });
        }

        if (images !== undefined && !Array.isArray(images)) {
            return res.status(400).json({
                message: "Images must be an array",
            });
        }

        const coordCheck = parseAndValidateCoordinates(location?.coordinates);
        if (coordCheck.error) {
            return res.status(400).json({ message: coordCheck.error });
        }

        const cleanLocation = {
            address: location.address,
            city: location.city,
            country: location.country,
            ...(coordCheck.value ? { coordinates: coordCheck.value } : {}),
        };

        const listing = await Listing.create({
            title,
            description,
            location: cleanLocation,
            pricePerNight,
            images: images || [],
            propertyType: propertyType || "other",
            maxGuests,
            bedrooms,
            bathrooms,
            host: req.user.id,
        });

        return res.status(201).json({
            message: "Listing created successfully",
            listing,
        });

    } catch (error) {
        console.error("Create listing error:", error.message);

        return res.status(500).json({
            message: "Server error while creating listing",
        });
    }
};


// ==========================================
// 2. GET ALL LISTINGS
// ==========================================
const getAllListings = async (req, res) => {
    try {
        const listings = await Listing.find()
            .populate("host", "name email")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            count: listings.length,
            listings,
        });

    } catch (error) {
        console.error("Get listings error:", error.message);

        return res.status(500).json({
            message: "Server error while fetching listings",
        });
    }
};


// ==========================================
// 3. GET SINGLE LISTING
// ==========================================
const getListingById = async (req, res) => {
    try {
        const listing = await Listing.findById(req.params.id)
            .populate("host", "name email");

        if (!listing) {
            return res.status(404).json({
                message: "Listing not found",
            });
        }

        return res.status(200).json({
            listing,
        });

    } catch (error) {
        console.error("Get listing error:", error.message);

        return res.status(400).json({
            message: "Invalid listing ID",
        });
    }
};


// ==========================================
// 4. SEARCH AND FILTER LISTINGS
// ==========================================
const searchListings = async (req, res) => {
    try {
        const {
            city,
            propertyType,
            minPrice,
            maxPrice,
            guests,
        } = req.query;

        const filter = {};

        // Search by city
        if (city) {
            filter["location.city"] = {
                $regex: city,
                $options: "i",
            };
        }

        // Filter by property type
        const allowedTypes = [
            "apartment",
            "house",
            "villa",
            "hotel",
            "other",
        ];

        if (propertyType) {
            if (!allowedTypes.includes(propertyType)) {
                return res.status(400).json({
                    message: "Invalid property type",
                });
            }

            filter.propertyType = propertyType;
        }

        // Validate and filter by price
        if (minPrice !== undefined || maxPrice !== undefined) {
            const min = Number(minPrice);
            const max = Number(maxPrice);

            if (
                (minPrice !== undefined && (!Number.isFinite(min) || min < 0)) ||
                (maxPrice !== undefined && (!Number.isFinite(max) || max < 0)) ||
                (minPrice !== undefined &&
                    maxPrice !== undefined &&
                    min > max)
            ) {
                return res.status(400).json({
                    message: "Invalid price range",
                });
            }

            filter.pricePerNight = {};

            if (minPrice !== undefined) {
                filter.pricePerNight.$gte = min;
            }

            if (maxPrice !== undefined) {
                filter.pricePerNight.$lte = max;
            }
        }

        // Filter by guest capacity
        if (guests !== undefined) {
            const guestCount = Number(guests);

            if (
                !Number.isInteger(guestCount) ||
                guestCount < 1
            ) {
                return res.status(400).json({
                    message: "Guest count must be a positive integer",
                });
            }

            filter.maxGuests = {
                $gte: guestCount,
            };
        }

        const listings = await Listing.find(filter)
            .populate("host", "name")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            count: listings.length,
            listings,
        });

    } catch (error) {
        console.error("Search listings error:", error.message);

        return res.status(500).json({
            message: "Server error while searching listings",
        });
    }
};


// ==========================================
// 5. GET HOST'S OWN LISTINGS (Protected)
// ==========================================
const getMyListings = async (req, res) => {
    try {
        const listings = await Listing.find({ host: req.user.id }).sort({
            createdAt: -1,
        });

        return res.status(200).json({
            count: listings.length,
            listings,
        });
    } catch (error) {
        console.error("Get my listings error:", error.message);
        return res.status(500).json({
            message: "Server error while fetching your listings",
        });
    }
};

// ==========================================
// 6. UPDATE LISTING (Protected + Owner Only)
// ==========================================
const updateListing = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid listing ID" });
        }

        const listing = await Listing.findById(id);
        if (!listing) {
            return res.status(404).json({ message: "Listing not found" });
        }

        if (listing.host.toString() !== req.user.id) {
            return res.status(403).json({
                message: "You are not authorized to update this listing",
            });
        }

        const {
            title,
            description,
            location,
            pricePerNight,
            images,
            propertyType,
            maxGuests,
            bedrooms,
            bathrooms,
        } = req.body;

        if (
            !title ||
            !description ||
            !location?.address ||
            !location?.city ||
            !location?.country ||
            pricePerNight === undefined ||
            maxGuests === undefined ||
            bedrooms === undefined ||
            bathrooms === undefined
        ) {
            return res.status(400).json({
                message: "Please provide all required listing details",
            });
        }

        if (
            !Number.isFinite(Number(pricePerNight)) ||
            Number(pricePerNight) < 1 ||
            !Number.isInteger(Number(maxGuests)) ||
            Number(maxGuests) < 1 ||
            !Number.isInteger(Number(bedrooms)) ||
            Number(bedrooms) < 0 ||
            !Number.isFinite(Number(bathrooms)) ||
            Number(bathrooms) < 0
        ) {
            return res.status(400).json({
                message: "Please provide valid property values",
            });
        }

        const allowedTypes = ["apartment", "house", "villa", "hotel", "other"];
        if (propertyType && !allowedTypes.includes(propertyType)) {
            return res.status(400).json({ message: "Invalid property type" });
        }

        if (images !== undefined && !Array.isArray(images)) {
            return res.status(400).json({ message: "Images must be an array" });
        }

        const coordCheck = parseAndValidateCoordinates(location?.coordinates);
        if (coordCheck.error) {
            return res.status(400).json({ message: coordCheck.error });
        }

        listing.title = title;
        listing.description = description;
        listing.location = {
            address: location.address,
            city: location.city,
            country: location.country,
            ...(coordCheck.value ? { coordinates: coordCheck.value } : {}),
        };
        listing.pricePerNight = Number(pricePerNight);
        listing.images = images || [];
        listing.propertyType = propertyType || listing.propertyType;
        listing.maxGuests = Number(maxGuests);
        listing.bedrooms = Number(bedrooms);
        listing.bathrooms = Number(bathrooms);

        await listing.save();

        return res.status(200).json({
            message: "Listing updated successfully",
            listing,
        });
    } catch (error) {
        console.error("Update listing error:", error.message);
        return res.status(500).json({
            message: "Server error while updating listing",
        });
    }
};

// ==========================================
// 7. DELETE LISTING (Protected + Owner Only)
// ==========================================
const deleteListing = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid listing ID" });
        }

        const listing = await Listing.findById(id);
        if (!listing) {
            return res.status(404).json({ message: "Listing not found" });
        }

        if (listing.host.toString() !== req.user.id) {
            return res.status(403).json({
                message: "You are not authorized to delete this listing",
            });
        }

        await listing.deleteOne();

        return res.status(200).json({
            message: "Listing deleted successfully",
        });
    } catch (error) {
        console.error("Delete listing error:", error.message);
        return res.status(500).json({
            message: "Server error while deleting listing",
        });
    }
};

// ==========================================
// EXPORT ALL CONTROLLERS
// ==========================================
module.exports = {
    createListing,
    getAllListings,
    getListingById,
    searchListings,
    getMyListings,
    updateListing,
    deleteListing,
};
