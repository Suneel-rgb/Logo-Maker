import sharp from "sharp";

export interface ColorCluster {
  r: number;
  g: number;
  b: number;
  hex: string;
  count: number;
}

export interface ImageProcessingResult {
  width: number;
  height: number;
  colors: ColorCluster[];
  backgroundColor: string; // hex or 'transparent'
  masks: Array<{ color: ColorCluster; buffer: Buffer }>;
}

// Convert RGB to HEX
export function rgbToHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map(x => {
    const hex = Math.round(x).toString(16);
    return hex.length === 1 ? "0" + hex : hex;
  }).join("").toUpperCase();
}

// Calculate color distance
function colorDistance(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}

export async function processImage(imageBuffer: Buffer, targetWidth = 2000): Promise<ImageProcessingResult> {
  // 1. Resize & Upscale with Lanczos smoothing
  const cleanedImage = sharp(imageBuffer);
  const metadata = await cleanedImage.metadata();

  const width = targetWidth;
  const height = Math.round(((metadata.height || 1) / (metadata.width || 1)) * width);

  // Resize and convert to raw pixel buffer
  const resizedBuffer = await cleanedImage
    .resize(width, height, { kernel: sharp.kernel.lanczos3 })
    .ensureAlpha()
    .raw()
    .toBuffer();

  // 2. Perform color clustering
  // Sample pixels to find dominant colors
  const sampleStep = 8; // sample every 8th pixel to be fast and accurate
  const clusters: ColorCluster[] = [];
  const colorTolerance = 45; // group colors that are close

  // We also check boundary pixels to identify the background color
  const boundaryColorCounts: { [key: string]: number } = {};
  let transparentBoundaryCount = 0;

  for (let y = 0; y < height; y += sampleStep) {
    for (let x = 0; x < width; x += sampleStep) {
      const idx = (y * width + x) * 4;
      const r = resizedBuffer[idx];
      const g = resizedBuffer[idx + 1];
      const b = resizedBuffer[idx + 2];
      const a = resizedBuffer[idx + 3];

      const isBoundary = x === 0 || y === 0 || x >= width - sampleStep || y >= height - sampleStep;

      if (a < 50) {
        if (isBoundary) {
          transparentBoundaryCount++;
        }
        continue;
      }

      // Find if this pixel fits into an existing cluster
      let found = false;
      for (const cluster of clusters) {
        if (colorDistance(r, g, b, cluster.r, cluster.g, cluster.b) < colorTolerance) {
          // Average the color coordinates
          const total = cluster.count;
          cluster.r = (cluster.r * total + r) / (total + 1);
          cluster.g = (cluster.g * total + g) / (total + 1);
          cluster.b = (cluster.b * total + b) / (total + 1);
          cluster.hex = rgbToHex(cluster.r, cluster.g, cluster.b);
          cluster.count++;
          found = true;
          break;
        }
      }

      if (!found) {
        clusters.push({
          r,
          g,
          b,
          hex: rgbToHex(r, g, b),
          count: 1,
        });
      }

      if (isBoundary) {
        const hex = rgbToHex(r, g, b);
        boundaryColorCounts[hex] = (boundaryColorCounts[hex] || 0) + 1;
      }
    }
  }

  // Determine the background color
  let backgroundColor = "transparent";
  let maxBoundaryCount = transparentBoundaryCount;

  for (const [hex, count] of Object.entries(boundaryColorCounts)) {
    if (count > maxBoundaryCount) {
      maxBoundaryCount = count;
      backgroundColor = hex;
    }
  }

  // Filter out very small clusters (noise)
  const totalSamples = (width / sampleStep) * (height / sampleStep);
  const minClusterRatio = 0.005; // 0.5%
  let filteredClusters = clusters.filter(c => c.count / totalSamples > minClusterRatio);

  // Sort clusters by count (dominance)
  filteredClusters.sort((a, b) => b.count - a.count);

  // If background is solid color, remove it from foreground clusters to avoid tracing the background border
  if (backgroundColor !== "transparent") {
    filteredClusters = filteredClusters.filter(c => {
      const bgRGB = hexToRgb(backgroundColor);
      if (!bgRGB) return true;
      return colorDistance(c.r, c.g, c.b, bgRGB.r, bgRGB.g, bgRGB.b) > colorTolerance;
    });
  }

  // Ensure we have at least one color to trace
  if (filteredClusters.length === 0 && clusters.length > 0) {
    filteredClusters = [clusters[0]];
  }

  // 3. Create black-and-white masks for each foreground color
  const masks: Array<{ color: ColorCluster; buffer: Buffer }> = [];

  for (const color of filteredClusters) {
    const maskBuffer = Buffer.alloc(width * height * 4); // RGBA

    for (let i = 0; i < width * height; i++) {
      const idx = i * 4;
      const r = resizedBuffer[idx];
      const g = resizedBuffer[idx + 1];
      const b = resizedBuffer[idx + 2];
      const a = resizedBuffer[idx + 3];

      const matchesColor =
        a >= 50 &&
        colorDistance(r, g, b, color.r, color.g, color.b) < colorTolerance;

      if (matchesColor) {
        // Set white in the mask (for tracing, we can use standard white foreground / black background or vice versa)
        // Potrace traces black shapes. So we should set matching color to black (0, 0, 0, 255) and non-matching to white (255, 255, 255, 255)
        maskBuffer[idx] = 0;
        maskBuffer[idx + 1] = 0;
        maskBuffer[idx + 2] = 0;
        maskBuffer[idx + 3] = 255;
      } else {
        maskBuffer[idx] = 255;
        maskBuffer[idx + 1] = 255;
        maskBuffer[idx + 2] = 255;
        maskBuffer[idx + 3] = 255;
      }
    }

    // Apply median filter & threshold to mask buffer to smooth edges using Sharp
    const smoothedMaskBuffer = await sharp(maskBuffer, {
      raw: { width, height, channels: 4 }
    })
      .median(3) // reduce noise
      .png()
      .toBuffer();

    masks.push({ color, buffer: smoothedMaskBuffer });
  }

  return {
    width,
    height,
    colors: filteredClusters,
    backgroundColor,
    masks
  };
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : null;
}
