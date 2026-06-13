import potrace from "potrace";
import PDFDocument from "pdfkit";
import { TextElement } from "./ocrService";

export interface VectorLayer {
  pathData: string;
  color: string;
}


export interface TextLayerElement extends TextElement {
  id?: string;
  color: string;
  fontFamily?: string;
  fontWeight?: string;
  letterSpacing?: string;
  replace?: boolean;
}

// Promisified Potrace trace
export function traceMask(maskBuffer: Buffer, options: any = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    // We use potrace.trace which accepts PNG buffer
    potrace.trace(maskBuffer, options, (err: any, svg: string) => {
      if (err) return reject(err);
      resolve(svg || "");
    });
  });
}

// Extract path data from Potrace output SVG
export function extractPathData(svgStr: string): string {
  const pathMatch = svgStr.match(/<path\s+[^>]*d="([^"]+)"/i);
  return pathMatch ? pathMatch[1] : "";
}

// Check if a path bounding box overlaps with any detected OCR text box
export function isPathText(
  pathData: string,
  textElements: TextElement[],
  width: number,
  height: number
): boolean {
  if (textElements.length === 0) return false;

  // Estimate path bounding box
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

    const overlapX = Math.max(0, Math.min(maxX, txtMaxX) - Math.max(minX, txt.x));
    const overlapY = Math.max(0, Math.min(maxY, txtMaxY) - Math.max(minY, txt.y));

    if (overlapX > 0 && overlapY > 0) {
      const overlapArea = overlapX * overlapY;
      const pathArea = (maxX - minX) * (maxY - minY);
      if (pathArea > 0 && overlapArea / pathArea > 0.3) {
        return true;
      }
    }
  }

  return false;
}

// Compile multi-color SVG string (with optional font replacement)
export function compileSvg(
  width: number,
  height: number,
  layers: VectorLayer[],
  backgroundColor: string,
  textElements: TextLayerElement[] = []
): string {
  const bgRect =
    backgroundColor !== "transparent"
      ? `<rect width="${width}" height="${height}" fill="${backgroundColor}" />`
      : "";

  const paths = layers
    .map(
      (layer, index) =>
        `    <path id="layer-${index}" d="${layer.pathData}" fill="${layer.color}" fill-rule="evenodd" />`
    )
    .join("\n");

  const texts = textElements
    .map((t) => {
      const fontName = t.fontFamily || "Arial, sans-serif";
      const fontWeight = t.fontWeight || "bold";
      const letterSpacing = t.letterSpacing || "0.05em";
      const textY = t.y + t.height * 0.85; // baseline correction
      return `    <text x="${t.x}" y="${textY}" font-family="${fontName}" font-size="${t.height}px" font-weight="${fontWeight}" fill="${t.color}" style="letter-spacing: ${letterSpacing}">${t.text}</text>`;
    })
    .join("\n");

  const googleFontsImport = `
  <defs>
    <style type="text/css">
      @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;700&amp;family=Inter:wght@400;700&amp;family=Poppins:wght@400;700&amp;family=Playfair+Display:wght@400;700&amp;display=swap');
    </style>
  </defs>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  ${googleFontsImport}
  ${bgRect}
  <g id="vector-logo">
${paths}
${texts}
  </g>
</svg>`;
}

// Convert Hex to PostScript RGB values
function hexToPsColor(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return "0.0 0.0 0.0";
  const r = (parseInt(result[1], 16) / 255).toFixed(3);
  const g = (parseInt(result[2], 16) / 255).toFixed(3);
  const b = (parseInt(result[3], 16) / 255).toFixed(3);
  return `${r} ${g} ${b}`;
}

// Tokenize and parse SVG path data
export function parseSvgPath(pathStr: string): Array<{ command: string; args: number[] }> {
  const result: Array<{ command: string; args: number[] }> = [];
  const commandRegex = /([MmLlHhVvCcSsQqTtZz])/g;
  const parts = pathStr.split(commandRegex);

  let currentCommand = "";
  for (const part of parts) {
    if (!part.trim()) continue;
    if (part.match(commandRegex)) {
      currentCommand = part;
      if (currentCommand.toLowerCase() === "z") {
        result.push({ command: currentCommand, args: [] });
      }
    } else {
      const args = (part.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || []).map(Number);
      if (currentCommand) {
        result.push({ command: currentCommand, args });
      }
    }
  }
  return result;
}

// Map selected font-family to standard PostScript fonts
function mapToPsFont(fontFamily?: string, fontWeight?: string): string {
  const isBold = fontWeight === "bold";
  const name = (fontFamily || "Arial").toLowerCase();

  if (name.includes("playfair") || name.includes("georgia") || name.includes("serif")) {
    return isBold ? "/Times-Bold" : "/Times-Roman";
  }
  if (name.includes("courier") || name.includes("mono")) {
    return isBold ? "/Courier-Bold" : "/Courier";
  }
  return isBold ? "/Helvetica-Bold" : "/Helvetica";
}

// Translate SVG paths to EPS PostScript commands
export function svgToEps(
  width: number,
  height: number,
  layers: VectorLayer[],
  backgroundColor: string,
  textElements: TextLayerElement[] = []
): string {
  let epsContent = `%!PS-Adobe-3.0 EPSF-3.0
%%BoundingBox: 0 0 ${width} ${height}
%%Title: AI Rebuilt Vector Logo
%%Creator: AI Logo Upscaler & Vector Rebuilder
%%Pages: 1
%%EndComments
%%BeginProlog
%%EndProlog
%%Page: 1 1
`;

  // Draw background if not transparent
  if (backgroundColor && backgroundColor !== "transparent") {
    const psColor = hexToPsColor(backgroundColor);
    epsContent += `newpath\n0 0 moveto\n${width} 0 lineto\n${width} ${height} lineto\n0 ${height} lineto\nclosepath\n${psColor} setrgbcolor\nfill\n\n`;
  }

  // Draw each layer path
  for (const layer of layers) {
    const psColor = hexToPsColor(layer.color);
    epsContent += `% Color Layer: ${layer.color}\ngsave\nnewpath\n`;

    const commands = parseSvgPath(layer.pathData);
    let curX = 0;
    let curY = 0;
    let startX = 0;
    let startY = 0;

    for (const cmd of commands) {
      const { command, args } = cmd;

      // Group args based on command type (Potrace outputs only absolute M, L, C, z)
      let argIdx = 0;
      while (argIdx < args.length || command.toLowerCase() === "z") {
        if (command === "M" || command === "m") {
          const x = command === "M" ? args[argIdx] : curX + args[argIdx];
          const y = command === "M" ? args[argIdx + 1] : curY + args[argIdx + 1];
          // Invert Y for EPS (origin is bottom-left)
          const epsY = height - y;
          epsContent += `${x.toFixed(2)} ${epsY.toFixed(2)} moveto\n`;
          curX = x;
          curY = y;
          startX = x;
          startY = y;
          argIdx += 2;
        } else if (command === "L" || command === "l") {
          const x = command === "L" ? args[argIdx] : curX + args[argIdx];
          const y = command === "L" ? args[argIdx + 1] : curY + args[argIdx + 1];
          const epsY = height - y;
          epsContent += `${x.toFixed(2)} ${epsY.toFixed(2)} lineto\n`;
          curX = x;
          curY = y;
          argIdx += 2;
        } else if (command === "C" || command === "c") {
          let x1, y1, x2, y2, x, y;
          if (command === "C") {
            x1 = args[argIdx];
            y1 = args[argIdx + 1];
            x2 = args[argIdx + 2];
            y2 = args[argIdx + 3];
            x = args[argIdx + 4];
            y = args[argIdx + 5];
          } else {
            x1 = curX + args[argIdx];
            y1 = curY + args[argIdx + 1];
            x2 = curX + args[argIdx + 2];
            y2 = curY + args[argIdx + 3];
            x = curX + args[argIdx + 4];
            y = curY + args[argIdx + 5];
          }
          const epsY1 = height - y1;
          const epsY2 = height - y2;
          const epsY = height - y;
          epsContent += `${x1.toFixed(2)} ${epsY1.toFixed(2)} ${x2.toFixed(2)} ${epsY2.toFixed(2)} ${x.toFixed(2)} ${epsY.toFixed(2)} curveto\n`;
          curX = x;
          curY = y;
          argIdx += 6;
        } else if (command.toLowerCase() === "z") {
          epsContent += "closepath\n";
          curX = startX;
          curY = startY;
          break; // break command arguments loop
        } else {
          // If other commands are encountered (e.g. S, Q), skip args to avoid loop freeze
          argIdx += args.length || 1;
        }
      }
    }

    epsContent += `${psColor} setrgbcolor\neofill\ngrestore\n\n`;
  }

  // Draw native text elements in PostScript if active
  if (textElements && textElements.length > 0) {
    epsContent += "% Text Elements\n";
    for (const txt of textElements) {
      const psFont = mapToPsFont(txt.fontFamily, txt.fontWeight);
      const epsY = height - (txt.y + txt.height * 0.85); // Y inversion and baseline correction
      const psColor = hexToPsColor(txt.color);
      const escapedText = txt.text.replace(/[()]/g, "\\$&");
      epsContent += `gsave\n${psColor} setrgbcolor\n${psFont} findfont ${txt.height.toFixed(2)} scalefont setfont\n${txt.x.toFixed(2)} ${epsY.toFixed(2)} moveto\n(${escapedText}) show\ngrestore\n\n`;
    }
  }

  epsContent += "showpage\n";
  return epsContent;
}

// Map selected font-family to standard PDF fonts
function mapToPdfFont(fontFamily?: string, fontWeight?: string): string {
  const isBold = fontWeight === "bold";
  const name = (fontFamily || "Arial").toLowerCase();

  if (name.includes("playfair") || name.includes("georgia") || name.includes("serif")) {
    return isBold ? "Times-Bold" : "Times-Roman";
  }
  if (name.includes("courier") || name.includes("mono")) {
    return isBold ? "Courier-Bold" : "Courier";
  }
  return isBold ? "Helvetica-Bold" : "Helvetica";
}

// Convert SVG Paths to high-quality Vector PDF using PDFKit
export function svgToPdf(
  width: number,
  height: number,
  layers: VectorLayer[],
  backgroundColor: string,
  textElements: TextLayerElement[] = []
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: [width, height], margin: 0 });
      const chunks: Buffer[] = [];
      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", (err) => reject(err));

      // Draw background if solid
      if (backgroundColor && backgroundColor !== "transparent") {
        doc.rect(0, 0, width, height).fill(backgroundColor);
      }

      // Draw vector paths
      for (const layer of layers) {
        doc.path(layer.pathData).fill(layer.color, "evenodd");
      }

      // Draw native text elements
      if (textElements && textElements.length > 0) {
        for (const txt of textElements) {
          const fontName = mapToPdfFont(txt.fontFamily, txt.fontWeight);
          doc.font(fontName)
             .fontSize(txt.height)
             .fillColor(txt.color)
             .text(txt.text, txt.x, txt.y + txt.height * 0.1); // baseline offset correction
        }
      }

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

