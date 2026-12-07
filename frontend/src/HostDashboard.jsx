import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AuthModal from './AuthModal'
import { API_BASE_URL } from './config'
import { clearAuthSession, getAuthToken, getAuthUser } from './auth'
import './HostDashboard.css'

const LISTINGS_API = `${API_BASE_URL}/api/listings`
const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=900'

const INITIAL_FORM = {
  title: '',
  description: '',
  address: '',
  city: '',
  country: '',
  lat: '',
  lng: '',
  pricePerNight: '',
  propertyType: 'apartment',
  maxGuests: '2',
  bedrooms: '1',
  bathrooms: '1',
  imagesText: '',
}

function parseImageUrls(raw) {
  return raw
    .split(/[\n,]+/)
    .map((url) => url.trim())
    .filter(Boolean)
}

function HostDashboard() {
  const [user, setUser] = useState(() => getAuthUser())
  const [authModalOpen, setAuthModalOpen] = useState(false)

  const [listings, setListings] = useState([])
  const [loading, setLoading] = useState(() => Boolean(getAuthToken()))
  const [listError, setListError] = useState('')

  const [form, setForm] = useState(INITIAL_FORM)
  const [editingId, setEditingId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [deletingId, setDeletingId] = useState('')

  useEffect(() => {
    const token = getAuthToken()
    if (!token) return

    const controller = new AbortController()

    async function loadMyListings() {
      try {
        setListError('')
        const response = await fetch(`${LISTINGS_API}/my-listings`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        })

        const data = await response.json().catch(() => ({}))

        if (response.status === 401) {
          clearAuthSession()
          setUser(null)
          setListings([])
          setListError('Your session expired. Please sign in again.')
          return
        }

        if (!response.ok) {
          throw new Error(data.message || 'Unable to load your properties.')
        }

        setListings(Array.isArray(data.listings) ? data.listings : [])
      } catch (err) {
        if (err.name === 'AbortError') return
        setListError(err.message || 'Unable to load your properties.')
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadMyListings()

    return () => controller.abort()
  }, [user])

  function handleChange(event) {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setFormError('')
    setSuccessMessage('')
  }

  function handleStartEdit(item) {
    setEditingId(item._id)
    setForm({
      title: item.title || '',
      description: item.description || '',
      address: item.location?.address || '',
      city: item.location?.city || '',
      country: item.location?.country || '',
      lat:
        item.location?.coordinates?.lat !== null &&
        item.location?.coordinates?.lat !== undefined
          ? String(item.location.coordinates.lat)
          : '',
      lng:
        item.location?.coordinates?.lng !== null &&
        item.location?.coordinates?.lng !== undefined
          ? String(item.location.coordinates.lng)
          : '',
      pricePerNight: String(item.pricePerNight ?? ''),
      propertyType: item.propertyType || 'apartment',
      maxGuests: String(item.maxGuests ?? '1'),
      bedrooms: String(item.bedrooms ?? '0'),
      bathrooms: String(item.bathrooms ?? '0'),
      imagesText: Array.isArray(item.images) ? item.images.join('\n') : '',
    })
    setFormError('')
    setSuccessMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleCancelEdit() {
    setEditingId('')
    setForm(INITIAL_FORM)
    setFormError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')
    setSuccessMessage('')

    const token = getAuthToken()
    if (!token) {
      setAuthModalOpen(true)
      return
    }

    const price = Number(form.pricePerNight)
    const maxGuests = Number(form.maxGuests)
    const bedrooms = Number(form.bedrooms)
    const bathrooms = Number(form.bathrooms)

    if (!Number.isFinite(price) || price < 1) {
      setFormError('Price per night must be at least ₹1.')
      return
    }
    if (!Number.isInteger(maxGuests) || maxGuests < 1) {
      setFormError('Maximum guests must be a whole number of at least 1.')
      return
    }
    if (!Number.isInteger(bedrooms) || bedrooms < 0) {
      setFormError('Bedrooms must be 0 or more.')
      return
    }
    if (!Number.isFinite(bathrooms) || bathrooms < 0) {
      setFormError('Bathrooms must be 0 or more.')
      return
    }

    const images = parseImageUrls(form.imagesText)

    const hasLat = form.lat.trim() !== ''
    const hasLng = form.lng.trim() !== ''

    if (hasLat !== hasLng) {
      setFormError('Please provide both latitude and longitude, or leave both empty.')
      return
    }

    let coordinates
    if (hasLat && hasLng) {
      const latNum = Number(form.lat)
      const lngNum = Number(form.lng)
      if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
        setFormError('Latitude must be between -90 and 90.')
        return
      }
      if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
        setFormError('Longitude must be between -180 and 180.')
        return
      }
      coordinates = { lat: latNum, lng: lngNum }
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      location: {
        address: form.address.trim(),
        city: form.city.trim(),
        country: form.country.trim(),
        ...(coordinates ? { coordinates } : {}),
      },
      pricePerNight: price,
      propertyType: form.propertyType,
      maxGuests,
      bedrooms,
      bathrooms,
      images,
    }

    try {
      setSubmitting(true)
      const isEditing = Boolean(editingId)
      const url = isEditing ? `${LISTINGS_API}/${editingId}` : LISTINGS_API
      const method = isEditing ? 'PUT' : 'POST'

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      })

      const data = await response.json().catch(() => ({}))

      if (response.status === 401) {
        clearAuthSession()
        setUser(null)
        setAuthModalOpen(true)
        throw new Error('Session expired. Please sign in again.')
      }

      if (!response.ok) {
        throw new Error(data.message || 'Unable to save property.')
      }

      if (isEditing) {
        setListings((prev) =>
          prev.map((item) => (item._id === editingId ? data.listing : item))
        )
        setSuccessMessage('Property updated successfully.')
        setEditingId('')
      } else {
        setListings((prev) => [data.listing, ...prev])
        setSuccessMessage('Property listed successfully.')
      }

      setForm(INITIAL_FORM)
    } catch (err) {
      setFormError(err.message || 'Unable to save property.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(listingId) {
    const token = getAuthToken()
    if (!token) {
      setAuthModalOpen(true)
      return
    }

    if (!window.confirm('Are you sure you want to delete this property?')) {
      return
    }

    try {
      setDeletingId(listingId)
      setListError('')

      const response = await fetch(`${LISTINGS_API}/${listingId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(data.message || 'Unable to delete property.')
      }

      setListings((prev) => prev.filter((item) => item._id !== listingId))
      if (editingId === listingId) {
        handleCancelEdit()
      }
    } catch (err) {
      setListError(err.message || 'Unable to delete property.')
    } finally {
      setDeletingId('')
    }
  }

  function handleLogout() {
    clearAuthSession()
    setUser(null)
    setListings([])
    setEditingId('')
    setForm(INITIAL_FORM)
  }

  return (
    <div className="host-page">
      <header className="host-navbar">
        <Link to="/" className="brand">
          <span className="brand-symbol">✦</span>
          Sapphire<span>IQ</span>
        </Link>

        <div className="host-nav-actions">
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

      <main className="host-container">
        <div className="host-header">
          <span className="eyebrow">SAPPHIREIQ HOSTING</span>
          <h1>Host Dashboard</h1>
          <p>List new properties and manage your existing stays.</p>
        </div>

        {!user ? (
          <div className="host-auth-gate">
            <h2>Sign in to host on SapphireIQ</h2>
            <p>
              Authentication is required to create, edit, or manage your
              property listings.
            </p>
            <button
              type="button"
              className="host-primary-button"
              onClick={() => setAuthModalOpen(true)}
            >
              Sign in to continue
            </button>
          </div>
        ) : (
          <div className="host-grid">
            <section className="host-form-card">
              <div className="host-card-header">
                <h2>{editingId ? 'Edit Property' : 'Add a New Property'}</h2>
                {editingId && (
                  <button
                    type="button"
                    className="host-cancel-edit"
                    onClick={handleCancelEdit}
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              <form className="host-form" onSubmit={handleSubmit}>
                <div className="host-field">
                  <label htmlFor="host-title">Property title</label>
                  <input
                    id="host-title"
                    name="title"
                    type="text"
                    required
                    value={form.title}
                    onChange={handleChange}
                    placeholder="e.g., Sunset Cliffside Villa"
                  />
                </div>

                <div className="host-field">
                  <label htmlFor="host-description">Description</label>
                  <textarea
                    id="host-description"
                    name="description"
                    rows={4}
                    required
                    value={form.description}
                    onChange={handleChange}
                    placeholder="Describe the space, atmosphere, and nearby highlights..."
                  />
                </div>

                <div className="host-field">
                  <label htmlFor="host-address">Address</label>
                  <input
                    id="host-address"
                    name="address"
                    type="text"
                    required
                    value={form.address}
                    onChange={handleChange}
                    placeholder="Street address or neighborhood"
                  />
                </div>

                <div className="host-field-row">
                  <div className="host-field">
                    <label htmlFor="host-city">City</label>
                    <input
                      id="host-city"
                      name="city"
                      type="text"
                      required
                      value={form.city}
                      onChange={handleChange}
                      placeholder="e.g., Goa"
                    />
                  </div>

                  <div className="host-field">
                    <label htmlFor="host-country">Country</label>
                    <input
                      id="host-country"
                      name="country"
                      type="text"
                      required
                      value={form.country}
                      onChange={handleChange}
                      placeholder="e.g., India"
                    />
                  </div>
                </div>

                <div className="host-field-row">
                  <div className="host-field">
                    <label htmlFor="host-lat">Latitude (optional)</label>
                    <input
                      id="host-lat"
                      name="lat"
                      type="number"
                      step="any"
                      min="-90"
                      max="90"
                      value={form.lat}
                      onChange={handleChange}
                      placeholder="e.g., 15.2993"
                    />
                  </div>

                  <div className="host-field">
                    <label htmlFor="host-lng">Longitude (optional)</label>
                    <input
                      id="host-lng"
                      name="lng"
                      type="number"
                      step="any"
                      min="-180"
                      max="180"
                      value={form.lng}
                      onChange={handleChange}
                      placeholder="e.g., 74.1240"
                    />
                  </div>
                </div>

                <div className="host-field-row">
                  <div className="host-field">
                    <label htmlFor="host-price">Price per night (₹)</label>
                    <input
                      id="host-price"
                      name="pricePerNight"
                      type="number"
                      min="1"
                      required
                      value={form.pricePerNight}
                      onChange={handleChange}
                      placeholder="4500"
                    />
                  </div>

                  <div className="host-field">
                    <label htmlFor="host-type">Property type</label>
                    <select
                      id="host-type"
                      name="propertyType"
                      value={form.propertyType}
                      onChange={handleChange}
                    >
                      <option value="apartment">Apartment</option>
                      <option value="house">House</option>
                      <option value="villa">Villa</option>
                      <option value="hotel">Hotel</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="host-field-row host-field-row-3">
                  <div className="host-field">
                    <label htmlFor="host-guests">Max guests</label>
                    <input
                      id="host-guests"
                      name="maxGuests"
                      type="number"
                      min="1"
                      required
                      value={form.maxGuests}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="host-field">
                    <label htmlFor="host-bedrooms">Bedrooms</label>
                    <input
                      id="host-bedrooms"
                      name="bedrooms"
                      type="number"
                      min="0"
                      required
                      value={form.bedrooms}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="host-field">
                    <label htmlFor="host-bathrooms">Bathrooms</label>
                    <input
                      id="host-bathrooms"
                      name="bathrooms"
                      type="number"
                      min="0"
                      step="0.5"
                      required
                      value={form.bathrooms}
                      onChange={handleChange}
                    />
                  </div>
                </div>

                <div className="host-field">
                  <label htmlFor="host-images">Property image URLs</label>
                  <textarea
                    id="host-images"
                    name="imagesText"
                    rows={3}
                    value={form.imagesText}
                    onChange={handleChange}
                    placeholder="Paste one or more image URLs (separated by commas or new lines)"
                  />
                  <small className="host-field-hint">
                    Direct file upload storage is not configured; provide public
                    image URLs (optional).
                  </small>
                </div>

                {formError && <p className="host-error">{formError}</p>}
                {successMessage && (
                  <p className="host-success">{successMessage}</p>
                )}

                <button
                  type="submit"
                  className="host-primary-button"
                  disabled={submitting}
                >
                  {submitting
                    ? editingId
                      ? 'Saving changes...'
                      : 'Publishing property...'
                    : editingId
                      ? 'Save property changes'
                      : 'Publish property'}
                </button>
              </form>
            </section>

            <section className="host-listings-section">
              <div className="host-listings-header">
                <h2>Your Properties ({listings.length})</h2>
              </div>

              {loading && (
                <p className="host-status">Loading your properties...</p>
              )}

              {listError && <p className="host-error">{listError}</p>}

              {!loading && !listError && listings.length === 0 && (
                <div className="host-empty">
                  <p>You have not listed any properties yet.</p>
                </div>
              )}

              {!loading && listings.length > 0 && (
                <div className="host-listings-list">
                  {listings.map((item) => {
                    const image =
                      Array.isArray(item.images) && item.images.length > 0
                        ? item.images[0]
                        : FALLBACK_IMAGE
                    const location = [
                      item.location?.city,
                      item.location?.country,
                    ]
                      .filter(Boolean)
                      .join(', ')

                    return (
                      <article className="host-listing-card" key={item._id}>
                        <div className="host-listing-image">
                          <img
                            src={image}
                            alt={item.title}
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.onerror = null
                              e.currentTarget.src = FALLBACK_IMAGE
                            }}
                          />
                        </div>

                        <div className="host-listing-body">
                          <div className="host-listing-top">
                            <h3>{item.title}</h3>
                            <span className="host-type-badge">
                              {item.propertyType || 'other'}
                            </span>
                          </div>

                          <p className="host-listing-location">
                            {location || 'Location not specified'}
                          </p>

                          <p className="host-listing-meta">
                            ₹
                            {Number(item.pricePerNight || 0).toLocaleString(
                              'en-IN'
                            )}{' '}
                            / night · {item.maxGuests} guests · {item.bedrooms}{' '}
                            bd · {item.bathrooms} ba
                          </p>

                          <div className="host-listing-actions">
                            <Link
                              to={`/listings/${item._id}`}
                              className="host-action-link"
                            >
                              View details
                            </Link>
                            <button
                              type="button"
                              className="host-action-edit"
                              onClick={() => handleStartEdit(item)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="host-action-delete"
                              disabled={deletingId === item._id}
                              onClick={() => handleDelete(item._id)}
                            >
                              {deletingId === item._id
                                ? 'Deleting...'
                                : 'Delete'}
                            </button>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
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

export default HostDashboard
