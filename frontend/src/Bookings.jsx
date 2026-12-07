import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AuthModal from './AuthModal'
import { API_BASE_URL } from './config'
import { clearAuthSession, getAuthToken, getAuthUser } from './auth'
import './Bookings.css'

const BOOKINGS_API = `${API_BASE_URL}/api/bookings`
const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=900'

function formatDate(dateValue) {
  if (!dateValue) return 'N/A'
  return new Date(dateValue).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function Bookings() {
  const [user, setUser] = useState(() => getAuthUser())
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(() => Boolean(getAuthToken()))
  const [error, setError] = useState('')
  const [cancellingId, setCancellingId] = useState('')

  useEffect(() => {
    const token = getAuthToken()
    if (!token) {
      return
    }

    const controller = new AbortController()

    async function loadBookings() {
      try {
        setError('')

        const response = await fetch(`${BOOKINGS_API}/my-bookings`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        })

        const data = await response.json().catch(() => ({}))

        if (response.status === 401) {
          clearAuthSession()
          setUser(null)
          setBookings([])
          setError('Your session expired. Please sign in again.')
          return
        }

        if (!response.ok) {
          throw new Error(data.message || 'Unable to load bookings.')
        }

        setBookings(Array.isArray(data.bookings) ? data.bookings : [])
      } catch (err) {
        if (err.name === 'AbortError') return
        setError(err.message || 'Unable to load your bookings.')
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadBookings()

    return () => controller.abort()
  }, [user])

  async function handleCancelBooking(bookingId) {
    const token = getAuthToken()
    if (!token) {
      setAuthModalOpen(true)
      return
    }

    try {
      setCancellingId(bookingId)
      setError('')

      const response = await fetch(`${BOOKINGS_API}/${bookingId}/cancel`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data.message || 'Unable to cancel booking.')
      }

      setBookings((prev) =>
        prev.map((item) =>
          item._id === bookingId ? { ...item, status: 'cancelled' } : item
        )
      )
    } catch (err) {
      setError(err.message || 'Unable to cancel booking.')
    } finally {
      setCancellingId('')
    }
  }

  function handleLogout() {
    clearAuthSession()
    setUser(null)
    setBookings([])
  }

  return (
    <div className="bookings-page">
      <header className="bookings-navbar">
        <Link to="/" className="brand">
          <span className="brand-symbol">✦</span>
          Sapphire<span>IQ</span>
        </Link>

        <div className="bookings-nav-actions">
          <Link to="/host" className="nav-pill-link">
            Become a Host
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

      <main className="bookings-container">
        <div className="bookings-header">
          <span className="eyebrow">YOUR RESERVATIONS</span>
          <h1>My Bookings</h1>
          <p>View your upcoming stays, reservation totals, and cancellations.</p>
        </div>

        {!user && !loading && (
          <div className="bookings-empty">
            <h2>Sign in to view your bookings</h2>
            <p>Access your reservation history and manage upcoming trips.</p>
            <button
              type="button"
              className="bookings-primary-button"
              onClick={() => setAuthModalOpen(true)}
            >
              Sign in
            </button>
          </div>
        )}

        {user && loading && (
          <p className="bookings-status">Loading your bookings...</p>
        )}

        {error && <p className="bookings-error">{error}</p>}

        {user && !loading && !error && bookings.length === 0 && (
          <div className="bookings-empty">
            <h2>No bookings yet</h2>
            <p>Explore our curated stays to plan your next trip.</p>
            <Link to="/" className="bookings-primary-button">
              Explore stays
            </Link>
          </div>
        )}

        {user && !loading && bookings.length > 0 && (
          <div className="bookings-list">
            {bookings.map((booking) => {
              const listing = booking.listing || {}
              const image =
                Array.isArray(listing.images) && listing.images.length > 0
                  ? listing.images[0]
                  : FALLBACK_IMAGE
              const location = [listing.location?.city, listing.location?.country]
                .filter(Boolean)
                .join(', ')

              return (
                <article className="booking-item" key={booking._id}>
                  <Link
                    to={`/listings/${listing._id || ''}`}
                    className="booking-item-image"
                  >
                    <img
                      src={image}
                      alt={listing.title || 'Booked property'}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.onerror = null
                        e.currentTarget.src = FALLBACK_IMAGE
                      }}
                    />
                  </Link>

                  <div className="booking-item-content">
                    <div className="booking-item-top">
                      <div>
                        <Link
                          to={`/listings/${listing._id || ''}`}
                          className="booking-item-title"
                        >
                          {listing.title || 'Property'}
                        </Link>
                        <p className="booking-item-location">
                          {location || 'Location not specified'}
                        </p>
                      </div>

                      <span
                        className={`booking-status-badge ${
                          booking.status === 'cancelled'
                            ? 'status-cancelled'
                            : 'status-confirmed'
                        }`}
                      >
                        {booking.status}
                      </span>
                    </div>

                    <div className="booking-item-meta">
                      <span>
                        Check-in: <strong>{formatDate(booking.checkInDate)}</strong>
                      </span>
                      <span>
                        Check-out: <strong>{formatDate(booking.checkOutDate)}</strong>
                      </span>
                      <span>
                        Guests: <strong>{booking.guests}</strong>
                      </span>
                      <span>
                        Nights: <strong>{booking.totalNights}</strong>
                      </span>
                      <span>
                        Host: <strong>{booking.host?.name || 'SapphireIQ Host'}</strong>
                      </span>
                    </div>

                    <div className="booking-item-footer">
                      <div className="booking-item-total">
                        Total:{' '}
                        <strong>
                          ₹{Number(booking.totalPrice || 0).toLocaleString('en-IN')}
                        </strong>
                      </div>

                      {booking.status === 'confirmed' && (
                        <button
                          type="button"
                          className="cancel-booking-button"
                          disabled={cancellingId === booking._id}
                          onClick={() => handleCancelBooking(booking._id)}
                        >
                          {cancellingId === booking._id
                            ? 'Cancelling...'
                            : 'Cancel booking'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </main>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(loggedInUser) => {
          setLoading(true)
          setUser(loggedInUser)
        }}
      />
    </div>
  )
}

export default Bookings
