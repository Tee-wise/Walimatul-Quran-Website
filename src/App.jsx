import { useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Images,
  ShieldCheck,
  Search,
  Download,
  X
} from "lucide-react";
import "./App.css";
import Admin from "./Admin.jsx";

const API_URL = "";

export default function App() {
  const [code, setCode] = useState("");
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [gallery, setGallery] = useState(false);

  const [photos, setPhotos] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedPhoto, setSelectedPhoto] = useState(null);

  if (window.location.pathname === "/admin") {
    return <Admin />;
  }

  async function verifyCode(event) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/access/verify`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to verify this code.");
      }

      setAuthorized(true);
    } catch (err) {
      setError(err.message || "Could not connect to the server.");
    } finally {
      setLoading(false);
    }
  }

  async function continueToGallery() {
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/gallery`, {
        credentials: "include"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to open the gallery.");
      }

      setPhotos(data.photos || []);
      setGallery(true);
    } catch (err) {
      setError(err.message || "Could not open the gallery.");
    } finally {
      setLoading(false);
    }
  }

  const categories = [
    "All",
    ...new Set(photos.map((photo) => photo.category).filter(Boolean))
  ];

  const filteredPhotos = photos.filter((photo) => {
    const matchesSearch =
      photo.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      photo.category?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesCategory =
      selectedCategory === "All" ||
      photo.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  return (
    <main className="page-shell">
      <header className="site-header">
        <div className="brand-mark"><BookOpen size={23} /></div>
        <div>
          <p className="brand-name">ISLAMIC GRADUATION</p>
          <p className="brand-subtitle">Walimatul Qur’an Celebration</p>
        </div>
      </header>

      {!authorized ? (
        <section className="access-card">
          <div className="ornament"><BookOpen size={30} /></div>
          <p className="eyebrow">A MOMENT WORTH REMEMBERING</p>
          <h1>Memories of a<br /><span>Beautiful Journey</span></h1>
          <p className="intro">
            Enter your authorized access code to view the celebration pictures.
          </p>

          <form onSubmit={verifyCode}>
            <label htmlFor="access-code">Authorized access code</label>
            <input
              id="access-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="WQ-XXXXXXXXXXXX-..."
              autoComplete="off"
              required
              maxLength={100}
            />

            {error && <p className="error-message" role="alert">{error}</p>}

            <button className="primary-button" disabled={loading}>
              {loading ? "Checking code..." : "Verify access"}
              {!loading && <ArrowRight size={18} />}
            </button>
          </form>

          <p className="secure-note">
            <ShieldCheck size={15} /> Secure authorized access
          </p>
        </section>
      ) : !gallery ? (
        <section className="congrats-card" aria-live="polite">
          <div className="ornament"><BookOpen size={34} /></div>
          <p className="eyebrow">A SPECIAL CELEBRATION</p>
          <h1>CONGRATULATIONS!</h1>
          <h2>On Your Walimatul Qur’an</h2>
          <p className="blessing">
            May Allah bless this beautiful milestone, accept the recitation
            of the Holy Qur’an, and grant you abundant barakah, wisdom, and success.
          </p>
          <p className="access-confirmation">
            <ShieldCheck size={18} /> Your authorized access has been confirmed.
          </p>

          {error && <p className="error-message" role="alert">{error}</p>}

          <button
            className="primary-button"
            onClick={continueToGallery}
            disabled={loading}
          >
            {loading ? "Opening pictures..." : "Continue to Pictures"}
            {!loading && <Images size={19} />}
          </button>
        </section>
      ) : (
        <section className="gallery-section">
          <div className="gallery-heading">
            <p className="eyebrow">YOUR MEMORIES AWAIT</p>
            <h1>Celebration Gallery</h1>
            <p className="intro">
              Relive the beautiful moments of the Walimatul Qur’an celebration.
            </p>
          </div>

          <div className="gallery-controls">
            <div className="gallery-search">
              <Search size={18} />
              <input
                type="search"
                placeholder="Search photos..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
            </div>

            <select
              value={selectedCategory}
              onChange={(event) => setSelectedCategory(event.target.value)}
              aria-label="Filter photos by category"
            >
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>

          <p className="gallery-count">
            {filteredPhotos.length} photo(s) available
          </p>

          {filteredPhotos.length === 0 ? (
            <div className="gallery-empty">
              <Images size={38} />
              <h2>
                {photos.length === 0
                  ? "No photos available yet"
                  : "No matching photos found"}
              </h2>
              <p>
                {photos.length === 0
                  ? "Please check again when photos have been uploaded."
                  : "Try another search term or category."}
              </p>
            </div>
          ) : (
            <div className="gallery-grid">
              {filteredPhotos.map((photo) => (
                <article className="gallery-photo-card" key={photo.id}>
                  <img
                    src={`${API_URL}/api/photos/${photo.id}/preview`}
                    alt={photo.title}
                    loading="lazy"
                    onClick={() => setSelectedPhoto(photo)}
                    className="clickable-gallery-image"
                  />

                  <div className="gallery-photo-info">
                    <div>
                      <h3>{photo.title}</h3>
                      <p>{photo.category}</p>
                    </div>

                    <a
                      className="download-button"
                      href={`${API_URL}/api/photos/${photo.id}/download`}
                    >
                      <Download size={17} />
                      Download
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}

          {selectedPhoto && (
            <div
              className="photo-modal"
              onClick={() => setSelectedPhoto(null)}
            >
              <div
                className="photo-modal-content"
                onClick={(event) => event.stopPropagation()}
              >
                <button
                  type="button"
                  className="photo-modal-close"
                  onClick={() => setSelectedPhoto(null)}
                  aria-label="Close photo preview"
                >
                  <X size={24} />
                </button>

                <img
                  src={`${API_URL}/api/photos/${selectedPhoto.id}/preview`}
                  alt={selectedPhoto.title}
                />

                <div className="photo-modal-details">
                  <div>
                    <h2>{selectedPhoto.title}</h2>
                    <p>{selectedPhoto.category}</p>
                  </div>

                  <a
                    className="download-button"
                    href={`${API_URL}/api/photos/${selectedPhoto.id}/download`}
                  >
                    <Download size={17} />
                    Download original
                  </a>
                </div>
              </div>
            </div>
          )}
          
          <button
            className="gallery-back-button"
            onClick={() => {
              setGallery(false);
              setError("");
            }}
          >
            <ArrowLeft size={17} /> Back
          </button>
        </section>
      )}

      <footer>
        <span>بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</span>
        <p>Celebrating knowledge, faith, and a beautiful journey.</p>
      </footer>
    </main>
  );
}
