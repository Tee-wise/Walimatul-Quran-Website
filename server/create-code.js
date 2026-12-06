
import "dotenv/config";
import crypto from "node:crypto";
import argon2 from "argon2";
import { pool } from "./db.js";

try {
  const selector = crypto.randomBytes(6).toString("hex").toUpperCase();
  const secret = crypto.randomBytes(24).toString("base64url");
  const code = `WQ-${selector}-${secret}`;
  const codeHash = await argon2.hash(code.split("-").slice(2).join("-"));

  // Store only the secret's hash; the selector locates the record.
  await pool.execute(
    `INSERT INTO access_codes
      (selector, code_hash, label, is_active, max_uses)
     VALUES (?, ?, ?, TRUE, NULL)`,
    [selector, codeHash, "Walimatul Qur’an guest"]
  );

  console.log("\nNew authorized code (copy it now):\n");
  console.log(code);
  console.log("\nKeep this code private. It will not be stored in plaintext.\n");
} catch (error) {
  console.error("Could not create code. Full error:");
  console.error(error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
