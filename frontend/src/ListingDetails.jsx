
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AuthModal from './AuthModal'
import { API_BASE_URL } from './config'
import { clearAuthSession, getAuthToken, getAuthUser } from './auth'
import './ListingDetails.css'

const API_URL = `${API_BASE_URL}/api/listings`
const BOOKINGS_API = `${API_BASE_URL}/api/bookings`
const REVIEWS_API = `${API_BASE_URL}/api/reviews`

const FALLBACK_IMAGE =
    'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1200'

function getTodayString() {
    return new Date().toISOString().split('T')[0]
}

function getNextDayString(dateStr) {
    if (!dateStr) return getTodayString()
    const [y, m, d] = dateStr.split('-').map(Number)
    const next = new Date(Date.UTC(y, m - 1, d + 1))
    return next.toISOString().split('T')[0]
}

function calculateNights(checkInStr, checkOutStr) {
    if (!checkInStr || !checkOutStr) return 0
    const start = new Date(`${checkInStr}T00:00:00Z`)
    const end = new Date(`${checkOutStr}T00:00:00Z`)
    const diff = Math.round((end - start) / (1000 * 60 * 60 * 24))
    return diff > 0 ? diff : 0
}

function ListingDetails() {
    const { id } = useParams()

    const [listing, setListing] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    const [user, setUser] = useState(() => getAuthUser())
    const [authModalOpen, setAuthModalOpen] = useState(false)

    const [checkInDate, setCheckInDate] = useState('')
    const [checkOutDate, setCheckOutDate] = useState('')
    const [guests, setGuests] = useState('1')

    const [availability, setAvailability] = useState(null)
    const [checkingAvailability, setCheckingAvailability] = useState(false)

    const [bookingSubmitting, setBookingSubmitting] = useState(false)
    const [bookingError, setBookingError] = useState('')
    const [confirmedBooking, setConfirmedBooking] = useState(null)

    const [reviews, setReviews] = useState([])
    const [averageRating, setAverageRating] = useState(0)
    const [reviewCount, setReviewCount] = useState(0)
    const [reviewEligibility, setReviewEligibility] = useState(null)
    const [reviewRating, setReviewRating] = useState(5)
    const [reviewComment, setReviewComment] = useState('')
    const [reviewSubmitting, setReviewSubmitting] = useState(false)
    const [reviewError, setReviewError] = useState('')
    const [reviewSuccess, setReviewSuccess] = useState('')

    useEffect(() => {
        const controller = new AbortController()

        async function fetchListing() {
            try {
                setLoading(true)
                setError('')

                const response = await fetch(`${API_URL}/${id}`, {
                    signal: controller.signal,
                })

                const data = await response.json().catch(() => ({}))

                if (!response.ok) {
                    if (response.status === 400) {
                        throw new Error(data.message || 'Invalid property ID.')
                    }
                    if (response.status === 404) {
                        throw new Error(data.message || 'Property not found.')
                    }
                    throw new Error(
                        data.message || 'Unable to load this property. Please try again.'
                    )
                }

                const loadedListing = data.listing || data
                if (!loadedListing || !loadedListing._id) {
                    throw new Error('Property not found.')
                }

                setListing(loadedListing)
            } catch (err) {
                if (err.name === 'AbortError') return
                console.error('Property details error:', err)
                setListing(null)
                setError(
                    err.message || 'Unable to load this property. Please try again.'
                )
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false)
                }
            }
        }

        fetchListing()

        return () => controller.abort()
    }, [id])

    useEffect(() => {
        if (!listing?._id || !checkInDate || !checkOutDate) {
            return
        }

        const nights = calculateNights(checkInDate, checkOutDate)
        if (nights < 1) {
            return
        }

        const controller = new AbortController()

        async function checkDates() {
            try {
                setCheckingAvailability(true)
                const params = new URLSearchParams({
                    checkInDate,
                    checkOutDate,
                })
                const response = await fetch(
                    `${BOOKINGS_API}/availability/${listing._id}?${params.toString()}`,
                    { signal: controller.signal }
                )
                const data = await response.json().catch(() => ({}))
                if (!controller.signal.aborted) {
                    setAvailability(data)
                }
            } catch (err) {
                if (err.name !== 'AbortError') {
                    setAvailability(null)
                }
            } finally {
                if (!controller.signal.aborted) {
                    setCheckingAvailability(false)
                }
            }
        }

        checkDates()

        return () => controller.abort()
    }, [listing?._id, checkInDate, checkOutDate])

    useEffect(() => {
        if (!id) return
        const controller = new AbortController()

        async function loadReviews() {
            try {
                const response = await fetch(`${REVIEWS_API}/listing/${id}`, {
                    signal: controller.signal,
                })
                if (!response.ok) return
                const data = await response.json().catch(() => ({}))
                if (!controller.signal.aborted) {
                    setReviews(Array.isArray(data.reviews) ? data.reviews : [])
                    setAverageRating(Number(data.averageRating || 0))
                    setReviewCount(Number(data.reviewCount || 0))
                }
            } catch (err) {
                if (err.name !== 'AbortError') {
                    setReviews([])
                }
            }
        }

        loadReviews()
        return () => controller.abort()
    }, [id])

    useEffect(() => {
        const token = getAuthToken()
        if (!id || !token) return

        const controller = new AbortController()

        async function checkEligibility() {
            try {
                const response = await fetch(`${REVIEWS_API}/eligibility/${id}`, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal,
                })
                if (!response.ok) return
                const data = await response.json().catch(() => ({}))
                if (!controller.signal.aborted) {
                    setReviewEligibility(data)
                }
            } catch (err) {
                if (err.name !== 'AbortError') {
                    setReviewEligibility(null)
                }
            }
        }

        checkEligibility()
        return () => controller.abort()
    }, [id, user])

    const nightsSelected = calculateNights(checkInDate, checkOutDate)
    const effectiveAvailability =
        !checkInDate || !checkOutDate
            ? null
            : nightsSelected < 1
                ? {
                    available: false,
                    message: 'Check-out date must be after check-in date',
                }
                : availability

    function handleLogout() {
        clearAuthSession()
        setUser(null)
        setReviewEligibility(null)
    }

    async function handleReviewSubmit(event) {
        event.preventDefault()
        setReviewError('')
        setReviewSuccess('')

        const token = getAuthToken()
        if (!token) {
            setAuthModalOpen(true)
            return
        }

        const trimmed = reviewComment.trim()
        if (trimmed.length < 5) {
            setReviewError('Please write at least 5 characters in your review.')
            return
        }

        try {
            setReviewSubmitting(true)
            const response = await fetch(REVIEWS_API, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    listingId: listing._id,
                    bookingId: reviewEligibility?.eligibleBookingId || undefined,
                    rating: reviewRating,
                    comment: trimmed,
                }),
            })

            const data = await response.json().catch(() => ({}))

            if (response.status === 401) {
                clearAuthSession()
                setUser(null)
                setAuthModalOpen(true)
                throw new Error('Please sign in again to submit a review.')
            }

            if (!response.ok) {
                throw new Error(data.message || 'Unable to submit review.')
            }

            const updatedReviews = [data.review, ...reviews]
            const newCount = updatedReviews.length
            const newAvg = Number(
                (
                    updatedReviews.reduce((sum, item) => sum + item.rating, 0) /
                    newCount
                ).toFixed(2)
            )

            setReviews(updatedReviews)
            setReviewCount(newCount)
            setAverageRating(newAvg)
            setReviewComment('')
            setReviewRating(5)
            setReviewSuccess('Thank you! Your review has been published.')
            setReviewEligibility({
                eligible: false,
                eligibleBookingId: null,
                reason: 'You have already reviewed your completed stay.',
            })
        } catch (err) {
            setReviewError(err.message || 'Unable to submit review.')
        } finally {
            setReviewSubmitting(false)
        }
    }

    async function handleBookingSubmit(event) {
        event.preventDefault()
        setBookingError('')

        const token = getAuthToken()
        if (!token) {
            setAuthModalOpen(true)
            return
        }

        const nights = calculateNights(checkInDate, checkOutDate)
        if (nights < 1) {
            setBookingError('Please select valid check-in and check-out dates.')
            return
        }

        try {
            setBookingSubmitting(true)

            const response = await fetch(BOOKINGS_API, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    listingId: listing._id,
                    checkInDate,
                    checkOutDate,
                    guests: Number(guests),
                }),
            })

            const data = await response.json().catch(() => ({}))

            if (response.status === 401) {
                clearAuthSession()
                setUser(null)
                setAuthModalOpen(true)
                throw new Error('Please sign in again to complete your booking.')
            }

            if (!response.ok) {
                throw new Error(data.message || 'Unable to complete booking.')
            }

            setConfirmedBooking(data.booking)
            setAvailability(null)
        } catch (err) {
            setBookingError(err.message || 'Unable to complete booking.')
        } finally {
            setBookingSubmitting(false)
        }
    }

    const navbar = (
        <header className="details-navbar">
            <Link to="/" className="brand">
                <span className="brand-symbol">✦</span>
                Sapphire<span>IQ</span>
            </Link>

            <div className="details-nav-actions">
                <Link to="/host" className="nav-pill-link">
                    Become a Host
                </Link>
                <Link to="/bookings" className="nav-pill-link">
                    My bookings
                </Link>
                {user ? (
                    <button
                        type="button"
                        className="nav-pill-button"
                        onClick={handleLogout}
                    >
                        Sign out ({user.name?.split(' ')[0] || 'User'})
                    </button>
                ) : (
                    <button
                        type="button"
                        className="nav-pill-button"
                        onClick={() => setAuthModalOpen(true)}
                    >
                        Sign in
                    </button>
                )}
                <Link to="/" className="back-button">
                    ← Explore stays
                </Link>
            </div>
        </header>
    )

    if (loading) {
        return (
            <div className="details-page">
                {navbar}
                <div className="details-message">Loading property details...</div>
            </div>
        )
    }

    if (error || !listing) {
        return (
            <div className="details-page">
                {navbar}
                <div className="details-message">
                    <h2>{error || 'Property not found.'}</h2>
                    <Link to="/" className="back-button">Back to home</Link>
                </div>
            </div>
        )
    }

    const images =
        Array.isArray(listing.images) && listing.images.length > 0
            ? listing.images
            : [FALLBACK_IMAGE]

    const galleryClass =
        images.length === 1
            ? 'details-gallery details-gallery--single'
            : images.length === 2
                ? 'details-gallery details-gallery--two'
                : 'details-gallery'

    const guestCount = Number(listing.maxGuests ?? 0)
    const bedroomCount = Number(listing.bedrooms ?? 0)
    const bathroomCount = Number(listing.bathrooms ?? 0)

    const location = [
        listing.location?.address,
        listing.location?.city,
        listing.location?.country,
    ].filter(Boolean).join(', ')

    return (
        <div className="details-page">
            {navbar}

            <main className="details-container">

                <div className="details-heading">
                    <span className="eyebrow">SAPPHIREIQ COLLECTION</span>
                    <h1>{listing.title}</h1>
                    <p className="details-subtitle">
                        <span>📍 {location || 'Location not specified'}</span>
                        <span>
                            {reviewCount > 0
                                ? `★ ${averageRating} (${reviewCount} ${
                                      reviewCount === 1 ? 'review' : 'reviews'
                                  })`
                                : '★ New · No reviews yet'}
                        </span>
                    </p>
                </div>

                <div className={galleryClass}>
                    <div className="gallery-main">
                        <img
                            src={images[0]}
                            alt={listing.title}
                            onError={(event) => {
                                event.currentTarget.onerror = null
                                event.currentTarget.src = FALLBACK_IMAGE
                            }}
                        />
                    </div>

                    {images.length > 1 && (
                        <div className="gallery-side">
                            {images.slice(1, 3).map((image, index) => (
                                <img
                                    key={index}
                                    src={image}
                                    alt={`${listing.title} ${index + 2}`}
                                    onError={(event) => {
                                        event.currentTarget.onerror = null
                                        event.currentTarget.src = FALLBACK_IMAGE
                                    }}
                                />
                            ))}
                        </div>
                    )}
                </div>

                <div className="details-layout">

                    <section className="details-information">

                        <div className="details-overview">
                            <div>
                                <h2>{listing.propertyType || 'Property'} hosted by {listing.host?.name || 'Our host'}</h2>
                                <p>
                                    {guestCount} {guestCount === 1 ? 'guest' : 'guests'} · {bedroomCount} {bedroomCount === 1 ? 'bedroom' : 'bedrooms'} · {bathroomCount} {bathroomCount === 1 ? 'bathroom' : 'bathrooms'}
                                </p>
                            </div>
                        </div>

                        <hr />

                        <div className="details-description">
                            <h2>About this property</h2>
                            <p>{listing.description || 'More information about this property will be available soon.'}</p>
                        </div>

                        <hr />

                        <div className="details-amenities">
                            <h2>Property information</h2>

                            <div className="amenity-grid">
                                <div>⌂ Property type: {listing.propertyType || 'Property'}</div>
                                <div>♙ Maximum guests: {guestCount}</div>
                                <div>▣ Bedrooms: {bedroomCount}</div>
                                <div>▤ Bathrooms: {bathroomCount}</div>
                            </div>
                        </div>

                        <hr />

                        <div className="host-information">
                            <h2>Meet your host</h2>
                            <p>{listing.host?.name || 'SapphireIQ Host'}</p>
                            <p>{listing.host?.email || 'Host information unavailable'}</p>
                        </div>

                        <hr />

                        <section className="reviews-section" aria-label="Guest reviews">
                            <div className="reviews-header">
                                <h2>
                                    {reviewCount > 0
                                        ? `★ ${averageRating} · ${reviewCount} ${
                                              reviewCount === 1 ? 'review' : 'reviews'
                                          }`
                                        : 'Guest Reviews'}
                                </h2>
                            </div>

                            {!user && (
                                <div className="review-eligibility-note">
                                    <span>Have you stayed here? </span>
                                    <button
                                        type="button"
                                        className="review-signin-link"
                                        onClick={() => setAuthModalOpen(true)}
                                    >
                                        Sign in to leave a review
                                    </button>
                                </div>
                            )}

                            {user && reviewEligibility && !reviewEligibility.eligible && (
                                <p className="review-eligibility-note">
                                    {reviewEligibility.reason}
                                </p>
                            )}

                            {user && reviewEligibility?.eligible && (
                                <form className="review-form" onSubmit={handleReviewSubmit}>
                                    <h3>Leave a review for your stay</h3>

                                    <div className="star-rating-row" role="group" aria-label="Star rating">
                                        {[1, 2, 3, 4, 5].map((star) => (
                                            <button
                                                key={star}
                                                type="button"
                                                className={`star-button ${
                                                    star <= reviewRating ? 'active' : ''
                                                }`}
                                                aria-label={`${star} ${
                                                    star === 1 ? 'star' : 'stars'
                                                }`}
                                                aria-pressed={star === reviewRating}
                                                onClick={() => setReviewRating(star)}
                                            >
                                                ★
                                            </button>
                                        ))}
                                        <span className="star-rating-label">
                                            {reviewRating} / 5
                                        </span>
                                    </div>

                                    <textarea
                                        rows={3}
                                        required
                                        minLength={5}
                                        maxLength={1000}
                                        value={reviewComment}
                                        onChange={(e) => {
                                            setReviewComment(e.target.value)
                                            setReviewError('')
                                        }}
                                        placeholder="Share what you loved about your stay..."
                                    />

                                    {reviewError && (
                                        <p className="review-error">{reviewError}</p>
                                    )}
                                    {reviewSuccess && (
                                        <p className="review-success">{reviewSuccess}</p>
                                    )}

                                    <button
                                        type="submit"
                                        className="review-submit-button"
                                        disabled={reviewSubmitting}
                                    >
                                        {reviewSubmitting ? 'Submitting...' : 'Submit review'}
                                    </button>
                                </form>
                            )}

                            {reviewSuccess && !reviewEligibility?.eligible && (
                                <p className="review-success">{reviewSuccess}</p>
                            )}

                            {reviews.length === 0 ? (
                                <p className="reviews-empty">
                                    No reviews yet. Completed-stay guests can share the first review.
                                </p>
                            ) : (
                                <div className="reviews-list">
                                    {reviews.map((review) => (
                                        <article className="review-card" key={review._id}>
                                            <div className="review-card-top">
                                                <strong>
                                                    {review.guest?.name || 'Verified Guest'}
                                                </strong>
                                                <span className="review-stars">
                                                    {'★'.repeat(review.rating)}
                                                    {'☆'.repeat(5 - review.rating)}
                                                </span>
                                            </div>
                                            <p className="review-date">
                                                {new Date(review.createdAt).toLocaleDateString(
                                                    'en-IN',
                                                    {
                                                        day: 'numeric',
                                                        month: 'short',
                                                        year: 'numeric',
                                                    }
                                                )}
                                            </p>
                                            <p className="review-comment">{review.comment}</p>
                                        </article>
                                    ))}
                                </div>
                            )}
                        </section>

                    </section>

                    <aside className="booking-card">
                        <div className="booking-price">
                            <strong>
                                ₹{Number(listing.pricePerNight || 0).toLocaleString('en-IN')}
                            </strong>
                            <span> / night</span>
                        </div>

                        {confirmedBooking ? (
                            <div className="booking-confirmed">
                                <h3>Reservation confirmed</h3>
                                <p>
                                    {confirmedBooking.totalNights}{' '}
                                    {confirmedBooking.totalNights === 1 ? 'night' : 'nights'} ·{' '}
                                    {confirmedBooking.guests}{' '}
                                    {confirmedBooking.guests === 1 ? 'guest' : 'guests'}
                                </p>
                                <p className="booking-confirmed-total">
                                    Total: ₹{Number(confirmedBooking.totalPrice || 0).toLocaleString('en-IN')}
                                </p>
                                <Link to="/bookings" className="booking-link-button">
                                    View my bookings
                                </Link>
                                <button
                                    type="button"
                                    className="booking-secondary-button"
                                    onClick={() => {
                                        setConfirmedBooking(null)
                                        setCheckInDate('')
                                        setCheckOutDate('')
                                    }}
                                >
                                    Book another stay
                                </button>
                            </div>
                        ) : (
                            <form className="booking-form" onSubmit={handleBookingSubmit}>
                                <div className="booking-dates-grid">
                                    <div className="booking-field">
                                        <label htmlFor="booking-checkin">CHECK IN</label>
                                        <input
                                            id="booking-checkin"
                                            type="date"
                                            min={getTodayString()}
                                            value={checkInDate}
                                            onChange={(e) => {
                                                const nextCheckIn = e.target.value
                                                setCheckInDate(nextCheckIn)
                                                setBookingError('')
                                                if (checkOutDate && checkOutDate <= nextCheckIn) {
                                                    setCheckOutDate('')
                                                }
                                            }}
                                            required
                                        />
                                    </div>

                                    <div className="booking-field">
                                        <label htmlFor="booking-checkout">CHECK OUT</label>
                                        <input
                                            id="booking-checkout"
                                            type="date"
                                            min={getNextDayString(checkInDate)}
                                            value={checkOutDate}
                                            onChange={(e) => {
                                                setCheckOutDate(e.target.value)
                                                setBookingError('')
                                            }}
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="booking-field booking-field-guests">
                                    <label htmlFor="booking-guests">GUESTS</label>
                                    <select
                                        id="booking-guests"
                                        value={guests}
                                        onChange={(e) => setGuests(e.target.value)}
                                    >
                                        {Array.from(
                                            { length: Math.max(1, guestCount) },
                                            (_, idx) => idx + 1
                                        ).map((count) => (
                                            <option key={count} value={count}>
                                                {count} {count === 1 ? 'guest' : 'guests'}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {checkingAvailability && (
                                    <p className="availability-status">
                                        Checking availability...
                                    </p>
                                )}

                                {!checkingAvailability && effectiveAvailability?.message && (
                                    <p
                                        className={`availability-status ${
                                            effectiveAvailability.available
                                                ? 'availability-ok'
                                                : 'availability-unavailable'
                                        }`}
                                    >
                                        {effectiveAvailability.message}
                                    </p>
                                )}

                                {calculateNights(checkInDate, checkOutDate) > 0 && (
                                    <div className="booking-breakdown">
                                        <div className="breakdown-row">
                                            <span>
                                                ₹{Number(listing.pricePerNight || 0).toLocaleString('en-IN')} ×{' '}
                                                {calculateNights(checkInDate, checkOutDate)}{' '}
                                                {calculateNights(checkInDate, checkOutDate) === 1
                                                    ? 'night'
                                                    : 'nights'}
                                            </span>
                                            <span>
                                                ₹
                                                {(
                                                    Number(listing.pricePerNight || 0) *
                                                    calculateNights(checkInDate, checkOutDate)
                                                ).toLocaleString('en-IN')}
                                            </span>
                                        </div>
                                        <div className="breakdown-total">
                                            <span>Estimated total</span>
                                            <strong>
                                                ₹
                                                {(
                                                    Number(listing.pricePerNight || 0) *
                                                    calculateNights(checkInDate, checkOutDate)
                                                ).toLocaleString('en-IN')}
                                            </strong>
                                        </div>
                                    </div>
                                )}

                                {bookingError && (
                                    <p className="booking-error">{bookingError}</p>
                                )}

                                <button
                                    className="booking-button"
                                    type="submit"
                                    disabled={
                                        bookingSubmitting ||
                                        (effectiveAvailability && effectiveAvailability.available === false)
                                    }
                                >
                                    {bookingSubmitting
                                        ? 'Reserving...'
                                        : user
                                            ? 'Reserve'
                                            : 'Sign in to reserve'}
                                </button>

                                <p className="booking-footer">
                                    {user
                                        ? 'Final price is verified on the server upon confirmation.'
                                        : 'JWT authentication is required before confirming a reservation.'}
                                </p>
                            </form>
                        )}
                    </aside>

                </div>

            </main>

            <AuthModal
                isOpen={authModalOpen}
                onClose={() => setAuthModalOpen(false)}
                onSuccess={(loggedInUser) => setUser(loggedInUser)}
            />
        </div>
    )
}

export default ListingDetails
