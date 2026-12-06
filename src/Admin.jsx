import { useEffect, useState } from "react";
import {
  ShieldCheck,
  LogOut,
  Images,
  Upload,
  Trash2,
  RefreshCw,
  Pencil,
  Save,
  X,
  KeyRound,
  Copy,
  Ban,
  BarChart3,
  Activity
} from "lucide-react";
import "./Admin.css";

const CATEGORIES = [
  "Walimatul Qur’an",
  "Graduation",
  "Students",
  "Family",
  "Ceremony"
];

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...options.headers
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "The request could not be completed.");
  }

  return data;
}

function formatDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString();
}

export default function Admin() {
  const [password, setPassword] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [savingPhotoId, setSavingPhotoId] = useState(null);
  const [deactivatingId, setDeactivatingId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [photos, setPhotos] = useState([]);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Walimatul Qur’an");
  const [photoFile, setPhotoFile] = useState(null);

  const [analytics, setAnalytics] = useState(null);
  const [accessCodes, setAccessCodes] = useState([]);
  const [accessHistory, setAccessHistory] = useState([]);

  const [codeLabel, setCodeLabel] = useState("Walimatul Qur’an guest");
  const [creatingCode, setCreatingCode] = useState(false);
  const [newAccessCode, setNewAccessCode] = useState("");

  const [editingPhotoId, setEditingPhotoId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState("");

  async function loadPhotos() {
    const data = await apiRequest("/api/admin/photos");
    setPhotos(data.photos || []);
  }

  async function loadAnalytics() {
    const data = await apiRequest("/api/admin/analytics");
    setAnalytics(data.analytics || null);
  }

  async function loadAccessCodes() {
    const data = await apiRequest("/api/admin/access-codes");
    setAccessCodes(data.codes || []);
  }

  async function loadAccessHistory() {
    const data = await apiRequest("/api/admin/access-history");
    setAccessHistory(data.events || []);
  }

  async function refreshDashboard() {
    setError("");

    const results = await Promise.allSettled([
      loadPhotos(),
      loadAnalytics(),
      loadAccessCodes(),
      loadAccessHistory()
    ]);

    const failed = results.filter((result) => result.status === "rejected");

    if (failed.length > 0) {
      setError(
        failed.map((result) => result.reason?.message || "Could not load dashboard data.").join(" ")
      );
    }
  }

  useEffect(() => {
    async function checkAdmin() {
      try {
        const data = await apiRequest("/api/admin/status");
        const loggedIn = data.authenticated === true;

        setAuthenticated(loggedIn);

        if (loggedIn) {
          await refreshDashboard();
        }
      } catch {
        setError("Could not connect to the server.");
      } finally {
        setChecking(false);
      }
    }

    checkAdmin();
  }, []);

  async function handleLogin(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      await apiRequest("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ password })
      });

      setAuthenticated(true);
      setPassword("");
      setSuccess("Welcome back, Administrator.");

      await refreshDashboard();
    } catch (err) {
      setError(err.message || "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    setError("");
    setSuccess("");

    try {
      await apiRequest("/api/admin/logout", {
        method: "POST"
      });

      setAuthenticated(false);
      setPhotos([]);
      setAnalytics(null);
      setAccessCodes([]);
      setAccessHistory([]);
      setNewAccessCode("");
      setSuccess("");
    } catch (err) {
      setError(err.message || "Could not log out.");
    }
  }

  async function handleUpload(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!photoFile) {
      setError("Please select a photo first.");
      return;
    }

    const formData = new FormData();
    formData.append("photo", photoFile);
    formData.append("title", title);
    formData.append("category", category);

    setUploading(true);

    try {
      await apiRequest("/api/admin/photos", {
        method: "POST",
        body: formData
      });

      setSuccess("Photo uploaded successfully!");
      setTitle("");
      setPhotoFile(null);
      event.target.reset();

      await refreshDashboard();
    } catch (err) {
      setError(err.message || "Could not upload photo.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id) {
    const confirmed = window.confirm(
      "Are you sure you want to permanently delete this photo?"
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setDeletingId(id);

    try {
      await apiRequest(`/api/admin/photos/${id}`, {
        method: "DELETE"
      });

      setSuccess("Photo deleted successfully.");
      await refreshDashboard();
    } catch (err) {
      setError(err.message || "Could not delete photo.");
    } finally {
      setDeletingId(null);
    }
  }

  function startEditing(photo) {
    setEditingPhotoId(photo.id);
    setEditTitle(photo.title || "");
    setEditCategory(photo.category || "Walimatul Qur’an");
  }

  function cancelEditing() {
    setEditingPhotoId(null);
    setEditTitle("");
    setEditCategory("");
  }

  async function handleSavePhoto(id) {
    setError("");
    setSuccess("");
    setSavingPhotoId(id);

    try {
      await apiRequest(`/api/admin/photos/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          title: editTitle,
          category: editCategory
        })
      });

      setSuccess("Photo details updated successfully.");
      cancelEditing();
      await refreshDashboard();
    } catch (err) {
      setError(err.message || "Could not update photo.");
    } finally {
      setSavingPhotoId(null);
    }
  }

  async function handleCreateCode(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setNewAccessCode("");
    setCreatingCode(true);

    try {
      const data = await apiRequest("/api/admin/access-codes", {
        method: "POST",
        body: JSON.stringify({ label: codeLabel })
      });

      setNewAccessCode(data.code || "");
      setSuccess("Access code created. Copy and save it now.");
      await loadAccessCodes();
    } catch (err) {
      setError(err.message || "Could not create access code.");
    } finally {
      setCreatingCode(false);
    }
  }

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(newAccessCode);
      setSuccess("Access code copied to clipboard.");
    } catch {
      setError("Could not copy automatically. Please select and copy the code.");
    }
  }

  async function handleDeactivateCode(id) {
    const confirmed = window.confirm(
      "Deactivate this access code? Guests will no longer be able to use it."
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");
    setDeactivatingId(id);

    try {
      await apiRequest(`/api/admin/access-codes/${id}/deactivate`, {
        method: "PATCH"
      });

      setSuccess("Access code deactivated.");
      await loadAccessCodes();
    } catch (err) {
      setError(err.message || "Could not deactivate access code.");
    } finally {
      setDeactivatingId(null);
    }
  }

  if (checking) {
    return (
      <main className="admin-page">
        Checking administrator access...
      </main>
    );
  }

  return (
    <main className="admin-page">
      { !authenticated ? (
        <section className="admin-card">
          <div className="admin-icon">
            <ShieldCheck size={32} />
          </div>

          <p className="admin-eyebrow">PRIVATE ADMINISTRATION</p>
          <h1>Administrator Login</h1>
          <p>Sign in to manage the Walimatul Qur’an gallery.</p>

          <form onSubmit={handleLogin}>
            <label htmlFor="admin-password">Admin password</label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your admin password"
              autoComplete="current-password"
              required
            />

            {error && <p className="admin-error" role="alert">{error}</p>}

            <button type="submit" disabled={loading}>
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>
        </section>
      ) : (
        <section className="admin-dashboard">
          <header className="admin-topbar">
            <div>
              <p className="admin-eyebrow">WALIMATUL QUR’AN</p>
              <h1>Admin Dashboard</h1>
            </div>

            <button className="admin-logout" onClick={handleLogout}>
              <LogOut size={17} /> Log out
            </button>
          </header>

          {error && <p className="admin-error" role="alert">{error}</p>}
          {success && <p className="admin-success" role="status">{success}</p>}

          <div className="admin-welcome">
            <Images size={30} />
            <div>
              <h2>Welcome, Administrator</h2>
              <p>Manage your Walimatul Qur’an photos and guest access here.</p>
            </div>
          </div>

          {/* DASHBOARD ANALYTICS */}
          <section className="admin-section">
            <div className="admin-section-heading">
              <h2><BarChart3 size={21} /> Gallery analytics</h2>

              <button
                type="button"
                className="admin-refresh"
                onClick={refreshDashboard}
              >
                <RefreshCw size={16} /> Refresh data
              </button>
            </div>

            <div className="admin-stats-grid">
              <article className="admin-stat-card">
                <Images size={22} />
                <p>Total photos</p>
                <strong>{analytics?.totalPhotos ?? photos.length}</strong>
              </article>

              <article className="admin-stat-card">
                <KeyRound size={22} />
                <p>Total access codes</p>
                <strong>{analytics?.totalCodes ?? accessCodes.length}</strong>
              </article>

              <article className="admin-stat-card">
                <ShieldCheck size={22} />
                <p>Active access codes</p>
                <strong>{analytics?.activeCodes ?? 0}</strong>
              </article>

              <article className="admin-stat-card">
                <Activity size={22} />
                <p>Successful visits</p>
                <strong>{analytics?.successfulAccess ?? 0}</strong>
              </article>

              <article className="admin-stat-card">
                <Activity size={22} />
                <p>Denied attempts</p>
                <strong>{analytics?.deniedAccess ?? 0}</strong>
              </article>
            </div>
          </section>

          {/* PHOTO UPLOAD */}
          <section className="admin-section">
            <h2><Upload size={21} /> Upload a new photo</h2>

            <form className="upload-form" onSubmit={handleUpload}>
              <label htmlFor="photo-title">Photo title</label>
              <input
                id="photo-title"
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Enter photo title"
                maxLength={180}
                required
              />

              <label htmlFor="photo-category">Photo category</label>
              <select
                id="photo-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                required
              >
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>

              <label htmlFor="photo-file">Choose photo</label>
              <input
                id="photo-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) =>
                  setPhotoFile(event.target.files?.[0] || null)
                }
                required
              />

              <p className="upload-hint">
                JPEG, PNG or WebP. Maximum file size: 15 MB.
              </p>

              <button type="submit" disabled={uploading}>
                <Upload size={17} />
                {uploading ? "Uploading..." : "Upload photo"}
              </button>
            </form>
          </section>

          {/* PHOTO MANAGEMENT */}
          <section className="admin-section">
            <div className="admin-section-heading">
              <h2><Images size={21} /> Uploaded photos ({photos.length})</h2>

              <button
                type="button"
                className="admin-refresh"
                onClick={loadPhotos}
              >
                <RefreshCw size={16} /> Refresh
              </button>
            </div>

            {photos.length === 0 ? (
              <p className="admin-empty">
                No photos uploaded yet. Your uploaded photos will appear here.
              </p>
            ) : (
              <div className="admin-photo-grid">
                {photos.map((photo) => (
                  <article className="admin-photo-card" key={photo.id}>
                    <img
                      src={`/api/photos/${photo.id}/preview`}
                      alt={photo.title}
                      loading="lazy"
                    />

                    <div className="admin-photo-details">
                      {editingPhotoId === photo.id ? (
                        <div className="admin-edit-form">
                          <label htmlFor={`edit-title-${photo.id}`}>
                            Photo title
                          </label>
                          <input
                            id={`edit-title-${photo.id}`}
                            value={editTitle}
                            onChange={(event) => setEditTitle(event.target.value)}
                            maxLength={180}
                          />

                          <label htmlFor={`edit-category-${photo.id}`}>
                            Category
                          </label>
                          <select
                            id={`edit-category-${photo.id}`}
                            value={editCategory}
                            onChange={(event) => setEditCategory(event.target.value)}
                          >
                            {CATEGORIES.map((item) => (
                              <option key={item} value={item}>{item}</option>
                            ))}
                          </select>

                          <div className="admin-action-row">
                            <button
                              type="button"
                              className="admin-save"
                              onClick={() => handleSavePhoto(photo.id)}
                              disabled={savingPhotoId === photo.id}
                            >
                              <Save size={15} />
                              {savingPhotoId === photo.id ? "Saving..." : "Save"}
                            </button>

                            <button
                              type="button"
                              className="admin-cancel"
                              onClick={cancelEditing}
                            >
                              <X size={15} /> Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <h3>{photo.title}</h3>
                          <p>{photo.category}</p>

                          <div className="admin-action-row">
                            <button
                              type="button"
                              className="admin-edit"
                              onClick={() => startEditing(photo)}
                            >
                              <Pencil size={15} /> Edit
                            </button>

                            <button
                              type="button"
                              className="admin-delete"
                              onClick={() => handleDelete(photo.id)}
                              disabled={deletingId === photo.id}
                            >
                              <Trash2 size={15} />
                              {deletingId === photo.id ? "Deleting..." : "Delete"}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* ACCESS CODE MANAGEMENT */}
          <section className="admin-section">
            <h2><KeyRound size={21} /> Guest access codes</h2>

            <form className="admin-code-form" onSubmit={handleCreateCode}>
              <label htmlFor="code-label">Access code label</label>
              <input
                id="code-label"
                value={codeLabel}
                onChange={(event) => setCodeLabel(event.target.value)}
                placeholder="e.g. Walimatul Qur’an guests"
                maxLength={120}
                required
              />

              <button type="submit" disabled={creatingCode}>
                <KeyRound size={17} />
                {creatingCode ? "Creating code..." : "Generate access code"}
              </button>
            </form>

            {newAccessCode && (
              <div className="admin-generated-code">
                <strong>New access code</strong>
                <p>{newAccessCode}</p>
                <small>
                  Copy and save this code. It will not be displayed again.
                </small>
                <button type="button" onClick={handleCopyCode}>
                  <Copy size={16} /> Copy access code
                </button>
              </div>
            )}

            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Label</th>
                    <th>Status</th>
                    <th>Uses</th>
                    <th>Expires</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {accessCodes.length === 0 ? (
                    <tr>
                      <td colSpan="5">No access codes found.</td>
                    </tr>
                  ) : (
                    accessCodes.map((code) => (
                      <tr key={code.id}>
                        <td>{code.label}</td>
                        <td>
                          <span className={code.is_active ? "admin-status-active" : "admin-status-inactive"}>
                            {code.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td>{code.uses_count ?? 0}{code.max_uses ? ` / ${code.max_uses}` : ""}</td>
                        <td>{code.expires_at ? formatDate(code.expires_at) : "Never"}</td>
                        <td>
                          {code.is_active ? (
                            <button
                              type="button"
                              className="admin-deactivate"
                              onClick={() => handleDeactivateCode(code.id)}
                              disabled={deactivatingId === code.id}
                            >
                              <Ban size={15} />
                              {deactivatingId === code.id ? "Working..." : "Deactivate"}
                            </button>
                          ) : (
                            <span className="admin-muted">Deactivated</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* ACCESS HISTORY */}
          <section className="admin-section">
            <div className="admin-section-heading">
              <h2><Activity size={21} /> Recent access history</h2>

              <button
                type="button"
                className="admin-refresh"
                onClick={loadAccessHistory}
              >
                <RefreshCw size={16} /> Refresh
              </button>
            </div>

            {accessHistory.length === 0 ? (
              <p className="admin-empty">
                No access activity has been recorded yet.
              </p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Access code</th>
                      <th>Activity</th>
                      <th>Date and time</th>
                    </tr>
                  </thead>

                  <tbody>
                    {accessHistory.map((event) => (
                      <tr key={event.id}>
                        <td>{event.code_label}</td>
                        <td>
                          <span className={
                            event.event_type === "access_granted"
                              ? "admin-status-active"
                              : "admin-status-inactive"
                          }>
                            {event.event_type === "access_granted"
                              ? "Access granted"
                              : event.event_type === "access_denied"
                                ? "Access denied"
                                : event.event_type}
                          </span>
                        </td>
                        <td>{formatDate(event.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </section>
      )}
    </main>
  );
}
