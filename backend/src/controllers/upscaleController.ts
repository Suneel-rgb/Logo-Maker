import { Request, Response } from "express";
import { processImage } from "../services/imageService";
import {
  traceMask,
  extractPathData,
  compileSvg,
  svgToEps,
  svgToPdf,
  isPathText,
  TextLayerElement
} from "../services/vectorService";
import { detectText } from "../services/ocrService";
import { generatePsd } from "../services/psdService";
import { uploadFile } from "../services/s3Service";
import sharp from "sharp";
import path from "path";

export async function upscaleLogo(req: Request, res: Response): Promise<void> {
  try {
    if (!req.file) {
      res.status(400).json({ error: "No logo file uploaded" });
      return;
    }

    const { buffer, originalname } = req.file;
    const isTransparent = req.body.transparent === "true";
    const customBgColor = req.body.backgroundColor; // e.g. "#FFFFFF"

    // Potrace Custom Parameters
    const turdSize = req.body.turdSize !== undefined && !isNaN(Number(req.body.turdSize)) ? Number(req.body.turdSize) : 5;
    const alphaMax = req.body.alphaMax !== undefined && !isNaN(Number(req.body.alphaMax)) ? Number(req.body.alphaMax) : 1.0;

    // Parse Color Overrides
    let colorOverrides: { [key: string]: string } = {};
    if (req.body.colorOverrides) {
      try {
        colorOverrides = JSON.parse(req.body.colorOverrides);
      } catch (err) {
        console.error("Failed to parse color overrides:", err);
      }
    }

    // 1. Run image pre-processing, color quantization & background detection
    const originalMetadata = await sharp(buffer).metadata();
    const originalWidth = originalMetadata.width || 0;
    const originalHeight = originalMetadata.height || 0;

    const imageInfo = await processImage(buffer, 2000);
    const { width, height, colors, backgroundColor: detectedBg } = imageInfo;

    // Set background color based on options
    let finalBgColor = "transparent";
    if (!isTransparent) {
      finalBgColor = customBgColor || (detectedBg !== "transparent" ? detectedBg : "#FFFFFF");
    }

    // 2. Trace paths for each color layer
    const vectorLayers: Array<{ pathData: string; color: string }> = [];
    for (const mask of imageInfo.masks) {
      try {
        // Resolve overridden color
        const originalHex = mask.color.hex;
        const targetColor = colorOverrides[originalHex] || originalHex;

        // Trace mask buffer (PNG) using Potrace
        const layerSvg = await traceMask(mask.buffer, {
          turdSize,
          alphaMax,
        });
        const pathData = extractPathData(layerSvg);
        if (pathData) {
          vectorLayers.push({
            pathData,
            color: targetColor,
          });
        }
      } catch (traceError) {
        console.error(`Error tracing mask for color ${mask.color.hex}:`, traceError);
      }
    }

    if (vectorLayers.length === 0) {
      res.status(500).json({ error: "Vector reconstruction generated no paths" });
      return;
    }

    // 3. OCR Typography Layer Mapping & Rebuilding
    let finalOcrTextLayers: TextLayerElement[] = [];

    if (req.body.textLayers) {
      // Rebuild mode: Use customized text layers from client
      try {
        finalOcrTextLayers = JSON.parse(req.body.textLayers);
      } catch (err) {
        console.error("Failed to parse incoming textLayers:", err);
      }
    } else {
      // First upload: Run OCR and scale bounding boxes to target dimensions
      const textElements = await detectText(buffer);
      const scaleX = width / originalWidth;
      const scaleY = height / originalHeight;

      finalOcrTextLayers = textElements.map((t, idx) => {
        const scaledX = Math.round(t.x * scaleX);
        const scaledY = Math.round(t.y * scaleY);
        const scaledW = Math.round(t.width * scaleX);
        const scaledH = Math.round(t.height * scaleY);

        // Match text color to the overlapping path color
        let matchedColor = colors.length > 0 ? colors[0].hex : "#000000";
        for (const layer of vectorLayers) {
          if (isPathText(layer.pathData, [{ ...t, x: scaledX, y: scaledY, width: scaledW, height: scaledH }], width, height)) {
            matchedColor = layer.color;
            break;
          }
        }

        return {
          id: `word-${idx}`,
          text: t.text,
          x: scaledX,
          y: scaledY,
          width: scaledW,
          height: scaledH,
          color: matchedColor,
          fontFamily: scaledH > 24 ? "Montserrat" : "Arial",
          fontWeight: "bold",
          letterSpacing: scaledH > 24 ? "0.05em" : "0.15em",
          replace: false, // Default to FALSE to keep exact traced paths out-of-the-box
          confidence: t.confidence,
          origX: scaledX,
          origY: scaledY,
          origWidth: scaledW,
          origHeight: scaledH
        } as any;
      });
    }

    // Filter final vector layers: Strip wobbly paths only where replace is true
    const replaceTextLayers = finalOcrTextLayers.filter((t) => t.replace);
    let finalVectorLayers = vectorLayers;

    if (replaceTextLayers.length > 0) {
      finalVectorLayers = vectorLayers
        .map((layer) => {
          // Split layer paths into separate sub-paths (M coordinates)
          const subPaths = layer.pathData.split(/(?=M)/i);
          const filteredSubPaths = subPaths.filter((sub) => {
            if (!sub.trim()) return false;
            // Ignore this sub-path if it falls within a text layer marked for replacement (using original bounds)
            return !isPathText(
              sub,
              replaceTextLayers.map((t) => ({
                text: t.text,
                x: (t as any).origX ?? t.x,
                y: (t as any).origY ?? t.y,
                width: (t as any).origWidth ?? t.width,
                height: (t as any).origHeight ?? t.height,
                confidence: 100
              })),
              width,
              height
            );
          });
          return {
            ...layer,
            pathData: filteredSubPaths.join(""),
          };
        })
        .filter((layer) => layer.pathData.trim().length > 0);
    }

    // Active replaced text layers to overlay
    const activeTextOverlays = finalOcrTextLayers.filter((t) => t.replace);

    // 4. Generate SVG output
    const svgContent = compileSvg(width, height, finalVectorLayers, finalBgColor, activeTextOverlays);
    const svgBuffer = Buffer.from(svgContent);

    // 5. Generate high-resolution raster files using Sharp on the SVG
    // PNG 2000 x 2000
    const png2kBuffer = await sharp(svgBuffer)
      .resize(2000, Math.round((height / width) * 2000))
      .png()
      .toBuffer();

    // PNG 4000 x 4000
    const png4kBuffer = await sharp(svgBuffer)
      .resize(4000, Math.round((height / width) * 4000))
      .png()
      .toBuffer();

    // JPG 2000 x 2000 (Convert background to solid color if transparent)
    let jpg2kBuffer: Buffer;
    if (finalBgColor === "transparent") {
      jpg2kBuffer = await sharp(svgBuffer)
        .resize(2000, Math.round((height / width) * 2000))
        .flatten({ background: { r: 255, g: 255, b: 255 } }) // flatten onto white background
        .jpeg({ quality: 95 })
        .toBuffer();
    } else {
      jpg2kBuffer = await sharp(svgBuffer)
        .resize(2000, Math.round((height / width) * 2000))
        .jpeg({ quality: 95 })
        .toBuffer();
    }

    // 6. Generate Vector EPS and PDF files
    const epsContent = svgToEps(width, height, finalVectorLayers, finalBgColor, activeTextOverlays);
    const epsBuffer = Buffer.from(epsContent);

    const pdfBuffer = await svgToPdf(width, height, finalVectorLayers, finalBgColor, activeTextOverlays);

    // 7. Generate layered PSD file at 2000 x 2000 resolution
    const psdBuffer = await generatePsd(
      2000,
      Math.round((height / width) * 2000),
      finalVectorLayers,
      finalBgColor,
      activeTextOverlays
    );

    // 8. Upload files and get URLs (either S3 or Local Fallback)
    const baseName = path.parse(originalname).name;

    const [
      svgUrl,
      png2kUrl,
      png4kUrl,
      jpg2kUrl,
      epsUrl,
      pdfUrl,
      psdUrl
    ] = await Promise.all([
      uploadFile(svgBuffer, `${baseName}-rebuilt.svg`, "image/svg+xml"),
      uploadFile(png2kBuffer, `${baseName}-2k.png`, "image/png"),
      uploadFile(png4kBuffer, `${baseName}-4k.png`, "image/png"),
      uploadFile(jpg2kBuffer, `${baseName}-2k.jpg`, "image/jpeg"),
      uploadFile(epsBuffer, `${baseName}-vector.eps`, "application/postscript"),
      uploadFile(pdfBuffer, `${baseName}-print.pdf`, "application/pdf"),
      uploadFile(psdBuffer, `${baseName}-layered.psd`, "image/vnd.adobe.photoshop"),
    ]);

    // 9. Send success response with all metadata and asset URLs
    res.json({
      success: true,
      originalName: originalname,
      dimensions: {
        original: { width: originalWidth, height: originalHeight },
        upscaled: { width, height },
      },
      colors: colors.map((c) => {
        const targetColor = colorOverrides[c.hex] || c.hex;
        return {
          hex: targetColor,
          originalHex: c.hex,
          ratio: c.count / ((width * height) / 64),
        };
      }),
      backgroundColor: finalBgColor,
      textElements: finalOcrTextLayers.map((t) => ({ text: t.text, confidence: t.confidence })),
      textLayers: finalOcrTextLayers,
      exports: {
        svg: svgUrl,
        png2k: png2kUrl,
        png4k: png4kUrl,
        jpg2k: jpg2kUrl,
        eps: epsUrl,
        pdf: pdfUrl,
        psd: psdUrl,
      },
    });
  } catch (error) {
    console.error("Upscale pipeline failed:", error);
    res.status(500).json({ error: "Internal server error during logo reconstruction" });
  }
}

