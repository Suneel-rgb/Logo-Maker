import fs from "fs";
import path from "path";
import sharp from "sharp";
import { processImage } from "./services/imageService";
import { detectText } from "./services/ocrService";

async function run() {
  const logoPath = "C:/Users/user/.gemini/antigravity-ide/brain/ea6717f0-dff6-49be-9b1c-baf0553c4b64/media__1781337727222.png";
  const buffer = fs.readFileSync(logoPath);
  
  const originalMetadata = await sharp(buffer).metadata();
  console.log("Original Dimensions:", originalMetadata.width, "x", originalMetadata.height);

  const imageInfo = await processImage(buffer, 2000);
  console.log("Upscaled Dimensions:", imageInfo.width, "x", imageInfo.height);
  console.log("Detected Colors:");
  for (const c of imageInfo.colors) {
    console.log(` - Color: ${c.hex}`);
  }
  
  const textElements = await detectText(buffer);
  console.log("Detected OCR Words:");
  for (const t of textElements) {
    console.log(` - Word: "${t.text}" at (x: ${t.x}, y: ${t.y}, w: ${t.width}, h: ${t.height}), confidence: ${t.confidence}`);
  }
}

run().catch(console.error);
