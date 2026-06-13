import { writePsd, Psd } from "ag-psd";
import sharp from "sharp";
import { VectorLayer, compileSvg, TextLayerElement } from "./vectorService";
import { TextElement } from "./ocrService";

interface LayerData {
  name: string;
  buffer: Buffer | null;
  width: number;
  height: number;
}

// Check if a path bounding box overlaps with any detected OCR text box
// (Simple heuristic: if Potrace SVG path overlaps with OCR text, group it as text)
function isPathText(
  pathData: string,
  textElements: TextElement[],
  width: number,
  height: number
): boolean {
  if (textElements.length === 0) return false;

  // Estimate path bounding box
  // Parse M and L commands to find coordinate boundaries
  const coordRegex = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;
  const coords = pathData.match(coordRegex);
  if (!coords) return false;

  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;

  for (let i = 0; i < coords.length; i += 2) {
    const x = Number(coords[i]);
    const y = Number(coords[i + 1]);
    if (isNaN(x) || isNaN(y)) continue;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  // Check overlap with text bounding boxes
  for (const txt of textElements) {
    const txtMaxX = txt.x + txt.width;
    const txtMaxY = txt.y + txt.height;

    // Check if bounding boxes overlap
    const overlapX = Math.max(0, Math.min(maxX, txtMaxX) - Math.max(minX, txt.x));
    const overlapY = Math.max(0, Math.min(maxY, txtMaxY) - Math.max(minY, txt.y));

    if (overlapX > 0 && overlapY > 0) {
      // Overlap exists! If it's a significant portion, mark as text
      const overlapArea = overlapX * overlapY;
      const pathArea = (maxX - minX) * (maxY - minY);
      if (pathArea > 0 && overlapArea / pathArea > 0.3) {
        return true;
      }
    }
  }

  return false;
}

export async function generatePsd(
  width: number,
  height: number,
  vectorLayers: VectorLayer[],
  backgroundColor: string,
  textLayerElements: TextLayerElement[] = []
): Promise<Buffer> {
  const renderedLayers: LayerData[] = [];

  // 1. Render Logo Icon Layer (contains all traced non-text shapes)
  const iconSvg = compileSvg(width, height, vectorLayers, "transparent");
  const iconBuffer = await sharp(Buffer.from(iconSvg))
    .resize(width, height)
    .png()
    .toBuffer();
  renderedLayers.push({ name: "Logo Icon", buffer: iconBuffer, width, height });

  // 2. Render Text Layer (contains all font-based text elements)
  let textBuffer: Buffer | null = null;
  if (textLayerElements.length > 0) {
    const textSvg = compileSvg(width, height, [], "transparent", textLayerElements);
    textBuffer = await sharp(Buffer.from(textSvg))
      .resize(width, height)
      .png()
      .toBuffer();
  }
  renderedLayers.push({ name: "Text", buffer: textBuffer, width, height });

  // Generate an Effects Layer (Simulated Drop Shadow on Icon)
  let effectsBuffer: Buffer | null = null;
  const iconLayer = renderedLayers.find((l) => l.name === "Logo Icon");
  if (iconLayer && iconLayer.buffer) {
    try {
      effectsBuffer = await sharp(iconLayer.buffer)
        .blur(8) // Apply Gaussian Blur
        .modulate({ brightness: 0.2 }) // Make it dark
        .toBuffer();
    } catch (err) {
      console.error("Failed to create simulated drop shadow effect layer:", err);
    }
  }


  // 3. Construct PSD layers array
  const psdLayers: any[] = [];

  // A. Background Layer
  const bgData = new Uint8ClampedArray(width * height * 4);
  if (backgroundColor && backgroundColor !== "transparent") {
    const r = parseInt(backgroundColor.slice(1, 3), 16) || 255;
    const g = parseInt(backgroundColor.slice(3, 5), 16) || 255;
    const b = parseInt(backgroundColor.slice(5, 7), 16) || 255;
    for (let i = 0; i < width * height; i++) {
      bgData[i * 4] = r;
      bgData[i * 4 + 1] = g;
      bgData[i * 4 + 2] = b;
      bgData[i * 4 + 3] = 255;
    }
  } else {
    // Transparent Background
    for (let i = 0; i < width * height; i++) {
      bgData[i * 4 + 3] = 0; // opacity 0
    }
  }

  psdLayers.push({
    name: "Background",
    opacity: 255,
    visible: true,
    imageData: {
      data: bgData,
      width,
      height,
    },
  });

  // B. Effects Layer (Drop Shadow)
  if (effectsBuffer) {
    const { data: rawData, info } = await sharp(effectsBuffer)
      .raw()
      .toBuffer({ resolveWithObject: true });
    
    psdLayers.push({
      name: "Effects (Drop Shadow)",
      opacity: 128, // 50% opacity
      visible: true,
      imageData: {
        data: new Uint8ClampedArray(rawData),
        width: info.width,
        height: info.height,
      },
    });
  }

  // C. Logo Icon Layer
  if (iconLayer && iconLayer.buffer) {
    const { data: rawData, info } = await sharp(iconLayer.buffer)
      .raw()
      .toBuffer({ resolveWithObject: true });

    psdLayers.push({
      name: "Logo Icon",
      opacity: 255,
      visible: true,
      imageData: {
        data: new Uint8ClampedArray(rawData),
        width: info.width,
        height: info.height,
      },
    });
  }

  // D. Text Layer
  const textLayer = renderedLayers.find((l) => l.name === "Text");
  if (textLayer && textLayer.buffer) {
    const { data: rawData, info } = await sharp(textLayer.buffer)
      .raw()
      .toBuffer({ resolveWithObject: true });

    psdLayers.push({
      name: "Text Layer",
      opacity: 255,
      visible: true,
      imageData: {
        data: new Uint8ClampedArray(rawData),
        width: info.width,
        height: info.height,
      },
    });
  }

  // E. Shapes Layer (Standard overlay group)
  // We can add an empty overlay or auxiliary shape layer
  const emptyShapeData = new Uint8ClampedArray(width * height * 4);
  psdLayers.push({
    name: "Shapes Layer",
    opacity: 255,
    visible: true,
    imageData: {
      data: emptyShapeData,
      width,
      height,
    },
  });

  // Create PSD structure
  const psdConfig: Psd = {
    width,
    height,
    channels: 4,
    children: psdLayers,
  };

  // Compile PSD buffer
  const psdBuffer = writePsd(psdConfig);
  return Buffer.from(psdBuffer);
}
