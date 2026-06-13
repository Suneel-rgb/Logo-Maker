# AI Logo Upscaler & Vector Rebuilder (VectorForge AI)

VectorForge AI is a high-performance web application designed to automatically reconstruct low-resolution logo images into print-ready, high-resolution vector and layered formats. It models the vectorization and layering workflows of professional software like Adobe Illustrator and Adobe Photoshop.

---

## Technical Architecture & Pipeline

The reconstruction process executes a 7-step pipeline:

```
[Upload Logo] -> [Step 1: Resize & Lanczos Smooth] -> [Step 2: Color Quantization] 
              -> [Step 3: Binary Mask Separation]   -> [Step 4: Potrace Path Tracing]
              -> [Step 5: OCR Typography Match]     -> [Step 6: ag-psd PSD Compiling]
              -> [Step 7: PDF/EPS/PNG Exporting]    -> [Ready for Download]
```

### Backend (Node.js & Express.js)
1. **Image Preprocessing (`imageService.ts`)**: Upscales the logo to 2000px using Lanczos3 interpolation in `sharp` to smooth out raster blocks.
2. **Color Quantization (`imageService.ts`)**: Identifies primary logo colors via spatial color clustering and isolates solid or transparent backgrounds.
3. **Vector Tracing (`vectorService.ts`)**: Creates black-and-white mask buffers for each color layer, performs median filtering to smooth outlines, and traces vector paths using a pure JavaScript port of Peter Selinger's `potrace`.
4. **Typography Recognition (`ocrService.ts`)**: Runs `tesseract.js` OCR to extract text boundaries, content, and positions.
5. **Photoshop layered PSD Exporter (`psdService.ts`)**: Renders isolated layer elements to transparent buffers and builds an editable PSD file via `ag-psd` with layers: Background, Logo Icon, Text Layer, Shapes, and Effects (simulating drop shadow with Gaussian blur).
6. **Vector PDF & EPS Exporters (`vectorService.ts`)**:
   - PDF: Generates scalable vector PDF using `pdfkit`'s path painter.
   - EPS: Employs a custom SVG-to-EPS PostScript generator translating path tokens (`M`, `L`, `C`, `Z`) to PostScript syntax (`moveto`, `lineto`, `curveto`, `fill`, etc.) with scale matching and Y-axis inversion.

### Frontend (Next.js 16, TypeScript, Tailwind CSS v4)
- **Drag-and-Drop Uploader**: Visual file drop supporting PNG, JPG, JPEG, WEBP, SVG, AI, EPS, and PDF.
- **Dynamic Stepper**: Tracks the active step of the pipeline in real-time.
- **Before/After Compare Sandbox**: Interactive viewport with a drag split-slider.
- **800% Canvas Viewer**: Fully interactive zoom (up to 800%) and pan controls (mouse drag/panning, scroll-to-zoom) matching Illustrator viewports.
- **Color Picker & Font Logger**: Lists identified HEX values with quick-copy utilities and lists detected typography elements.
- **Download Package Center**: Provides clean triggers to save vector formats (SVG, EPS, PDF), layered Photoshop projects (PSD), and standard high-res exports (2k PNG, 4k PNG, 2k JPG).

---

## Directory Structure

```
Logo-Maker/
├── backend/                  # Express.js API & Processing Pipeline
│   ├── src/
│   │   ├── controllers/      # pipeline orchestrator
│   │   ├── services/         # image, vector, psd, ocr, s3 logic
│   │   ├── types/            # global typescript declarations
│   │   ├── index.ts          # Express setup
│   │   └── test-pipeline.ts  # programmatic test runner
│   ├── package.json
│   └── tsconfig.json
├── frontend/                 # Next.js App Router client
│   ├── src/
│   │   └── app/
│   │       ├── globals.css   # styling configuration
│   │       ├── layout.tsx
│   │       └── page.tsx      # Dashboard view and sandbox
│   ├── package.json
│   └── tsconfig.json
```

---

## Installation & Setup

### Prerequisites
- Node.js (v18 or higher recommended)
- npm or yarn

### 1. Configure the Backend
Navigate to the `backend/` directory:
```bash
cd backend
npm install
```

Create a `.env` file in the `backend/` directory:
```env
PORT=5000

# AWS S3 Storage Settings (Optional)
# If left blank, the backend falls back to local uploads directory (http://localhost:5000/uploads/)
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_REGION=us-east-1
AWS_S3_BUCKET=
```

### 2. Configure the Frontend
Navigate to the `frontend/` directory:
```bash
cd ../frontend
npm install
```

---

## Running the Application

### Start Backend Development Server
From the `backend/` directory:
```bash
npm run dev
```
The server will start at `http://localhost:5000`.

### Run Automated Backend Test
To run a test of the vectorization engine on a mock logo without launching the server:
```bash
npm run test-pipeline
```
Outputs (SVG, EPS, PDF, PSD, and inputs) will be compiled and saved in `backend/test-output/`.

### Start Frontend Development Server
From the `frontend/` directory:
```bash
npm run dev
```
The client will start at `http://localhost:3000`. Open this in your browser to run the interface.
