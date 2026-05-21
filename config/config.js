const path = require("path");
const fs = require("fs");

// Base directory (project root)
const BASE_DIR = path.join(__dirname, "..");

// Bot token
const TOKEN = "8743489264:AAEV0WNbAtYlsL4BzUlsyGD8ZEPJGgriOE4";

// Allowlist & admin config
const ALLOWED_USERS = new Set([
  816280766, // Aldi
  930290848,
  709689547, // Gunawan
]);


const ADMIN_CHAT_ID = 816280766; // admin utama

// Load pricelist
const pricelistData = JSON.parse(
  fs.readFileSync(path.join(BASE_DIR, "data", "pricelist.json"), "utf8"),
);

// Load marketing list
const marketingList = JSON.parse(
  fs.readFileSync(path.join(BASE_DIR, "data", "marketing.json"), "utf8"),
).marketing;

module.exports = {
  BASE_DIR,
  TOKEN,
  ALLOWED_USERS,
  ADMIN_CHAT_ID,
  pricelistData,
  marketingList,
};
