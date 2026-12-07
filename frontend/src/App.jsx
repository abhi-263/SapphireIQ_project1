
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AuthModal from './AuthModal'
import PropertyMap from './PropertyMap'
import { API_BASE_URL } from './config'
import { clearAuthSession, getAuthUser } from './auth'
import './App.css'

const API_URL = `${API_BASE_URL}/api/listings`

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=900'

function App() {
  const [stays, setStays] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [city, setCity] = useState('')
  const [guests, setGuests] = useState('2')
  const [viewMode, setViewMode] = useState('list')

  const [user, setUser] = useState(() => getAuthUser())
  const [authModalOpen, setAuthModalOpen] = useState(false)

  // Fetch all properties when homepage loads
  useEffect(() => {
    fetchListings()
  }, [])

  // Get all listings from backend
  async function fetchListings() {
    try {
      setLoading(true)
      setError('')

      const response = await fetch(API_URL)

      if (!response.ok) {
        throw new Error('Unable to fetch properties')
      }

      const data = await response.json()

      if (!Array.isArray(data.listings)) {
        throw new Error('Invalid server response')
      }

      setStays(data.listings)
    } catch (err) {
      console.error('Listing error:', err)
      setError(
        'Unable to load properties. Please check your backend server.'
      )
    } finally {
      setLoading(false)
    }
  }

  // Search properties
  async function handleSearch(event) {
    event.preventDefault()

    try {
      setLoading(true)
      setError('')

      const params = new URLSearchParams()

      if (city.trim()) {
        params.append('city', city.trim())
      }

      params.append('guests', guests)

      const response = await fetch(
        `${API_URL}/search?${params.toString()}`
      )

      if (!response.ok) {
        throw new Error('Search request failed')
      }

      const data = await response.json()

      if (!Array.isArray(data.listings)) {
        throw new Error('Invalid search response')
      }

      setStays(data.listings)
    } catch (err) {
      console.error('Search error:', err)
      setError('Unable to search properties. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // Reset search
  function handleReset() {
    setCity('')
    setGuests('2')
    fetchListings()
  }

  return (
    <div className="app">

      {/* Navigation */}
      <header className="navbar">
        <Link className="brand" to="/">
          <span className="brand-symbol">✦</span>
          Sapphire<span>IQ</span>
        </Link>

        <nav className="nav-links">
          <a href="#stays">Explore stays</a>
          <a href="#about">About us</a>
        </nav>

        <div className="nav-actions">
          <Link className="host-button" to="/host">
            Become a Host
          </Link>

          <Link className="host-button" to="/bookings">
            My bookings
          </Link>

          <button
            className="profile-button"
            type="button"
            aria-label={user ? 'Sign out' : 'Sign in'}
            onClick={() => {
              if (user) {
                clearAuthSession()
                setUser(null)
              } else {
                setAuthModalOpen(true)
              }
            }}
          >
            {user ? `Sign out (${user.name?.split(' ')[0] || 'User'})` : 'Sign in'}
          </button>
        </div>
      </header>

      <main>

        {/* Hero Section */}
        <section className="hero-section">
          <div className="hero-content">

            <span className="eyebrow">
              YOUR NEXT JOURNEY STARTS HERE
            </span>

            <h1>
              Find your place
              <br />
              in the <span>world.</span>
            </h1>

            <p>
              Discover exceptional stays, unique spaces and unforgettable
              experiences around the world.
            </p>

            {/* Search Form */}
            <form className="search-box" onSubmit={handleSearch}>

              <div className="search-field">
                <label htmlFor="destination">WHERE</label>

                <input
                  id="destination"
                  type="text"
                  placeholder="Search destinations"
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                />
              </div>

              <div className="search-field">
                <label htmlFor="checkin">CHECK IN</label>

                <input
                  id="checkin"
                  type="date"
                  name="checkin"
                />
              </div>

              <div className="search-field">
                <label htmlFor="checkout">CHECK OUT</label>

                <input
                  id="checkout"
                  type="date"
                  name="checkout"
                />
              </div>

              <div className="search-field">
                <label htmlFor="guests">GUESTS</label>

                <select
                  id="guests"
                  value={guests}
                  onChange={(event) => setGuests(event.target.value)}
                >
                  <option value="1">1 guest</option>
                  <option value="2">2 guests</option>
                  <option value="3">3 guests</option>
                  <option value="4">4 guests</option>
                  <option value="5">5+ guests</option>
                </select>
              </div>

              <button
                type="submit"
                className="search-button"
                aria-label="Search properties"
              >
                ⌕
              </button>

            </form>
          </div>
        </section>

        {/* Property Listings */}
        <section className="stays-section" id="stays">

          <div className="section-heading">
            <div>
              <span className="eyebrow">
                HANDPICKED FOR YOU
              </span>

              <h2>Discover beautiful stays</h2>

              <p>
                Places that make every journey memorable.
              </p>
            </div>

            <div className="section-controls">
              <div className="view-toggle" role="group" aria-label="View mode">
                <button
                  type="button"
                  className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
                  aria-pressed={viewMode === 'list'}
                  onClick={() => setViewMode('list')}
                >
                  List
                </button>
                <button
                  type="button"
                  className={`view-toggle-btn ${viewMode === 'map' ? 'active' : ''}`}
                  aria-pressed={viewMode === 'map'}
                  onClick={() => setViewMode('map')}
                >
                  Map
                </button>
              </div>

              <button
                className="view-all"
                type="button"
                onClick={handleReset}
              >
                Explore all stays →
              </button>
            </div>
          </div>

          {/* Loading */}
          {loading && (
            <p className="listing-message">
              Loading properties...
            </p>
          )}

          {/* Error */}
          {error && (
            <p className="listing-message error-message">
              {error}
            </p>
          )}

          {/* No Results */}
          {!loading && !error && stays.length === 0 && (
            <p className="listing-message">
              No properties found. Try another destination.
            </p>
          )}

          {/* Property Cards or Interactive Map */}
          {!loading && !error && stays.length > 0 && viewMode === 'map' && (
            <PropertyMap stays={stays} />
          )}

          {!loading && !error && stays.length > 0 && viewMode === 'list' && (
            <div className="stays-grid">

              {stays.map((stay) => {
                const image =
                  Array.isArray(stay.images) && stay.images.length > 0
                    ? stay.images[0]
                    : FALLBACK_IMAGE

                const location = [
                  stay.location?.city,
                  stay.location?.country,
                ]
                  .filter(Boolean)
                  .join(', ')

                const price = Number(stay.pricePerNight || 0)

                return (
                  <Link
                    to={`/listings/${stay._id}`}
                    className="stay-card"
                    key={stay._id}
                  >

                    <div className="stay-image">
                      <img
                        src={image}
                        alt={stay.title}
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.onerror = null
                          event.currentTarget.src = FALLBACK_IMAGE
                        }}
                      />

                      <span className="stay-tag">
                        {stay.propertyType || 'Property'}
                      </span>

                      <span
                        className="heart-button"
                        aria-hidden="true"
                      >
                        ♡
                      </span>
                    </div>

                    <div className="stay-info">

                      <div className="stay-title-row">
                        <h3>{stay.title}</h3>
                        <span>New</span>
                      </div>

                      <p>
                        {location || 'Location not specified'}
                      </p>

                      <div className="stay-price">
                        <strong>
                          ₹{price.toLocaleString('en-IN')}
                        </strong>
                        {' '}
                        <span>night</span>
                      </div>

                    </div>

                  </Link>
                )
              })}

            </div>
          )}

        </section>

        {/* Bottom Banner */}
        <section className="bottom-banner" id="about">
          <div>
            <span className="eyebrow">
              SAPPHIREIQ EXPERIENCES
            </span>

            <h2>
              Travel differently.
              <br />
              Stay exceptionally.
            </h2>
          </div>

          <p>
            Find spaces that inspire you, wherever life takes you.
          </p>
        </section>

      </main>

      {/* Footer */}
      <footer>
        <Link className="brand" to="/">
          <span className="brand-symbol">✦</span>
          Sapphire<span>IQ</span>
        </Link>

        <p>
          © 2026 SapphireIQ. Find your place in the world.
        </p>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(loggedInUser) => setUser(loggedInUser)}
      />

    </div>
  )
}

export default App
