import fs from "fs";
import path from "path";
import sharp from "sharp";
import { processImage } from "./services/imageService";
import { traceMask, extractPathData, compileSvg, svgToEps, svgToPdf } from "./services/vectorService";
import { generatePsd } from "./services/psdService";

async function runTest() {
  console.log("=========================================");
  console.log("Starting Vector Pipeline Test...");
  console.log("=========================================");

  const outDir = path.join(__dirname, "../test-output");
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  // 1. Generate a mock low-res logo image using Sharp
  // We draw a blue circle and a red rectangle on a white background
  const svgMarkup = `
    <svg width="200" height="200" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
      <rect width="200" height="200" fill="#FFFFFF" />
      <circle cx="70" cy="70" r="40" fill="#0000FF" />
      <rect x="100" y="100" width="60" height="60" fill="#FF0000" />
    </svg>
  `;
  const logoBuffer = await sharp(Buffer.from(svgMarkup))
    .png()
    .toBuffer();

  const inputPath = path.join(outDir, "test-input.png");
  fs.writeFileSync(inputPath, logoBuffer);
  console.log("Generated low-res test logo image at:", inputPath);

  // 2. Run Image Preprocessing and Color Quantization
  console.log("\nStep 1 & 2: Running image process and color clustering...");
  const processed = await processImage(logoBuffer, 2000);
  console.log("Detected background color:", processed.backgroundColor);
  console.log("Detected foreground colors count:", processed.colors.length);
  for (const c of processed.colors) {
    console.log(` - Color: ${c.hex} (${(c.count / ((processed.width * processed.height) / 64) * 100).toFixed(1)}% pixels)`);
  }

  // 3. Trace Vector Paths
  console.log("\nStep 3 & 4: Tracing color masks and compiling SVG...");
  const vectorLayers: any[] = [];
  for (const mask of processed.masks) {
    console.log(` - Tracing layer for color ${mask.color.hex}...`);
    const layerSvg = await traceMask(mask.buffer, { turdSize: 5 });
    const pathData = extractPathData(layerSvg);
    if (pathData) {
      vectorLayers.push({
        pathData,
        color: mask.color.hex,
      });
    }
  }

  const svgContent = compileSvg(processed.width, processed.height, vectorLayers, processed.backgroundColor);
  const svgPath = path.join(outDir, "test-output.svg");
  fs.writeFileSync(svgPath, svgContent);
  console.log("Rebuilt vector SVG saved to:", svgPath);

  // 4. Generate EPS and PDF Outputs
  console.log("\nStep 7: Generating high-resolution EPS and PDF vector files...");
  const epsContent = svgToEps(processed.width, processed.height, vectorLayers, processed.backgroundColor);
  const epsPath = path.join(outDir, "test-output.eps");
  fs.writeFileSync(epsPath, epsContent);
  console.log("Vector EPS saved to:", epsPath);

  const pdfBuffer = await svgToPdf(processed.width, processed.height, vectorLayers, processed.backgroundColor);
  const pdfPath = path.join(outDir, "test-output.pdf");
  fs.writeFileSync(pdfPath, pdfBuffer);
  console.log("Vector PDF saved to:", pdfPath);

  const psdBuffer = await generatePsd(2000, 2000, vectorLayers, processed.backgroundColor, []);
  const psdPath = path.join(outDir, "test-output.psd");
  fs.writeFileSync(psdPath, psdBuffer);
  console.log("Layered PSD saved to:", psdPath);

  console.log("\n=========================================");
  console.log("Pipeline test completed successfully!");
  console.log("All exports created in:", outDir);
  console.log("=========================================");
}

runTest().catch((err) => {
  console.error("Test pipeline failed:", err);
});
