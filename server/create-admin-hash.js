import argon2 from "argon2";
import readline from "node:readline";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

rl.question("Enter your admin password: ", async (password) => {
  try {
    if (password.length < 16) {
      console.log("Password must be at least 16 characters.");
    } else {
      const hash = await argon2.hash(password);
      console.log("\nYour ADMIN_PASSWORD_HASH is:\n");
      console.log(hash);
      console.log("\nCopy the hash into your .env file.");
    }
  } catch (error) {
    console.error("Could not generate hash:", error.message);
  } finally {
    rl.close();
  }
});