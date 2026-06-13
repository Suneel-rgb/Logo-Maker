import express from "express";
import cors from "cors";
import multer from "multer";
import path from "path";
import dotenv from "dotenv";
import { upscaleLogo } from "./controllers/upscaleController";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS for frontend integration
app.use(cors({
  origin: "*", // allow all origins for development ease, restrict in production
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Configure static path for locally saved uploads
const uploadsDir = path.join(__dirname, "../uploads");
app.use("/uploads", express.static(uploadsDir));

// Multer upload configurations (max 50 MB)
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB max limit
  },
});

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "healthy" });
});

// Logo Reconstruction Pipeline Endpoint
app.post("/api/upscale", upload.single("logo"), upscaleLogo);

// Start Server
app.listen(PORT, () => {
  console.log(`AI Logo Vectorizer backend is running at http://localhost:${PORT}`);
});
