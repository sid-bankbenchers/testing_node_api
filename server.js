const express = require("express");
const axios = require("axios");
const csv = require("csvtojson");
const cors = require("cors");

const app = express();
app.use(cors());

// 🔗 Paste your Google Sheet CSV URL
const SHEET_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRlHL_s6FMqVznS5JlP6dv6LOoqkWBQukVnzvOmhNPfdXyj5t0t7fW5yONiZWmmTHl4z9ZGPb-94tYp/pub?output=csv";

// 🔁 Cache (in-memory)
let cache = {
  data: null,
  lastFetch: 0
};

const CACHE_TIME = 5 * 60 * 1000; // 5 minutes

// 🚀 Fetch & Cache Data
async function getData() {
  const now = Date.now();

  if (cache.data && (now - cache.lastFetch < CACHE_TIME)) {
    return cache.data;
  }

  const response = await axios.get(SHEET_URL);
  const jsonData = await csv().fromString(response.data);

  // Clean data
  const cleaned = jsonData.map(item => ({
    id: item.id,
    name: item.name,
    price: parseFloat(item["price(₹)"]) || 0,
    is_discontinued: item.Is_discontinued === "TRUE",
    manufacturer_name: item.manufacturer_name,
    type: item.type
  }));

  cache = {
    data: cleaned,
    lastFetch: now
  };

  return cleaned;
}

// ✅ API Route
app.get("/api/medicines", async (req, res) => {
  try {
    let data = await getData();

    const { id, search, status, page = 1, limit = 10 } = req.query;

    // ID filter
    if (id) {
      const item = data.find(x => String(x.id) === String(id));
      return res.json(item || { message: "Not found" });
    }

    // Status filter
    if (status) {
      const statusBool = status === "true";
      data = data.filter(x => x.is_discontinued === statusBool);
    }

    // Search
    if (search) {
      const s = search.toLowerCase();
      data = data.filter(x => x.name.toLowerCase().includes(s));
    }

    // Pagination
    const p = parseInt(page);
    const l = parseInt(limit);

    const start = (p - 1) * l;
    const paginated = data.slice(start, start + l);

    res.json({
      success: true,
      total: data.length,
      page: p,
      limit: l,
      data: paginated
    });

  } catch (error) {
    res.status(500).json({ error: "Server error" });
  }
});

// 🚀 Start server
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});