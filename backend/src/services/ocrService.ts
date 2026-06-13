import { createWorker } from "tesseract.js";

export interface TextElement {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
}

export async function detectText(imageBuffer: Buffer): Promise<TextElement[]> {
  try {
    // We create a worker specifying English language support
    const worker = await createWorker("eng");
    
    // Recognize text from the image buffer
    const { data } = await worker.recognize(imageBuffer);
    
    // Terminate worker to free memory
    await worker.terminate();

    const elements: TextElement[] = [];
    if (data && data.words) {
      for (const word of data.words) {
        // Only keep words with higher confidence and non-empty values
        if (word.confidence > 40 && word.text.trim().length > 0) {
          const { x0, y0, x1, y1 } = word.bbox;
          elements.push({
            text: word.text,
            x: x0,
            y: y0,
            width: x1 - x0,
            height: y1 - y0,
            confidence: word.confidence,
          });
        }
      }
    }
    return elements;
  } catch (error) {
    console.error("OCR typography recognition failed:", error);
    return [];
  }
}
