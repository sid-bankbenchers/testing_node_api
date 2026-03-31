const express = require("express");
const cors = require("cors");
const axios = require("axios");
const csv = require("csvtojson");
const compression = require("compression");
const rateLimit = require("express-rate-limit");

const app = express();

// ✅ Middlewares
app.use(cors());
app.use(compression());
app.use(express.json());

// ✅ Rate Limiting
const limiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 100,
});
app.use(limiter);

const PORT = process.env.PORT || 3000;

// 🔗 👉 PUT YOUR GOOGLE SHEET CSV LINK HERE
const SHEET_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRlHL_s6FMqVznS5JlP6dv6LOoqkWBQukVnzvOmhNPfdXyj5t0t7fW5yONiZWmmTHl4z9ZGPb-94tYp/pub?output=csv";

// ✅ In-memory DB + cache
let medicines = [];
let lastFetchTime = 0;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

// ✅ Load data from Google Sheets
async function loadData() {
  try {
    const now = Date.now();

    // ⏱ Avoid frequent fetch
    if (now - lastFetchTime < CACHE_DURATION && medicines.length > 0) {
      return;
    }

    console.log("📥 Fetching data from Google Sheets...");

    const response = await axios.get(SHEET_URL);

    // ✅ FIX: Handle TAB-separated data
    const jsonData = await csv({
      delimiter: "\t",
    }).fromString(response.data);

    // ✅ Clean + map data
    medicines = jsonData
      .filter((item) => item.name) // remove empty rows
      .map((item) => ({
        id: item.id,
        name: item.name,
        price: parseFloat(item["price(₹)"]) || 0,
        Is_discontinued: item.Is_discontinued === "TRUE",
        manufacturer_name: item.manufacturer_name || "",
        type: item.type || "",
        pack_size_label: item.pack_size_label || "",
        short_composition1: item.short_composition1 || "",
        short_composition2: item.short_composition2 || "",
        name_lower: (item.name || "").toLowerCase(),
      }));

    lastFetchTime = now;

    console.log(`✅ Loaded ${medicines.length} medicines`);
  } catch (error) {
    console.error("❌ Error loading data:", error.message);
  }
}

// ✅ Root route
app.get("/", (req, res) => {
  res.json({
    message: "🚀 Medicine API is running",
    endpoints: {
      all: "/api/medicines",
      search: "/api/medicines?search=dolo",
      pagination: "/api/medicines?page=1&limit=10",
      filter: "/api/medicines?status=false",
    },
  });
});

// ✅ API Route
app.get("/api/medicines", async (req, res) => {
  try {
    await loadData();

    let { search = "", status, page = 1, limit = 10 } = req.query;

    search = search.toLowerCase();
    page = parseInt(page) || 1;
    limit = parseInt(limit) || 10;

    let filtered = medicines;

    // 🔍 Search (name)
    if (search) {
      filtered = filtered.filter((item) =>
        item.name_lower.includes(search)
      );
    }

    // 🔍 Filter discontinued
    if (status !== undefined) {
      const isDiscontinued = status === "true";
      filtered = filtered.filter(
        (item) => item.Is_discontinued === isDiscontinued
      );
    }

    // 📄 Pagination
    const start = (page - 1) * limit;
    const end = start + limit;

    const data = filtered.slice(start, end).map((item) => ({
      id: item.id,
      name: item.name,
      price: item.price,
      manufacturer_name: item.manufacturer_name,
      type: item.type,
    }));

    res.json({
      success: true,
      total: filtered.length,
      page,
      limit,
      data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// ✅ Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});