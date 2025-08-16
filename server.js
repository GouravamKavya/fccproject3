const express = require("express");
const cors = require("cors");
const dns = require("dns");
const { URL } = require("url");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.urlencoded({ extended: false })); // body parsing for form submissions
app.use(express.json()); // in case JSON is used

app.use(express.static("public"));
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public/index.html"));
});

// In-memory store (short_url -> original_url). For production use a DB.
const urlDatabase = {};
let nextShort = 1;

/**
 * Helper: validate a URL string:
 * - Must parse with URL
 * - Protocol must be http or https
 * - Hostname must resolve via dns.lookup
 *
 * If valid -> callback(null, hostname) ; if invalid -> callback(err)
 */
function validateUrlAndGetHostname(urlString, cb) {
  let hostname;
  try {
    const parsed = new URL(urlString);
    if (!(parsed.protocol === "http:" || parsed.protocol === "https:")) {
      return cb(new Error("invalid protocol"));
    }
    hostname = parsed.hostname;
  } catch (err) {
    return cb(err);
  }

  // Use dns.lookup to verify hostname resolves
  dns.lookup(hostname, (err /*, address, family*/) => {
    if (err) return cb(err);
    return cb(null, hostname);
  });
}

// POST /api/shorturl -> create a short url
app.post("/api/shorturl", (req, res) => {
  // support both x-www-form-urlencoded (form) and JSON
  const original_url = req.body.url || req.body.original_url || req.body.input;
  if (!original_url) {
    return res.json({ error: "invalid url" });
  }

  validateUrlAndGetHostname(original_url, (err) => {
    if (err) {
      return res.json({ error: "invalid url" });
    }

    // Check if this URL already exists in our db — return existing short if so
    const existingKey = Object.keys(urlDatabase).find(
      (k) => urlDatabase[k] === original_url
    );
    if (existingKey) {
      return res.json({
        original_url,
        short_url: Number(existingKey)
      });
    }

    // Create new short url
    const id = nextShort++;
    urlDatabase[id] = original_url;

    return res.json({
      original_url,
      short_url: id
    });
  });
});

// GET /api/shorturl/:short -> redirect to original url
app.get("/api/shorturl/:short", (req, res) => {
  const short = req.params.short;
  const original = urlDatabase[short];
  if (!original) {
    return res.json({ error: "No short URL found for the given input" });
  }
  // Redirect (302) to original url
  return res.redirect(original);
});

// Start server
const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`URL Shortener running on port ${port}`);
});
