
const mongoose = require("mongoose");

const listingSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true,
        },

        description: {
            type: String,
            required: true,
        },

        location: {
            address: {
                type: String,
                required: true,
            },
            city: {
                type: String,
                required: true,
            },
            country: {
                type: String,
                required: true,
            },
            coordinates: {
                lat: {
                    type: Number,
                    min: -90,
                    max: 90,
                    default: null,
                },
                lng: {
                    type: Number,
                    min: -180,
                    max: 180,
                    default: null,
                },
            },
        },

        pricePerNight: {
            type: Number,
            required: true,
            min: 1,
        },

        images: {
            type: [String],
            default: [],
        },

        propertyType: {
            type: String,
            enum: ["apartment", "house", "villa", "hotel", "other"],
            default: "other",
        },

        maxGuests: {
            type: Number,
            required: true,
            min: 1,
        },

        bedrooms: {
            type: Number,
            required: true,
            min: 0,
        },

        bathrooms: {
            type: Number,
            required: true,
            min: 0,
        },

        host: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model("Listing", listingSchema);
