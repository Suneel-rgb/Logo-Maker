"use client";

import React, { useState, useRef, useEffect, DragEvent, ChangeEvent, WheelEvent, MouseEvent } from "react";
import {
  Upload,
  ArrowRight,
  RefreshCw,
  Download,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Layers,
  Palette,
  CheckCircle2,
  Type,
  AlertCircle,
  FolderOpen,
  Image as ImageIcon,
  MousePointer,
  RotateCcw,
  Sparkles,
  Sliders
} from "lucide-react";

// Stepper steps definition
const PIPELINE_STEPS = [
  { name: "Image Cleaning", desc: "Removing noise & upscaling pixels" },
  { name: "Edge Detection", desc: "Tracing boundaries & outlines" },
  { name: "Vector Tracing", desc: "Converting bitmaps into smooth curves" },
  { name: "Color Reconstruction", desc: "Grouping colors & establishing fills" },
  { name: "Typography Recognition", desc: "Detecting font structures & text boundaries" },
  { name: "PSD Generation", desc: "Compiling layered artwork structure" },
  { name: "High-Res Export", desc: "Packaging print-ready delivery formats" }
];

interface ExportUrls {
  svg: string;
  png2k: string;
  png4k: string;
  jpg2k: string;
  eps: string;
  pdf: string;
  psd: string;
}

interface DimensionDetail {
  width: number;
  height: number;
}

interface ConversionResult {
  success: boolean;
  originalName: string;
  dimensions: {
    original: DimensionDetail;
    upscaled: DimensionDetail;
  };
  colors: Array<{ hex: string; ratio: number }>;
  backgroundColor: string;
  textElements: Array<{ text: string; confidence: number }>;
  exports: ExportUrls;
}

export default function LogoMakerApp() {
  // Application State
  const [step, setStep] = useState<"idle" | "processing" | "complete" | "error">("idle");
  const [activePipelineStep, setActivePipelineStep] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  
  // File details
  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string>("");
  
  // Customization settings
  const [transparent, setTransparent] = useState(true);
  const [backgroundColor, setBackgroundColor] = useState("#FFFFFF");
  const [turdSize, setTurdSize] = useState(5);
  const [alphaMax, setAlphaMax] = useState(1.0);
  const [colorOverrides, setColorOverrides] = useState<{ [key: string]: string }>({});
  const [textMode, setTextMode] = useState<"traced" | "font">("traced");
  const [textLayers, setTextLayers] = useState<any[]>([]);
  const [selectedTextLayerId, setSelectedTextLayerId] = useState<string | null>(null);
  
  // API Results
  const [result, setResult] = useState<ConversionResult | null>(null);

  // Zoom / Pan / Compare Slider details
  const [zoom, setZoom] = useState(100); // 100% to 800%
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [sliderPosition, setSliderPosition] = useState(50); // 0% to 100%
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  
  const containerRef = useRef<HTMLDivElement>(null);
  const sliderDragRef = useRef<boolean>(false);

  // Clean up Object URL
  useEffect(() => {
    return () => {
      if (originalUrl) URL.revokeObjectURL(originalUrl);
    };
  }, [originalUrl]);

  // Stepper Animation Loop (Simulated during backend processing)
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (step === "processing") {
      setActivePipelineStep(0);
      interval = setInterval(() => {
        setActivePipelineStep((prev) => {
          if (prev < PIPELINE_STEPS.length - 1) {
            return prev + 1;
          }
          return prev;
        });
      }, 1800); // Shift step every 1.8 seconds
    }
    return () => clearInterval(interval);
  }, [step]);

  // Reset work space
  const handleReset = () => {
    setStep("idle");
    setFile(null);
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    setOriginalUrl("");
    setResult(null);
    setZoom(100);
    setPanOffset({ x: 0, y: 0 });
    setSliderPosition(50);
    setTurdSize(5);
    setAlphaMax(1.0);
    setColorOverrides({});
    setTextMode("traced");
    setTextLayers([]);
    setSelectedTextLayerId(null);
    setErrorMsg("");
  };

  // Drag and Drop files
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processSelectedFile(e.target.files[0]);
    }
  };

  const processSelectedFile = (selectedFile: File) => {
    const validExtensions = [".png", ".jpg", ".jpeg", ".webp", ".svg", ".ai", ".eps", ".pdf"];
    const ext = selectedFile.name.substring(selectedFile.name.lastIndexOf(".")).toLowerCase();
    
    if (!validExtensions.includes(ext)) {
      setErrorMsg("Unsupported file format. Please upload PNG, JPG, JPEG, WEBP, SVG, AI, EPS, or PDF.");
      return;
    }

    if (selectedFile.size > 50 * 1024 * 1024) {
      setErrorMsg("File size exceeds the 50 MB limit.");
      return;
    }

    setFile(selectedFile);
    setOriginalUrl(URL.createObjectURL(selectedFile));
    setErrorMsg("");
  };

  // Helper to update a text layer's property
  const handleUpdateTextLayer = (id: string, key: string, value: any) => {
    setTextLayers((prev) =>
      prev.map((layer) => {
        if (layer.id === id) {
          return { ...layer, [key]: value };
        }
        return layer;
      })
    );
  };

  // Helper to delete a text layer
  const handleDeleteTextLayer = (id: string) => {
    setTextLayers((prev) => prev.filter((l) => l.id !== id));
    if (selectedTextLayerId === id) {
      setSelectedTextLayerId(null);
    }
  };

  // Helper to add a new manual text layer
  const handleAddTextLayer = () => {
    const newId = `custom-word-${Date.now()}`;
    const newLayer = {
      id: newId,
      text: "NEW TEXT",
      x: 300,
      y: 300,
      width: 200,
      height: 40,
      color: "#000000",
      fontFamily: "Arial",
      fontWeight: "bold",
      letterSpacing: "0.05em",
      replace: true, // Custom layers are always replaced
      origX: 300,
      origY: 300,
      origWidth: 200,
      origHeight: 40
    };
    setTextLayers((prev) => [...prev, newLayer]);
    setSelectedTextLayerId(newId);
  };

  // Trigger reconstruction pipeline call
  const triggerRebuild = async () => {
    if (!file) return;
    setStep("processing");

    try {
      const formData = new FormData();
      formData.append("logo", file);
      formData.append("transparent", String(transparent));
      formData.append("backgroundColor", backgroundColor);
      formData.append("turdSize", String(turdSize));
      formData.append("alphaMax", String(alphaMax));
      formData.append("colorOverrides", JSON.stringify(colorOverrides));
      formData.append("textMode", textMode);
      formData.append("textLayers", JSON.stringify(textLayers));

      const response = await fetch("http://localhost:5000/api/upscale", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Failed to process logo. Server returned error.");
      }

      const data = (await response.json()) as ConversionResult;
      if (data.success) {
        setResult(data);
        if ((data as any).textLayers) {
          setTextLayers((data as any).textLayers);
        }
        setStep("complete");
      } else {
        throw new Error("Pipeline returned failure state.");
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "An error occurred while communicating with the processing backend.");
      setStep("error");
    }
  };


  // Zoom Control Actions
  const handleZoomIn = () => setZoom((z) => Math.min(800, z + 50));
  const handleZoomOut = () => {
    setZoom((z) => {
      const nextZoom = Math.max(100, z - 50);
      if (nextZoom === 100) setPanOffset({ x: 0, y: 0 });
      return nextZoom;
    });
  };
  const handleResetZoom = () => {
    setZoom(100);
    setPanOffset({ x: 0, y: 0 });
  };

  // Mouse wheel zoom
  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.deltaY < 0) {
      setZoom((z) => Math.min(800, z + 25));
    } else {
      setZoom((z) => {
        const nextZoom = Math.max(100, z - 25);
        if (nextZoom === 100) setPanOffset({ x: 0, y: 0 });
        return nextZoom;
      });
    }
  };

  // Pan interaction
  const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    // Check if slider handle or boundary split is clicked instead of canvas pan
    if (sliderDragRef.current) return;
    if (zoom > 100) {
      setIsPanning(true);
      setPanStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
    }
  };

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (sliderDragRef.current && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const relativeX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      setSliderPosition((relativeX / rect.width) * 100);
      return;
    }

    if (isPanning && zoom > 100) {
      setPanOffset({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y
      });
    }
  };

  const handleMouseUp = () => {
    setIsPanning(false);
    sliderDragRef.current = false;
  };

  // Color override change handler
  const handleColorChange = (origHex: string, newHex: string) => {
    setColorOverrides((prev) => ({ ...prev, [origHex]: newHex }));
  };

  // Copy hex code helper
  const copyHex = (hex: string) => {
    navigator.clipboard.writeText(hex);
    alert(`Copied HEX code ${hex} to clipboard!`);
  };

  return (
    <main className="min-h-screen bg-[#07090e] text-[#f1f3f7] font-sans selection:bg-indigo-500 selection:text-white pb-16 overflow-x-hidden relative">
      {/* Background Decorative Ambient Gradients */}
      <div className="absolute top-0 left-1/4 w-[600px] h-[600px] bg-gradient-to-tr from-indigo-900/20 to-purple-900/10 blur-[130px] rounded-full pointer-events-none -z-10" />
      <div className="absolute top-1/3 right-1/4 w-[500px] h-[500px] bg-gradient-to-br from-indigo-900/10 to-blue-900/20 blur-[140px] rounded-full pointer-events-none -z-10" />

      {/* Premium Header */}
      <header className="border-b border-indigo-950/40 bg-black/40 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3 cursor-pointer" onClick={handleReset}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-white via-indigo-100 to-indigo-300 bg-clip-text text-transparent">
                VectorForge AI
              </h1>
              <p className="text-[10px] text-indigo-400 uppercase tracking-widest font-semibold">
                Logo Rebuilder & Vectorizer
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <span className="text-xs text-indigo-300 px-3 py-1.5 rounded-full border border-indigo-950/60 bg-indigo-950/20">
              ⚡ Local WASM Engine
            </span>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 mt-10">
        {/* Title area */}
        <div className="text-center mb-12">
          <h2 className="text-4xl font-extrabold tracking-tight bg-gradient-to-b from-white to-[#cbd5e1] bg-clip-text text-transparent">
            Reconstruct Logos to High-Fidelity Vectors
          </h2>
          <p className="mt-3 text-indigo-200/60 max-w-2xl mx-auto text-base">
            Upload your low-resolution PNG/JPG logos. Our AI clean-up, color clusterer, and Potrace engine reconstructs paths into print-ready layered vector files.
          </p>
        </div>

        {/* WORKSPACE AREA */}

        {/* State 1: IDLE */}
        {step === "idle" && (
          <div className="max-w-3xl mx-auto">
            {errorMsg && (
              <div className="mb-6 p-4 rounded-xl bg-red-950/30 border border-red-950 flex items-start space-x-3 text-red-200">
                <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
                <span className="text-sm">{errorMsg}</span>
              </div>
            )}

            {!file ? (
              // Drag and drop uploader
              <div
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                className="border-2 border-dashed border-indigo-950 hover:border-indigo-500/50 bg-[#0c0f17]/60 hover:bg-[#0f1420]/80 rounded-3xl p-12 transition-all cursor-pointer flex flex-col items-center justify-center text-center group min-h-[350px] shadow-2xl relative overflow-hidden"
              >
                <input
                  type="file"
                  id="logo-upload"
                  className="hidden"
                  accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml,.ai,.eps,application/pdf"
                  onChange={handleFileChange}
                />
                <label htmlFor="logo-upload" className="cursor-pointer flex flex-col items-center">
                  <div className="w-16 h-16 rounded-2xl bg-indigo-950/50 border border-indigo-900 group-hover:border-indigo-500/40 group-hover:scale-105 transition-all flex items-center justify-center mb-6">
                    <Upload className="w-7 h-7 text-indigo-400 group-hover:text-indigo-300" />
                  </div>
                  <h3 className="text-lg font-semibold mb-2 text-white">Drag and drop your logo file</h3>
                  <p className="text-sm text-indigo-300/50 mb-6">
                    Supports PNG, JPG, JPEG, WEBP, SVG, AI, EPS, and PDF
                  </p>
                  <span className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm transition-all shadow-lg shadow-indigo-600/10">
                    Browse Local Files
                  </span>
                  <p className="text-[11px] text-indigo-300/30 mt-4">Max file size: 50 MB</p>
                </label>
              </div>
            ) : (
              // Preview & Customization Config before processing
              <div className="bg-[#0c0f17]/80 border border-indigo-950/60 rounded-3xl p-8 shadow-2xl">
                <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-indigo-950/50 pb-6 mb-6">
                  <div className="flex items-center space-x-4">
                    <div className="w-12 h-12 rounded-xl bg-indigo-950/50 flex items-center justify-center border border-indigo-900">
                      <FolderOpen className="w-6 h-6 text-indigo-400" />
                    </div>
                    <div>
                      <h4 className="font-bold text-white text-base truncate max-w-[250px]">
                        {file.name}
                      </h4>
                      <p className="text-xs text-indigo-300/50">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                    </div>
                  </div>
                  <button
                    onClick={handleReset}
                    className="mt-4 md:mt-0 text-xs text-indigo-300 hover:text-indigo-200 border border-indigo-900/60 hover:border-indigo-800 px-4 py-2 rounded-xl transition-all"
                  >
                    Change File
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                  {/* Thumbnail */}
                  <div className="flex items-center justify-center p-6 bg-black/40 rounded-2xl border border-indigo-950/50 aspect-square max-h-[250px] relative group overflow-hidden">
                    {originalUrl && (file.type.startsWith("image/") || file.name.endsWith(".svg")) ? (
                      <img
                        src={originalUrl}
                        alt="Logo Thumbnail"
                        className="max-w-full max-h-full object-contain rounded"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-center">
                        <ImageIcon className="w-12 h-12 text-indigo-300/40 mb-2 animate-pulse" />
                        <span className="text-xs text-indigo-300/40">{file.name.split(".").pop()?.toUpperCase()} Document</span>
                      </div>
                    )}
                  </div>

                  {/* Settings */}
                  <div className="space-y-6">
                    <h4 className="font-semibold text-white text-sm">Tracing Configuration</h4>

                    {/* Transparency toggle */}
                    <div className="space-y-3">
                      <label className="text-xs text-indigo-300/70 font-medium block">
                        Background Transparency
                      </label>
                      <div className="flex items-center space-x-4">
                        <button
                          type="button"
                          onClick={() => setTransparent(true)}
                          className={`flex-1 py-3 px-4 rounded-xl text-xs font-semibold border transition-all ${
                            transparent
                              ? "bg-indigo-600/10 border-indigo-500 text-indigo-300"
                              : "bg-[#07090e]/40 border-indigo-950/50 text-indigo-300/40 hover:border-indigo-900"
                          }`}
                        >
                          Transparent Output
                        </button>
                        <button
                          type="button"
                          onClick={() => setTransparent(false)}
                          className={`flex-1 py-3 px-4 rounded-xl text-xs font-semibold border transition-all ${
                            !transparent
                              ? "bg-indigo-600/10 border-indigo-500 text-indigo-300"
                              : "bg-[#07090e]/40 border-indigo-950/50 text-indigo-300/40 hover:border-indigo-900"
                          }`}
                        >
                          Solid Background
                        </button>
                      </div>
                    </div>

                    {/* Background picker if solid */}
                    {!transparent && (
                      <div className="space-y-2 animate-fadeIn">
                        <label className="text-xs text-indigo-300/70 font-medium block">
                          Background Color
                        </label>
                        <div className="flex items-center space-x-3">
                          <input
                            type="color"
                            value={backgroundColor}
                            onChange={(e) => setBackgroundColor(e.target.value)}
                            className="w-10 h-10 rounded border-0 bg-transparent cursor-pointer"
                          />
                          <input
                            type="text"
                            value={backgroundColor}
                            onChange={(e) => setBackgroundColor(e.target.value)}
                            className="bg-[#07090e]/50 border border-indigo-950/60 rounded-xl px-4 py-2 text-xs text-white uppercase tracking-wider w-full focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                      </div>
                    )}

                    {/* Submit Button */}
                    <button
                      onClick={triggerRebuild}
                      className="w-full py-4 rounded-xl bg-gradient-to-r from-indigo-500 via-indigo-600 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white font-bold text-sm tracking-wide transition-all shadow-lg shadow-indigo-600/20 flex items-center justify-center space-x-2"
                    >
                      <span>Reconstruct Logo</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* State 2: PROCESSING */}
        {step === "processing" && (
          <div className="max-w-2xl mx-auto bg-[#0c0f17]/70 border border-indigo-950/50 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
            {/* Pulsating Glow */}
            <div className="absolute -top-10 left-1/2 -translate-x-1/2 w-44 h-44 bg-indigo-500/10 rounded-full blur-2xl animate-pulse" />

            <div className="flex flex-col items-center text-center mb-8">
              <div className="w-14 h-14 rounded-full bg-indigo-950/80 border border-indigo-900 flex items-center justify-center mb-4 relative">
                <RefreshCw className="w-6 h-6 text-indigo-400 animate-spin" />
              </div>
              <h3 className="text-lg font-bold text-white mb-1">AI Reconstruction Pipeline Active</h3>
              <p className="text-xs text-indigo-300/50">Processing logo layers. This may take up to 30 seconds.</p>
            </div>

            {/* Pipeline Steps Stepper */}
            <div className="space-y-4">
              {PIPELINE_STEPS.map((s, idx) => {
                const isCompleted = idx < activePipelineStep;
                const isActive = idx === activePipelineStep;
                
                return (
                  <div
                    key={idx}
                    className={`flex items-start space-x-4 p-4 rounded-2xl border transition-all ${
                      isActive
                        ? "bg-indigo-950/30 border-indigo-500/60 shadow-lg shadow-indigo-500/5"
                        : isCompleted
                        ? "bg-[#07090e]/20 border-indigo-950/40 opacity-70"
                        : "bg-transparent border-transparent opacity-30"
                    }`}
                  >
                    <div className="mt-0.5">
                      {isCompleted ? (
                        <div className="w-5 h-5 rounded-full bg-indigo-500 flex items-center justify-center">
                          <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                        </div>
                      ) : isActive ? (
                        <div className="w-5 h-5 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
                      ) : (
                        <div className="w-5 h-5 rounded-full border border-indigo-900" />
                      )}
                    </div>
                    <div>
                      <h4 className={`text-sm font-semibold ${isActive ? "text-white" : isCompleted ? "text-indigo-200" : "text-indigo-300/40"}`}>
                        Step {idx + 1}: {s.name}
                      </h4>
                      <p className="text-xs text-indigo-300/40 mt-0.5">{s.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* State 3: COMPLETE */}
        {step === "complete" && result && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            
            {/* Visual Comparison Sandbox (Left 8 columns) */}
            <div className="lg:col-span-8 bg-[#0c0f17]/60 border border-indigo-950/60 rounded-3xl p-6 shadow-2xl">
              
              {/* Toolbar */}
              <div className="flex items-center justify-between border-b border-indigo-950/50 pb-4 mb-6">
                <div className="flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                  <h3 className="text-sm font-bold text-white">Reconstruction Sandbox</h3>
                  <span className="text-[10px] text-indigo-400/70 bg-indigo-950/50 px-2 py-0.5 rounded border border-indigo-900/40 uppercase font-semibold">
                    Interactive Preview
                  </span>
                </div>

                {/* Controls */}
                <div className="flex items-center space-x-2">
                  <button
                    onClick={handleZoomOut}
                    className="p-2 rounded-lg bg-indigo-950/40 hover:bg-indigo-950/80 border border-indigo-900/60 text-indigo-300 hover:text-white transition-all"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-semibold text-indigo-200 px-2 min-w-[48px] text-center">
                    {zoom}%
                  </span>
                  <button
                    onClick={handleZoomIn}
                    className="p-2 rounded-lg bg-indigo-950/40 hover:bg-indigo-950/80 border border-indigo-900/60 text-indigo-300 hover:text-white transition-all"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    onClick={handleResetZoom}
                    className="p-2 rounded-lg bg-indigo-950/40 hover:bg-indigo-950/80 border border-indigo-900/60 text-indigo-300 hover:text-white transition-all"
                    title="Reset Zoom"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Sandbox viewport */}
              <div
                ref={containerRef}
                onWheel={handleWheel}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                className={`relative w-full aspect-square md:h-[520px] rounded-2xl overflow-hidden border border-indigo-950 select-none bg-black/40 flex items-center justify-center ${
                  zoom > 100 ? "cursor-grab active:cursor-grabbing" : ""
                }`}
              >
                {/* Transparency Chessboard Grid Background */}
                <div className="absolute inset-0 bg-transparent-grid pointer-events-none opacity-[0.05]" />

                {/* Logo display layers */}
                <div
                  className="w-full h-full flex items-center justify-center transition-transform duration-100 ease-out origin-center"
                  style={{
                    transform: `scale(${zoom / 100}) translate(${panOffset.x}px, ${panOffset.y}px)`,
                  }}
                >
                  {/* Before View: Original Low-Res (Left clipped) */}
                  {originalUrl && (
                    <div
                      className="absolute max-w-[85%] max-h-[85%] flex items-center justify-center pointer-events-none"
                      style={{
                        clipPath: `inset(0 ${100 - sliderPosition}% 0 0)`
                      }}
                    >
                      <img
                        src={originalUrl}
                        alt="Original Low-Res Logo"
                        className="max-w-full max-h-full object-contain pointer-events-none filter drop-shadow-2xl"
                      />
                    </div>
                  )}

                  {/* After View: Rebuilt Vector SVG (Right clipped) */}
                  {result.exports.svg && (
                    <div
                      className="absolute max-w-[85%] max-h-[85%] flex items-center justify-center pointer-events-none"
                      style={{
                        clipPath: `inset(0 0 0 ${sliderPosition}%)`
                      }}
                    >
                      <img
                        src={result.exports.svg}
                        alt="Reconstructed High-Res SVG Logo"
                        className="max-w-full max-h-full object-contain pointer-events-none filter drop-shadow-2xl"
                        style={{ imageRendering: "pixelated" }} // highlight vector smoothness
                      />
                    </div>
                  )}

                  {/* Interactive Text Bounding Boxes Overlay */}
                  {result.exports.svg && textLayers.length > 0 && (
                    <svg
                      viewBox={`0 0 ${result.dimensions.upscaled.width} ${result.dimensions.upscaled.height}`}
                      className="absolute max-w-[85%] max-h-[85%] w-full h-full z-20 pointer-events-none select-none"
                    >
                      {textLayers.map((layer) => {
                        const isSelected = selectedTextLayerId === layer.id;
                        return (
                          <g
                            key={layer.id}
                            className="pointer-events-auto cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTextLayerId(layer.id);
                            }}
                          >
                            <rect
                              x={layer.x}
                              y={layer.y}
                              width={layer.width}
                              height={layer.height}
                              fill={isSelected ? "rgba(99, 102, 241, 0.08)" : "transparent"}
                              stroke={isSelected ? "#6366f1" : layer.replace ? "#10b981" : "rgba(129, 140, 248, 0.35)"}
                              strokeWidth={isSelected ? 4 : 2}
                              strokeDasharray={layer.replace ? "none" : "5 3"}
                              className="transition-all hover:stroke-indigo-400"
                            />
                          </g>
                        );
                      })}
                    </svg>
                  )}
                </div>

                {/* Slide separator divider bar */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.5)] cursor-col-resize flex items-center justify-center"
                  style={{ left: `${sliderPosition}%` }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    sliderDragRef.current = true;
                  }}
                >
                  <div className="w-8 h-8 rounded-full border border-indigo-500 bg-[#07090e] shadow-xl flex items-center justify-center text-indigo-400 select-none cursor-col-resize hover:scale-105 active:scale-95 transition-all">
                    <MousePointer className="w-3.5 h-3.5" />
                  </div>
                </div>

                {/* Side tags */}
                <div className="absolute top-4 left-4 pointer-events-none py-1 px-3 rounded-full bg-black/60 backdrop-blur text-[10px] text-indigo-300 border border-indigo-950 font-bold uppercase tracking-wider">
                  Original (Pixelated)
                </div>
                <div className="absolute top-4 right-4 pointer-events-none py-1 px-3 rounded-full bg-indigo-600/80 backdrop-blur text-[10px] text-white border border-indigo-500/30 font-bold uppercase tracking-wider">
                  Vector Rebuilt (Sharp)
                </div>

                {/* Helper notice */}
                <div className="absolute bottom-4 left-4 right-4 pointer-events-none text-center">
                  <span className="py-1.5 px-4 rounded-xl bg-black/70 backdrop-blur text-[10px] text-indigo-200/50 inline-block font-semibold">
                    ↔️ Drag slider to compare • 🖱️ Scroll mouse wheel to zoom (up to 800%)
                  </span>
                </div>
              </div>

              {/* Extra dimension details */}
              <div className="grid grid-cols-2 gap-4 mt-6 text-center">
                <div className="bg-indigo-950/20 border border-indigo-950/40 p-4 rounded-2xl">
                  <span className="text-[10px] text-indigo-400 font-bold uppercase tracking-widest block mb-1">Original Resolution</span>
                  <span className="text-sm font-bold text-white">
                    {result.dimensions.original.width} × {result.dimensions.original.height} px
                  </span>
                </div>
                <div className="bg-indigo-950/20 border border-indigo-950/40 p-4 rounded-2xl">
                  <span className="text-[10px] text-indigo-400 font-bold uppercase tracking-widest block mb-1">Vector Scale Target</span>
                  <span className="text-sm font-bold text-white">
                    {result.dimensions.upscaled.width} × {result.dimensions.upscaled.height} px
                  </span>
                </div>
              </div>
            </div>

            {/* Export & Diagnostics Control Panel (Right 4 columns) */}
            <div className="lg:col-span-4 space-y-6">
              
              {/* Download Assets Hub */}
              <div className="bg-[#0c0f17]/70 border border-indigo-950/60 rounded-3xl p-6 shadow-2xl">
                <h3 className="text-base font-bold text-white mb-4 flex items-center space-x-2">
                  <Download className="w-5 h-5 text-indigo-400" />
                  <span>Download Package</span>
                </h3>

                <div className="space-y-3">
                  {/* SVG Download */}
                  <a
                    href={result.exports.svg}
                    download
                    className="flex items-center justify-between p-3.5 bg-indigo-950/20 hover:bg-indigo-950/50 rounded-2xl border border-indigo-950 hover:border-indigo-500/30 transition-all group"
                  >
                    <div>
                      <h4 className="text-xs font-bold text-white group-hover:text-indigo-300 transition-colors">SVG Vector</h4>
                      <p className="text-[10px] text-indigo-300/40">Scalable vector graphics, path anchor points</p>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                      <Download className="w-4 h-4" />
                    </div>
                  </a>

                  {/* PSD Download */}
                  <a
                    href={result.exports.psd}
                    download
                    className="flex items-center justify-between p-3.5 bg-indigo-950/20 hover:bg-indigo-950/50 rounded-2xl border border-indigo-950 hover:border-indigo-500/30 transition-all group"
                  >
                    <div>
                      <h4 className="text-xs font-bold text-white group-hover:text-indigo-300 transition-colors">Layered PSD (Photoshop)</h4>
                      <p className="text-[10px] text-indigo-300/40">Separate Background, Icon, and Text layers</p>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                      <Download className="w-4 h-4" />
                    </div>
                  </a>

                  {/* EPS Download */}
                  <a
                    href={result.exports.eps}
                    download
                    className="flex items-center justify-between p-3.5 bg-indigo-950/20 hover:bg-indigo-950/50 rounded-2xl border border-indigo-950 hover:border-indigo-500/30 transition-all group"
                  >
                    <div>
                      <h4 className="text-xs font-bold text-white group-hover:text-indigo-300 transition-colors">EPS Vector (Illustrator)</h4>
                      <p className="text-[10px] text-indigo-300/40">Encapsulated PostScript vector file</p>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                      <Download className="w-4 h-4" />
                    </div>
                  </a>

                  {/* PDF Download */}
                  <a
                    href={result.exports.pdf}
                    download
                    className="flex items-center justify-between p-3.5 bg-indigo-950/20 hover:bg-indigo-950/50 rounded-2xl border border-indigo-950 hover:border-indigo-500/30 transition-all group"
                  >
                    <div>
                      <h4 className="text-xs font-bold text-white group-hover:text-indigo-300 transition-colors">Print-Ready PDF</h4>
                      <p className="text-[10px] text-indigo-300/40">300 DPI vector document layout</p>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                      <Download className="w-4 h-4" />
                    </div>
                  </a>

                  {/* PNG 4k Download */}
                  <a
                    href={result.exports.png4k}
                    download
                    className="flex items-center justify-between p-3.5 bg-indigo-950/20 hover:bg-indigo-950/50 rounded-2xl border border-indigo-950 hover:border-indigo-500/30 transition-all group"
                  >
                    <div>
                      <h4 className="text-xs font-bold text-white group-hover:text-indigo-300 transition-colors">PNG (4000 × 4000)</h4>
                      <p className="text-[10px] text-indigo-300/40">Transparent ultra-high resolution raster</p>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                      <Download className="w-4 h-4" />
                    </div>
                  </a>

                  {/* PNG 2k Download */}
                  <a
                    href={result.exports.png2k}
                    download
                    className="flex items-center justify-between p-3.5 bg-indigo-950/20 hover:bg-indigo-950/50 rounded-2xl border border-indigo-950 hover:border-indigo-500/30 transition-all group"
                  >
                    <div>
                      <h4 className="text-xs font-bold text-white group-hover:text-indigo-300 transition-colors">PNG (2000 × 2000)</h4>
                      <p className="text-[10px] text-indigo-300/40">Standard transparent high resolution raster</p>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                      <Download className="w-4 h-4" />
                    </div>
                  </a>

                  {/* JPG 2k Download */}
                  <a
                    href={result.exports.jpg2k}
                    download
                    className="flex items-center justify-between p-3.5 bg-indigo-950/20 hover:bg-indigo-950/50 rounded-2xl border border-indigo-950 hover:border-indigo-500/30 transition-all group"
                  >
                    <div>
                      <h4 className="text-xs font-bold text-white group-hover:text-indigo-300 transition-colors">JPG (2000 × 2000)</h4>
                      <p className="text-[10px] text-indigo-300/40">Solid background raster export</p>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white transition-all">
                      <Download className="w-4 h-4" />
                    </div>
                  </a>
                </div>

                {/* Restart workflow */}
                <button
                  onClick={handleReset}
                  className="w-full mt-6 py-3 rounded-xl border border-indigo-900/60 hover:border-indigo-600 text-indigo-300 hover:text-white text-xs font-semibold tracking-wide transition-all bg-[#07090e]/40"
                >
                  Vectorize Another Logo
                </button>
              </div>

              {/* Fine-Tuning Controls */}
              <div className="bg-[#0c0f17]/70 border border-indigo-950/60 rounded-3xl p-6 shadow-2xl space-y-5">
                <h3 className="text-base font-bold text-white flex items-center space-x-2">
                  <Sliders className="w-5 h-5 text-indigo-400" />
                  <span>Vector Path Tuning</span>
                </h3>
                
                {/* Noise Slider */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-indigo-300/70 font-medium">Noise Filter (Despeckle)</span>
                    <span className="text-white font-bold">{turdSize} px</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="50"
                    value={turdSize}
                    onChange={(e) => setTurdSize(Number(e.target.value))}
                    className="w-full h-1 bg-indigo-950 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                  />
                  <p className="text-[10px] text-indigo-300/30">Ignores pixel noise spots smaller than this size.</p>
                </div>

                {/* Smoothness Slider */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-indigo-300/70 font-medium">Corner Smoothness</span>
                    <span className="text-white font-bold">{alphaMax}</span>
                  </div>
                  <input
                    type="range"
                    min="0.0"
                    max="1.3"
                    step="0.1"
                    value={alphaMax}
                    onChange={(e) => setAlphaMax(Number(e.target.value))}
                    className="w-full h-1 bg-indigo-950 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                  />
                  <p className="text-[10px] text-indigo-300/30">Higher values yield smooth curves; lower values yield sharp corners.</p>
                </div>

                {/* Text Mode Selector */}
                <div className="space-y-2">
                  <label className="text-xs text-indigo-300/70 font-medium block">
                    Text Reconstruction Mode
                  </label>
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => setTextMode("font")}
                      className={`flex-1 py-2 px-3 rounded-xl text-[10px] font-bold border transition-all ${
                        textMode === "font"
                          ? "bg-indigo-600/10 border-indigo-500 text-indigo-300"
                          : "bg-[#07090e]/40 border-indigo-950/50 text-indigo-300/40 hover:border-indigo-900"
                      }`}
                    >
                      Editable Font (Sharp)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTextMode("traced")}
                      className={`flex-1 py-2 px-3 rounded-xl text-[10px] font-bold border transition-all ${
                        textMode === "traced"
                          ? "bg-indigo-600/10 border-indigo-500 text-indigo-300"
                          : "bg-[#07090e]/40 border-indigo-950/50 text-indigo-300/40 hover:border-indigo-900"
                      }`}
                    >
                      Vector Paths (Traced)
                    </button>
                  </div>
                  <p className="text-[10px] text-indigo-300/30">
                    "Editable Font" replaces wobbly text shapes with clean vector text labels (Inter/Montserrat).
                  </p>
                </div>

                {/* Apply Button */}
                <button
                  onClick={triggerRebuild}
                  className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all flex items-center justify-center space-x-2 shadow-lg shadow-indigo-600/10"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Apply Tuning & Rebuild</span>
                </button>
              </div>

              {/* Color Diagnostics */}
              <div className="bg-[#0c0f17]/70 border border-indigo-950/60 rounded-3xl p-6 shadow-2xl">
                <h3 className="text-base font-bold text-white mb-4 flex items-center space-x-2">
                  <Palette className="w-5 h-5 text-indigo-400" />
                  <span>Dominant Color Palette</span>
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {result.colors.map((c, i) => {
                    const currentHex = c.hex;
                    const origHex = (c as any).originalHex || c.hex;
                    
                    return (
                      <div
                        key={i}
                        className="flex items-center space-x-2.5 p-2 bg-indigo-950/10 border border-indigo-950 rounded-xl hover:border-indigo-900 transition-all relative group"
                      >
                        {/* Color Swatch / Color Picker Input */}
                        <div className="w-8 h-8 rounded-lg border border-white/10 shrink-0 relative overflow-hidden" style={{ backgroundColor: currentHex }}>
                          <input
                            type="color"
                            value={currentHex}
                            onChange={(e) => handleColorChange(origHex, e.target.value)}
                            className="absolute inset-0 opacity-0 cursor-pointer scale-150"
                            title="Click to edit color layer"
                          />
                        </div>
                        {/* Text labels / Click to Copy */}
                        <div className="min-w-0 cursor-pointer flex-1" onClick={() => copyHex(currentHex)} title="Click to copy HEX to clipboard">
                          <span className="text-[10px] font-bold text-white uppercase group-hover:text-indigo-300 transition-colors block">
                            {currentHex}
                          </span>
                          <span className="text-[9px] text-indigo-300/30 block">
                            {(c.ratio * 100).toFixed(1)}% pixels
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Typography Layer Editor */}
              {textLayers.length > 0 && (
                <div className="bg-[#0c0f17]/70 border border-indigo-950/60 rounded-3xl p-6 shadow-2xl space-y-5">
                  <div className="flex justify-between items-center mb-1">
                    <h3 className="text-base font-bold text-white flex items-center space-x-2">
                      <Type className="w-5 h-5 text-indigo-400" />
                      <span>Typography Editor</span>
                    </h3>
                    <button
                      onClick={handleAddTextLayer}
                      className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300 border border-indigo-900/40 hover:border-indigo-700 px-3 py-1 rounded-xl transition-all bg-[#07090e]/40"
                    >
                      + Add New Text
                    </button>
                  </div>
                  <p className="text-[10px] text-indigo-300/40 leading-relaxed">
                    Select a text box on the canvas or from the list below. Check "Reconstruct Font" to replace wobbly paths with clean vector Google Fonts.
                  </p>
                  
                  <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                    {textLayers.map((layer, idx) => {
                      const isSelected = selectedTextLayerId === layer.id;
                      return (
                        <div
                          key={layer.id || idx}
                          onClick={() => setSelectedTextLayerId(layer.id)}
                          className={`p-3.5 rounded-2xl border transition-all cursor-pointer space-y-2.5 ${
                            isSelected
                              ? "bg-indigo-950/20 border-indigo-500 shadow-md shadow-indigo-500/5"
                              : "bg-indigo-950/5 border-indigo-950/80 hover:border-indigo-900"
                          }`}
                        >
                          {/* Title (replace checkbox + delete btn) */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                              <input
                                type="checkbox"
                                checked={layer.replace || false}
                                onChange={(e) => handleUpdateTextLayer(layer.id, "replace", e.target.checked)}
                                onClick={(e) => e.stopPropagation()}
                                className="rounded border-indigo-950 text-indigo-600 focus:ring-indigo-500 w-3.5 h-3.5 cursor-pointer bg-black/40"
                                id={`replace-${layer.id}`}
                              />
                              <label
                                htmlFor={`replace-${layer.id}`}
                                className="text-xs font-bold text-white cursor-pointer select-none"
                              >
                                Reconstruct Font
                              </label>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteTextLayer(layer.id);
                              }}
                              className="text-[10px] font-semibold text-red-400/80 hover:text-red-400 transition-colors"
                            >
                              Delete
                            </button>
                          </div>

                          {/* Content Input */}
                          <div className="space-y-1">
                            <span className="text-[9px] text-indigo-300/40 uppercase font-bold block">Text Content</span>
                            <input
                              type="text"
                              value={layer.text}
                              onChange={(e) => handleUpdateTextLayer(layer.id, "text", e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              className="w-full bg-black/40 border border-indigo-950/60 focus:border-indigo-500 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none"
                              placeholder="Enter text string..."
                            />
                          </div>

                          {/* Detail panel if selected and replaced */}
                          {isSelected && layer.replace && (
                            <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-indigo-950/30 animate-fadeIn" onClick={(e) => e.stopPropagation()}>
                              {/* Font Family */}
                              <div className="space-y-1">
                                <span className="text-[8px] text-indigo-300/40 uppercase font-bold block">Font Family</span>
                                <select
                                  value={layer.fontFamily || "Arial"}
                                  onChange={(e) => handleUpdateTextLayer(layer.id, "fontFamily", e.target.value)}
                                  className="w-full bg-black/50 border border-indigo-950/60 rounded-lg px-2 py-1 text-[10px] text-white focus:outline-none"
                                >
                                  <option value="Arial">Arial (Sans)</option>
                                  <option value="Montserrat">Montserrat</option>
                                  <option value="Inter">Inter</option>
                                  <option value="Poppins">Poppins</option>
                                  <option value="Playfair Display">Playfair Display</option>
                                  <option value="Georgia">Georgia (Serif)</option>
                                  <option value="Courier New">Courier (Mono)</option>
                                </select>
                              </div>

                              {/* Color picker */}
                              <div className="space-y-1">
                                <span className="text-[8px] text-indigo-300/40 uppercase font-bold block">Color</span>
                                <div className="flex items-center space-x-1.5">
                                  <input
                                    type="color"
                                    value={layer.color || "#000000"}
                                    onChange={(e) => handleUpdateTextLayer(layer.id, "color", e.target.value)}
                                    className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0"
                                  />
                                  <input
                                    type="text"
                                    value={layer.color || ""}
                                    onChange={(e) => handleUpdateTextLayer(layer.id, "color", e.target.value)}
                                    className="bg-black/50 border border-indigo-950/60 rounded-lg px-1.5 py-1 text-[9px] text-white uppercase focus:outline-none w-full"
                                  />
                                </div>
                              </div>

                              {/* Font Size */}
                              <div className="space-y-1">
                                <span className="text-[8px] text-indigo-300/40 uppercase font-bold block">Font Size (px)</span>
                                <input
                                  type="number"
                                  value={layer.height}
                                  onChange={(e) => handleUpdateTextLayer(layer.id, "height", Number(e.target.value))}
                                  className="w-full bg-black/50 border border-indigo-950/60 rounded-lg px-2 py-1 text-[10px] text-white focus:outline-none"
                                />
                              </div>

                              {/* Weight */}
                              <div className="space-y-1">
                                <span className="text-[8px] text-indigo-300/40 uppercase font-bold block">Font Weight</span>
                                <select
                                  value={layer.fontWeight || "bold"}
                                  onChange={(e) => handleUpdateTextLayer(layer.id, "fontWeight", e.target.value)}
                                  className="w-full bg-black/50 border border-indigo-950/60 rounded-lg px-2 py-1 text-[10px] text-white focus:outline-none"
                                >
                                  <option value="normal">Normal</option>
                                  <option value="bold">Bold</option>
                                </select>
                              </div>

                              {/* Letter spacing */}
                              <div className="space-y-1">
                                <span className="text-[8px] text-indigo-300/40 uppercase font-bold block">Spacing (em)</span>
                                <input
                                  type="text"
                                  value={layer.letterSpacing || "0.05em"}
                                  onChange={(e) => handleUpdateTextLayer(layer.id, "letterSpacing", e.target.value)}
                                  className="w-full bg-black/50 border border-indigo-950/60 rounded-lg px-2 py-1 text-[10px] text-white focus:outline-none"
                                />
                              </div>

                              {/* Empty grid space */}
                              <div className="space-y-1"></div>

                              {/* Nudges */}
                              <div className="space-y-1 col-span-2 mt-1">
                                <span className="text-[8px] text-indigo-300/40 uppercase font-bold block">Nudge Position</span>
                                <div className="grid grid-cols-4 gap-1.5">
                                  <button
                                    onClick={() => handleUpdateTextLayer(layer.id, "x", layer.x - 5)}
                                    className="py-1 rounded bg-[#07090e] hover:bg-indigo-950 border border-indigo-950 hover:border-indigo-900 text-[10px] text-indigo-300 hover:text-white transition-all font-semibold"
                                  >
                                    ← Left
                                  </button>
                                  <button
                                    onClick={() => handleUpdateTextLayer(layer.id, "x", layer.x + 5)}
                                    className="py-1 rounded bg-[#07090e] hover:bg-indigo-950 border border-indigo-950 hover:border-indigo-900 text-[10px] text-indigo-300 hover:text-white transition-all font-semibold"
                                  >
                                    Right →
                                  </button>
                                  <button
                                    onClick={() => handleUpdateTextLayer(layer.id, "y", layer.y - 5)}
                                    className="py-1 rounded bg-[#07090e] hover:bg-indigo-950 border border-indigo-950 hover:border-indigo-900 text-[10px] text-indigo-300 hover:text-white transition-all font-semibold"
                                  >
                                    ↑ Up
                                  </button>
                                  <button
                                    onClick={() => handleUpdateTextLayer(layer.id, "y", layer.y + 5)}
                                    className="py-1 rounded bg-[#07090e] hover:bg-indigo-950 border border-indigo-950 hover:border-indigo-900 text-[10px] text-indigo-300 hover:text-white transition-all font-semibold"
                                  >
                                    Down ↓
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <button
                    onClick={triggerRebuild}
                    className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs tracking-wide transition-all shadow-lg shadow-indigo-600/10 flex items-center justify-center space-x-2"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Apply Typography & Rebuild</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* State 4: ERROR */}
        {step === "error" && (
          <div className="max-w-md mx-auto bg-[#0c0f17]/80 border border-red-950 rounded-3xl p-8 shadow-2xl text-center">
            <div className="w-16 h-16 rounded-full bg-red-950/20 border border-red-900 flex items-center justify-center mx-auto mb-6">
              <AlertCircle className="w-8 h-8 text-red-500" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Reconstruction Failed</h3>
            <p className="text-xs text-red-300/60 mb-6 leading-relaxed">
              {errorMsg || "An unexpected error occurred during image segmentation or path compilation."}
            </p>
            <div className="flex flex-col space-y-3">
              <button
                onClick={triggerRebuild}
                className="w-full py-3 rounded-xl bg-red-900 hover:bg-red-800 text-white font-semibold text-sm transition-all"
              >
                Retry Processing
              </button>
              <button
                onClick={handleReset}
                className="w-full py-3 rounded-xl border border-indigo-900/60 hover:border-indigo-700 text-indigo-300 hover:text-white text-xs font-semibold transition-all"
              >
                Upload New Image
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
