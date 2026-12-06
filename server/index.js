import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import session from "express-session";
import MySQLStoreFactory from "express-mysql-session";
import rateLimit from "express-rate-limit";
import argon2 from "argon2";
import crypto from "node:crypto";
import { pool } from "./db.js";
import multer from "multer";
import sharp from "sharp";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir, writeFile, unlink} from "node:fs/promises";

const app = express();
const PORT = Number(process.env.PORT || 5000);

// Temporary image upload handling
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // Maximum 15 MB per image
    files: 1
  },
  fileFilter: (_req, file, callback) => {
    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(file.mimetype)) {
      return callback(
        new Error("Only JPEG, PNG and WebP images are allowed.")
      );
    }

    callback(null, true);
  }
});
const production = process.env.NODE_ENV === "production";

// Private photo storage locations
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uploadRoot = path.join(__dirname, "private_uploads");
const originalsDir = path.join(uploadRoot, "originals");
const previewsDir = path.join(uploadRoot, "previews");

// Ensure storage folders exist
await Promise.all([
  mkdir(originalsDir, { recursive: true }),
  mkdir(previewsDir, { recursive: true })
]);

if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET is required");
}

if (
  production &&
  (!process.env.CLIENT_ORIGIN?.startsWith("https://"))
) {
  throw new Error("Production requires an HTTPS client origin");
}

app.disable("x-powered-by");
if (production) app.set("trust proxy", 1);

app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_ORIGIN,
  credentials: true
}));
app.use(express.json({ limit: "10kb" }));

const MySQLStore = MySQLStoreFactory(session);
const sessionStore = new MySQLStore({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  createDatabaseTable: true,
  clearExpired: true,
  checkExpirationInterval: 15 * 60 * 1000,
  expiration: 2 * 60 * 60 * 1000
});

app.use(session({
  name: "walimatul.sid",
  secret: process.env.SESSION_SECRET,
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: production,
    sameSite: "lax",
    maxAge: 2 * 60 * 60 * 1000
  }
}));

const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: "Too many attempts. Please wait 15 minutes and try again."
  }
});

//adminlogin

const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many login attempts. Try again later." }
});

function requireAdmin(req, res, next) {
  if (req.session.adminAuthenticated !== true) {
    return res.status(401).json({
      error: "Administrator login required."
    });
  }

  next();
}

function requireGuest(req, res, next) {
  if (
    req.session.accessGranted !== true &&
    req.session.adminAuthenticated !== true
  ) {
    return res.status(401).json({
      error: "Enter an authorized access code first."
    });
  }

  next();
}

const eventLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Check administrator login status
app.get("/api/admin/status", (req, res) => {
  res.json({
    authenticated: req.session.adminAuthenticated === true
  });
});

// Administrator login
app.post("/api/admin/login", adminLoginLimiter, async (req, res, next) => {
  try {
    const password = req.body?.password;
    const passwordHash = process.env.ADMIN_PASSWORD_HASH;

    if (!passwordHash) {
      return res.status(500).json({
        error: "Administrator password is not configured."
      });
    }

    if (typeof password !== "string" || password.length > 200) {
      return res.status(400).json({
        error: "Enter a valid password."
      });
    }

    const valid = await argon2.verify(passwordHash, password);

    if (!valid) {
      return res.status(401).json({
        error: "Incorrect administrator password."
      });
    }

    req.session.regenerate((error) => {
      if (error) return next(error);

      req.session.adminAuthenticated = true;

      req.session.save((saveError) => {
        if (saveError) return next(saveError);

        res.json({
          success: true,
          message: "Administrator login successful."
        });
      });
    });
  } catch (error) {
    next(error);
  }
});

// Administrator logout
app.post("/api/admin/logout", requireAdmin, (req, res, next) => {
  delete req.session.adminAuthenticated;

  req.session.save((error) => {
    if (error) return next(error);

    res.json({ success: true });
  });
});

// Upload a photo (administrator only)
app.post(
  "/api/admin/photos",
  requireAdmin,
  upload.single("photo"),
  async (req, res, next) => {
    let originalFullPath;
    let previewFullPath;

    try {
      if (!req.file) {
        return res.status(400).json({
          error: "Please select a photo."
        });
      }

      const title = req.body?.title?.trim();
      const category = req.body?.category?.trim();

      if (
        typeof title !== "string" ||
        title.length < 1 ||
        title.length > 180
      ) {
        return res.status(400).json({
          error: "Photo title must be between 1 and 180 characters."
        });
      }

      if (
        typeof category !== "string" ||
        category.length < 1 ||
        category.length > 100
      ) {
        return res.status(400).json({
          error: "Category must be between 1 and 100 characters."
        });
      }

      // Verify the actual image format, not just its MIME type.
      const metadata = await sharp(req.file.buffer).metadata();

      const allowedFormats = ["jpeg", "png", "webp"];

      if (
        !allowedFormats.includes(metadata.format) ||
        !metadata.width ||
        !metadata.height ||
        metadata.width > 10000 ||
        metadata.height > 10000 ||
        metadata.width * metadata.height > 40000000
      ) {
        return res.status(400).json({
          error: "Invalid image or image dimensions are too large."
        });
      }

      const extension = {
        jpeg: "jpg",
        png: "png",
        webp: "webp"
      }[metadata.format];

      const filename = crypto.randomUUID();

      const originalName = `${filename}.${extension}`;
      const previewName = `${filename}.webp`;

      originalFullPath = path.join(originalsDir, originalName);
      previewFullPath = path.join(previewsDir, previewName);

      // Save the original image.
      await writeFile(originalFullPath, req.file.buffer, {
        flag: "wx"
      });

      // Create an optimized preview image.
      const previewBuffer = await sharp(req.file.buffer)
  .rotate()
  .resize({
    width: 1200,
    height: 1200,
    fit: "inside",
    withoutEnlargement: true
  })
  .webp({ quality: 82 })
  .toBuffer();

// Get the actual preview dimensions
const previewMetadata = await sharp(previewBuffer).metadata();

const watermarkSize = Math.max(
  16,
  Math.round(previewMetadata.width * 0.025)
);

// Create the watermark
const watermarkSvg = Buffer.from(`
  <svg
    width="${previewMetadata.width}"
    height="${previewMetadata.height}"
    xmlns="http://www.w3.org/2000/svg"
  >
    <text
      x="96%"
      y="96%"
      text-anchor="end"
      font-family="Arial, sans-serif"
      font-size="${watermarkSize}"
      font-weight="bold"
      fill="#ffffff"
      stroke="#142b49"
      stroke-width="1.5"
      paint-order="stroke"
      opacity="0.75"
    >
      WALIMATUL QUR’AN
    </text>
  </svg>
`);

await sharp(previewBuffer)
  .composite([
    {
      input: watermarkSvg,
      gravity: "centre"
    }
  ])
  .webp({ quality: 82 })
  .toFile(previewFullPath);

      // Save photo information in MySQL.
      const previewPath = `previews/${previewName}`;
      const originalPath = `originals/${originalName}`;

      const [result] = await pool.execute(
        `INSERT INTO photos
         (title, category, preview_path, original_path)
         VALUES (?, ?, ?, ?)`,
        [title, category, previewPath, originalPath]
      );

      res.status(201).json({
        success: true,
        message: "Photo uploaded successfully.",
        photo: {
          id: result.insertId,
          title,
          category
        }
      });
    } catch (error) {
      // Remove files if the upload or database operation fails.
      const cleanup = [];

      if (originalFullPath) {
        cleanup.push(unlink(originalFullPath).catch(() => {}));
      }

      if (previewFullPath) {
        cleanup.push(unlink(previewFullPath).catch(() => {}));
      }

      await Promise.all(cleanup);

      next(error);
    }
  }
);

app.post("/api/access/verify", verifyLimiter, async (req, res, next) => {
  const submitted = req.body?.code;

  if (
    typeof submitted !== "string" ||
    submitted.length > 100 ||
    submitted.length < 10
  ) {
    return res.status(400).json({
      error: "Enter a valid access code."
    });
  }

  // Codes have the format WQ-<12-character selector>-<secret>.
  const match = /^WQ-([A-F0-9]{12})-([A-Za-z0-9_-]{20,60})$/.exec(
    submitted.trim()
  );

  if (!match) {
    return res.status(401).json({
      error: "This code is invalid or unavailable."
    });
  }

  const [, selector, secret] = match;
  const connection = await pool.getConnection();
  let codeId = null;
  let granted = false;

  try {
    await connection.beginTransaction();

    // Lock the row to prevent simultaneous requests bypassing usage limits.
    const [rows] = await connection.execute(
      `SELECT id, code_hash, is_active, expires_at, max_uses, uses_count
       FROM access_codes
       WHERE selector = ?
       FOR UPDATE`,
      [selector]
    );

    const record = rows[0];

    if (record) {
      const hashMatches = await argon2.verify(record.code_hash, secret);
      const notExpired =
        !record.expires_at ||
        new Date(record.expires_at).getTime() > Date.now();
      const withinLimit =
        record.max_uses === null ||
        record.uses_count < record.max_uses;

      if (
        hashMatches &&
        record.is_active &&
        notExpired &&
        withinLimit
      ) {
        await connection.execute(
          `UPDATE access_codes
           SET uses_count = uses_count + 1
           WHERE id = ?`,
          [record.id]
        );

        await connection.execute(
          `INSERT INTO access_events (access_code_id, event_type)
           VALUES (?, 'access_granted')`,
          [record.id]
        );

        codeId = record.id;
        granted = true;
      }
    }

    if (!granted) {
      // Avoid storing the submitted code or secret in the activity log.
      await connection.execute(
        `INSERT INTO access_events (access_code_id, event_type)
         VALUES (?, 'access_denied')`,
        [null]
      );
    }

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    return next(error);
  } finally {
    connection.release();
  }

  if (!granted) {
    return res.status(401).json({
      error: "This code is invalid or unavailable."
    });
  }

  // Prevent session fixation by issuing a fresh session identifier.
  req.session.regenerate((error) => {
    if (error) return next(error);

    req.session.accessGranted = true;
    req.session.accessCodeId = codeId;

    req.session.save((saveError) => {
      if (saveError) return next(saveError);

      res.json({
        success: true,
        message: "Congratulations on your Walimatul Qur’an!",
        next: "/gallery"
      });
    });
  });
});

app.get("/api/access/status", (req, res) => {
  res.json({
    authorized: req.session.accessGranted === true
  });
});

app.get("/api/gallery", eventLimiter, async (req, res, next) => {
  if (req.session.accessGranted !== true) {
    return res.status(401).json({
      error: "Enter an authorized code to access the gallery."
    });
  }

  try {
    // Only return safe preview metadata. Original paths stay private.
    const [photos] = await pool.execute(
      `SELECT id, title, category, preview_path, created_at
       FROM photos
       ORDER BY created_at DESC`
    );

    res.json({ photos });
  } catch (error) {
    next(error);
  }
});

// Delete a photo (administrator only)
app.delete("/api/admin/photos/:id", requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({
        error: "Invalid photo ID."
      });
    }

    // Find the photo before deleting its database record.
    const [rows] = await pool.execute(
      `SELECT original_path, preview_path
       FROM photos
       WHERE id = ?`,
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({
        error: "Photo not found."
      });
    }

    const originalFile = path.join(
      originalsDir,
      path.basename(rows[0].original_path)
    );

    const previewFile = path.join(
      previewsDir,
      path.basename(rows[0].preview_path)
    );

    // Delete the database record.
    await pool.execute(
      "DELETE FROM photos WHERE id = ?",
      [id]
    );

    // Remove the corresponding image files.
    await Promise.all(
      [originalFile, previewFile].map(async (file) => {
        try {
          await unlink(file);
        } catch (error) {
          if (error.code !== "ENOENT") {
            console.error("Could not delete image file:", error.message);
          }
        }
      })
    );

    res.json({
      success: true,
      message: "Photo deleted successfully."
    });

  } catch (error) {
    next(error);
  }
});

// Update a photo's title and category (admin only)
app.put("/api/admin/photos/:id", requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const title = req.body?.title?.trim();
    const category = req.body?.category?.trim();

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ error: "Invalid photo ID." });
    }

    if (typeof title !== "string" || title.length < 1 || title.length > 180) {
      return res.status(400).json({ error: "Title must be 1–180 characters." });
    }

    if (typeof category !== "string" || category.length < 1 || category.length > 100) {
      return res.status(400).json({ error: "Category must be 1–100 characters." });
    }

    const [result] = await pool.execute(
      "UPDATE photos SET title = ?, category = ? WHERE id = ?",
      [title, category, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Photo not found." });
    }

    res.json({ success: true, message: "Photo details updated." });
  } catch (error) {
    next(error);
  }
});

// List access codes without exposing their secret hashes
app.get("/api/admin/access-codes", requireAdmin, async (req, res, next) => {
  try {
    const [codes] = await pool.execute(
      `SELECT id, label, is_active, expires_at, max_uses,
              uses_count, created_at
       FROM access_codes
       ORDER BY created_at DESC`
    );

    res.json({ codes });
  } catch (error) {
    next(error);
  }
});

// Create a new guest access code
app.post("/api/admin/access-codes", requireAdmin, async (req, res, next) => {
  try {
    const label = req.body?.label?.trim() || "Walimatul Qur’an guest";

    if (label.length > 120) {
      return res.status(400).json({ error: "Label is too long." });
    }

    const selector = crypto.randomBytes(6).toString("hex").toUpperCase();
    const secret = crypto.randomBytes(24).toString("base64url");
    const code = `WQ-${selector}-${secret}`;
    const codeHash = await argon2.hash(secret);

    await pool.execute(
      `INSERT INTO access_codes
        (selector, code_hash, label, is_active, max_uses)
       VALUES (?, ?, ?, TRUE, NULL)`,
      [selector, codeHash, label]
    );

    res.status(201).json({
      success: true,
      message: "Access code created. Copy it now; it will not be shown again.",
      code
    });
  } catch (error) {
    next(error);
  }
});

// Deactivate an access code
app.patch("/api/admin/access-codes/:id/deactivate", requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ error: "Invalid access code ID." });
    }

    const [result] = await pool.execute(
      "UPDATE access_codes SET is_active = FALSE WHERE id = ?",
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Access code not found." });
    }

    res.json({ success: true, message: "Access code deactivated." });
  } catch (error) {
    next(error);
  }
});

// View recent successful and denied access attempts
app.get("/api/admin/access-history", requireAdmin, async (req, res, next) => {
  try {
    const [events] = await pool.execute(
      `SELECT
         e.id,
         e.event_type,
         e.created_at,
         COALESCE(c.label, 'Unknown or invalid code') AS code_label
       FROM access_events e
       LEFT JOIN access_codes c ON c.id = e.access_code_id
       ORDER BY e.created_at DESC
       LIMIT 200`
    );

    res.json({ events });
  } catch (error) {
    next(error);
  }
});

// Dashboard statistics
app.get("/api/admin/analytics", requireAdmin, async (req, res, next) => {
  try {
    const [[photoStats]] = await pool.execute(
      "SELECT COUNT(*) AS totalPhotos FROM photos"
    );

    const [[codeStats]] = await pool.execute(
      `SELECT
         COUNT(*) AS totalCodes,
         SUM(is_active = TRUE) AS activeCodes
       FROM access_codes`
    );

    const [[eventStats]] = await pool.execute(
      `SELECT
         SUM(event_type = 'access_granted') AS successfulAccess,
         SUM(event_type = 'access_denied') AS deniedAccess
       FROM access_events`
    );

    res.json({
      analytics: {
        totalPhotos: Number(photoStats.totalPhotos || 0),
        totalCodes: Number(codeStats.totalCodes || 0),
        activeCodes: Number(codeStats.activeCodes || 0),
        successfulAccess: Number(eventStats.successfulAccess || 0),
        deniedAccess: Number(eventStats.deniedAccess || 0)
      }
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/admin/photos", requireAdmin, async (req, res, next) => {
  try {
    const [photos] = await pool.execute(
      `SELECT id, title, category, preview_path, created_at
       FROM photos
       ORDER BY created_at DESC`
    );

    res.json({ photos });
  } catch (error) {
    next(error);
  }
});



// View a photo preview (authorized guests only)
app.get("/api/photos/:id/preview", requireGuest, async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ error: "Invalid photo ID." });
    }

    const [rows] = await pool.execute(
      "SELECT preview_path FROM photos WHERE id = ?",
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: "Photo not found." });
    }

    const filename = path.basename(rows[0].preview_path);
    const filePath = path.join(previewsDir, filename);

    res.sendFile(filePath, (error) => {
      if (error && !res.headersSent) next(error);
    });
  } catch (error) {
    next(error);
  }
});

// Download original photo (authorized guests only)
app.get("/api/photos/:id/download", requireGuest, async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ error: "Invalid photo ID." });
    }

    const [rows] = await pool.execute(
      "SELECT title, original_path FROM photos WHERE id = ?",
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: "Photo not found." });
    }

    const filename = path.basename(rows[0].original_path);
    const filePath = path.join(originalsDir, filename);

    const safeTitle = rows[0].title
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 100) || "walimatul-quran-photo";

    res.download(filePath, `${safeTitle}${path.extname(filename)}`, (error) => {
      if (error && !res.headersSent) next(error);
    });
  } catch (error) {
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  // Do not expose SQL errors, credentials, or stack traces to visitors.
  console.error("API request failed:", error.message);
  res.status(500).json({
    error: "Something went wrong. Please try again later."
  });
});

const server = app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
});

async function shutdown() {
  server.close();
  sessionStore.close();
  await pool.end();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
