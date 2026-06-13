import os
import threading
import tkinter as tk
from tkinter import ttk, filedialog, messagebox
from PIL import Image, ImageTk

# Import vectorizer functions
from vectorizer import vectorize_logo

class VectorForgeApp(tk.Tk):
    def __init__(self):
        super().__init__()
        
        self.title("VectorForge Desktop - AI Logo Rebuilder")
        self.geometry("1100x720")
        self.minsize(950, 650)
        self.configure(bg="#07090e")
        
        # Application state
        self.input_file_path = None
        self.output_directory = None
        self.processing = False
        self.dominant_colors = []
        
        # Apply dark theme styles
        self.setup_styles()
        
        # Create grid layouts
        self.create_widgets()
        
    def setup_styles(self):
        # Configure styles
        style = ttk.Style()
        style.theme_use("clam")
        
        # Colors
        bg_dark = "#07090e"
        bg_card = "#0c0f17"
        indigo = "#6366f1"
        text_white = "#f1f3f7"
        
        # Configure standard widgets
        style.configure(".", bg=bg_dark, foreground=text_white)
        style.configure("TFrame", background=bg_dark)
        style.configure("Card.TFrame", background=bg_card, borderwidth=1, relief="solid")
        
        # Label styles
        style.configure("TLabel", background=bg_dark, foreground=text_white, font=("Arial", 10))
        style.configure("Title.TLabel", font=("Arial", 16, "bold"), foreground="#ffffff")
        style.configure("Header.TLabel", font=("Arial", 12, "bold"), foreground="#ffffff")
        style.configure("Sub.TLabel", font=("Arial", 9), foreground="#a5b4fc")
        style.configure("CardHeader.TLabel", background=bg_card, font=("Arial", 11, "bold"), foreground="#ffffff")
        style.configure("CardText.TLabel", background=bg_card, font=("Arial", 9), foreground="#94a3b8")
        
        # Checkbutton style
        style.configure("TCheckbutton", background=bg_card, foreground=text_white, font=("Arial", 9))
        style.map("TCheckbutton",
                  background=[("active", bg_card)],
                  foreground=[("active", text_white)])
                  
        # Button styles
        style.configure("TButton",
                        background="#312e81",
                        foreground=text_white,
                        font=("Arial", 10, "bold"),
                        borderwidth=0,
                        focuscolor="none",
                        padding=8)
        style.map("TButton",
                  background=[("active", "#4338ca"), ("disabled", "#1e1b4b")],
                  foreground=[("active", "#ffffff")])
                  
        style.configure("Accent.TButton",
                        background=indigo,
                        foreground="#ffffff",
                        font=("Arial", 10, "bold"))
        style.map("Accent.TButton",
                  background=[("active", "#4f46e5"), ("disabled", "#1e1b4b")])
                  
        style.configure("Browse.TButton",
                        background="#1e293b",
                        foreground=text_white,
                        font=("Arial", 9, "bold"))
        style.map("Browse.TButton",
                  background=[("active", "#334155")])
                  
        # Progressbar style
        style.configure("TProgressbar",
                        troughcolor=bg_card,
                        background=indigo,
                        lightcolor=indigo,
                        darkcolor=indigo,
                        thickness=6)
                        
    def create_widgets(self):
        # Header / Title Bar
        header_frame = ttk.Frame(self, padding=(20, 15, 20, 10))
        header_frame.pack(fill="x", side="top")
        
        title_lbl = ttk.Label(header_frame, text="VectorForge AI", style="Title.TLabel")
        title_lbl.pack(side="left")
        
        sub_lbl = ttk.Label(header_frame, text=" •  Logo Rebuilder & Vectorizer Desktop", style="Sub.TLabel")
        sub_lbl.pack(side="left", padx=10, pady=5)
        
        version_lbl = ttk.Label(header_frame, text="v1.0 Local Engine", style="Sub.TLabel")
        version_lbl.pack(side="right")
        
        # Main body content split into two panes (Left Settings, Right Preview)
        body_frame = ttk.Frame(self, padding=(20, 0, 20, 20))
        body_frame.pack(fill="both", expand=True)
        
        # Left pane (Settings - 450px width)
        left_pane = ttk.Frame(body_frame)
        left_pane.pack(side="left", fill="both")
        
        # Upload Card
        upload_card = ttk.Frame(left_pane, style="Card.TFrame", padding=15)
        upload_card.pack(fill="x", pady=(0, 15))
        
        upload_header = ttk.Label(upload_card, text="Logo Upload", style="CardHeader.TLabel")
        upload_header.pack(anchor="w", pady=(0, 5))
        
        self.upload_btn = tk.Button(
            upload_card,
            text="📁  Drag & Drop or Click to Browse",
            font=("Arial", 10, "bold"),
            bg="#0f172a",
            fg="#6366f1",
            activebackground="#1e293b",
            activeforeground="#a5b4fc",
            bd=1,
            relief="flat",
            highlightthickness=0,
            padx=10,
            pady=20,
            cursor="hand2",
            command=self.browse_input_file
        )
        self.upload_btn.pack(fill="x", pady=5)
        
        self.file_info_lbl = ttk.Label(upload_card, text="No file selected (Supports PNG, JPG, WEBP, SVG)", style="CardText.TLabel")
        self.file_info_lbl.pack(anchor="w", pady=2)
        
        # Configuration Settings Card
        settings_card = ttk.Frame(left_pane, style="Card.TFrame", padding=15)
        settings_card.pack(fill="both", expand=True, pady=(0, 10))
        
        settings_header = ttk.Label(settings_card, text="Tracing Settings", style="CardHeader.TLabel")
        settings_header.pack(anchor="w", pady=(0, 10))
        
        # Background transparency toggle
        self.trans_var = tk.BooleanVar(value=True)
        self.trans_cb = ttk.Checkbutton(
            settings_card,
            text="Transparent Output (Remove Solid Background)",
            variable=self.trans_var,
            command=self.toggle_bg_input
        )
        self.trans_cb.pack(anchor="w", pady=(0, 10))
        
        # Custom background color input
        self.bg_frame = ttk.Frame(settings_card)
        self.bg_frame.pack(fill="x", pady=(0, 15))
        
        bg_lbl = ttk.Label(self.bg_frame, text="Solid Background Color:", style="CardText.TLabel")
        bg_lbl.pack(side="left")
        
        self.bg_entry = ttk.Entry(self.bg_frame, width=10, font=("Arial", 9))
        self.bg_entry.insert(0, "#FFFFFF")
        self.bg_entry.pack(side="left", padx=10)
        self.bg_frame.pack_forget() # Hide by default since transparency is active
        
        # Slider parameters (Turd size, corner threshold)
        slider_frame = ttk.Frame(settings_card)
        slider_frame.pack(fill="x", pady=(0, 10))
        
        turd_header_frame = ttk.Frame(slider_frame)
        turd_header_frame.pack(fill="x")
        ttk.Label(turd_header_frame, text="Noise Filter (Speckle)", style="CardText.TLabel").pack(side="left")
        self.turd_val_lbl = ttk.Label(turd_header_frame, text="5 px", style="Sub.TLabel")
        self.turd_val_lbl.pack(side="right")
        
        self.turd_scale = ttk.Scale(
            slider_frame,
            from_=1,
            to=50,
            value=5,
            command=lambda val: self.turd_val_lbl.config(text=f"{int(float(val))} px")
        )
        self.turd_scale.pack(fill="x", pady=(2, 12))
        
        corner_header_frame = ttk.Frame(slider_frame)
        corner_header_frame.pack(fill="x")
        ttk.Label(corner_header_frame, text="Corner Tightness", style="CardText.TLabel").pack(side="left")
        self.corner_val_lbl = ttk.Label(corner_header_frame, text="60", style="Sub.TLabel")
        self.corner_val_lbl.pack(side="right")
        
        self.corner_scale = ttk.Scale(
            slider_frame,
            from_=10,
            to=150,
            value=60,
            command=lambda val: self.corner_val_lbl.config(text=f"{int(float(val))}")
        )
        self.corner_scale.pack(fill="x", pady=(2, 12))
        
        color_header_frame = ttk.Frame(slider_frame)
        color_header_frame.pack(fill="x")
        ttk.Label(color_header_frame, text="Color Precision", style="CardText.TLabel").pack(side="left")
        self.color_val_lbl = ttk.Label(color_header_frame, text="6", style="Sub.TLabel")
        self.color_val_lbl.pack(side="right")
        
        self.color_scale = ttk.Scale(
            slider_frame,
            from_=2,
            to=16,
            value=6,
            command=lambda val: self.color_val_lbl.config(text=f"{int(float(val))}")
        )
        self.color_scale.pack(fill="x", pady=(2, 12))
        
        # Dimensions / Target Scale
        size_frame = ttk.Frame(settings_card)
        size_frame.pack(fill="x", pady=(0, 15))
        ttk.Label(size_frame, text="Target Rebuild Width:", style="CardText.TLabel").pack(side="left")
        self.width_entry = ttk.Entry(size_frame, width=8, font=("Arial", 10))
        self.width_entry.insert(0, "2000")
        self.width_entry.pack(side="left", padx=10)
        ttk.Label(size_frame, text="px (Keep aspect ratio)", style="CardText.TLabel").pack(side="left")
        
        # Dominant Colors display area
        self.palette_frame = ttk.Frame(settings_card)
        self.palette_frame.pack(fill="x", pady=(0, 10))
        self.palette_lbl = ttk.Label(self.palette_frame, text="Dominant Brand Palette:", style="CardText.TLabel")
        self.palette_lbl.pack(anchor="w", pady=(0, 5))
        self.colors_canvas = tk.Canvas(self.palette_frame, height=35, bg="#0c0f17", highlightthickness=0)
        self.colors_canvas.pack(fill="x")
        
        # Action Button Frame
        action_frame = ttk.Frame(left_pane)
        action_frame.pack(fill="x", pady=(5, 0))
        
        self.progress_bar = ttk.Progressbar(action_frame, mode="determinate", value=0)
        self.progress_bar.pack(fill="x", pady=(0, 10))
        self.progress_bar.pack_forget() # hidden when not running
        
        self.status_lbl = ttk.Label(action_frame, text="Idle", font=("Arial", 9, "italic"), foreground="#94a3b8")
        self.status_lbl.pack(anchor="w", pady=(0, 10))
        
        self.reconstruct_btn = ttk.Button(
            action_frame,
            text="⚡  Reconstruct & Export Vector",
            style="Accent.TButton",
            command=self.start_reconstruction
        )
        self.reconstruct_btn.pack(fill="x")
        
        # Right pane (Preview tabs - 650px width)
        right_pane = ttk.Frame(body_frame, padding=(20, 0, 0, 0))
        right_pane.pack(side="right", fill="both", expand=True)
        
        # Create Notebook / tabs
        self.notebook = ttk.Notebook(right_pane)
        self.notebook.pack(fill="both", expand=True)
        
        # Original Image Tab
        self.orig_tab = tk.Frame(self.notebook, bg="#07090e")
        self.notebook.add(self.orig_tab, text=" Original Low-Res ")
        
        self.orig_preview_lbl = tk.Label(self.orig_tab, text="No Image Uploaded\n\nUpload a file on the left side to display a preview.", font=("Arial", 11), bg="#07090e", fg="#94a3b8")
        self.orig_preview_lbl.pack(fill="both", expand=True)
        
        # Rebuilt Vector Tab
        self.vector_tab = tk.Frame(self.notebook, bg="#07090e")
        self.notebook.add(self.vector_tab, text=" Vector Rebuilt (Sharp) ")
        
        self.vector_preview_lbl = tk.Label(self.vector_tab, text="Not Reconstructed Yet\n\nConfigure settings and click Reconstruct to vectorize.", font=("Arial", 11), bg="#07090e", fg="#94a3b8")
        self.vector_preview_lbl.pack(fill="both", expand=True)
        
    def toggle_bg_input(self):
        if self.trans_var.get():
            self.bg_frame.pack_forget()
        else:
            self.bg_frame.pack(fill="x", pady=(0, 15))
            
    def browse_input_file(self):
        file_path = filedialog.askopenfilename(
            title="Open Logo File",
            filetypes=[("Image Files", "*.png;*.jpg;*.jpeg;*.webp;*.svg")]
        )
        if file_path:
            self.input_file_path = file_path
            file_name = os.path.basename(file_path)
            file_size_mb = os.path.getsize(file_path) / (1024 * 1024)
            self.file_info_lbl.config(
                text=f"{file_name} ({file_size_mb:.2f} MB)",
                foreground="#ffffff"
            )
            
            # Load and display original preview
            self.display_original_preview(file_path)
            
            # Fetch dominant colors
            self.update_colors_palette(file_path)
            
    def display_original_preview(self, file_path):
        try:
            img = Image.open(file_path)
            # Resize image to fit label viewport
            self.update_preview_label(img, self.orig_preview_lbl)
        except Exception as e:
            messagebox.showerror("Preview Error", f"Failed to load image preview: {str(e)}")
            
    def update_preview_label(self, img, label):
        # Calculate aspect ratio
        label_w = label.winfo_width() if label.winfo_width() > 100 else 500
        label_h = label.winfo_height() if label.winfo_height() > 100 else 500
        
        img_w, img_h = img.size
        ratio = min(label_w / img_w, label_h / img_h)
        new_w = max(10, int(img_w * ratio * 0.9))
        new_h = max(10, int(img_h * ratio * 0.9))
        
        resized_img = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
        img_tk = ImageTk.PhotoImage(resized_img)
        
        # Save reference to prevent garbage collection
        label.config(image=img_tk, text="")
        label.image = img_tk
        
    def update_colors_palette(self, file_path):
        try:
            # Extract dominant colors
            self.dominant_colors = get_dominant_colors(file_path)
            self.colors_canvas.delete("all")
            
            # Draw color blocks
            x_offset = 5
            for color in self.dominant_colors:
                self.colors_canvas.create_rectangle(
                    x_offset, 5, x_offset + 30, 30,
                    fill=color, outline="#ffffff", width=1
                )
                self.colors_canvas.create_text(
                    x_offset + 15, 20,
                    text="", fill="#000000"
                )
                x_offset += 40
        except Exception as e:
            print("Failed to load dominant palette:", e)
            
    def start_reconstruction(self):
        if not self.input_file_path:
            messagebox.showwarning("Missing Input", "Please select a logo image first.")
            return
            
        if self.processing:
            return
            
        # Select output folder
        output_dir = filedialog.askdirectory(title="Select Destination Folder for Rebuilt Vector Files")
        if not output_dir:
            return
            
        self.output_directory = output_dir
        self.processing = True
        self.reconstruct_btn.config(state="disabled", text="⚡  Processing Logo...")
        self.progress_bar.pack(fill="x", pady=(0, 10))
        self.progress_bar.config(value=0)
        self.status_lbl.config(text="Initializing Vectorization Pipeline...", foreground="#6366f1")
        
        # Run process in a separate background thread to keep Tkinter UI fluid and responsive
        thread = threading.Thread(target=self.run_pipeline)
        thread.daemon = True
        thread.start()
        
    def run_pipeline(self):
        try:
            # Step 1: Preprocess parameters
            turd_size = int(self.turd_scale.get())
            corner_thresh = int(self.corner_scale.get())
            color_prec = int(self.color_scale.get())
            
            try:
                target_w = int(self.width_entry.get())
            except ValueError:
                target_w = 2000
                
            transparent = self.trans_var.get()
            bg_color = self.bg_entry.get() if not transparent else None
            
            # Step 2: Update UI status
            self.set_status("Applying edge filters & upscaling pixels...", 25)
            
            # Step 3: Run vectorizer
            self.set_status("Converting raster shapes to vector curves (Rust-based vtracer)...", 50)
            result = vectorize_logo(
                input_image_path=self.input_file_path,
                output_dir=self.output_directory,
                target_width=target_w,
                transparent=transparent,
                custom_bg=bg_color,
                turd_size=turd_size,
                alpha_max=1.0,
                color_precision=color_prec,
                corner_threshold=corner_thresh
            )
            
            # Step 4: PDF & EPS generation
            self.set_status("Compiling vector PDF and EPS PostScript layers...", 80)
            
            # Step 5: Finalize and display vector preview
            self.set_status("Reconstruction complete! Loading final vector preview...", 95)
            self.after(100, lambda: self.finish_reconstruction(result))
            
        except Exception as e:
            self.after(100, lambda: self.handle_error(e))
            
    def set_status(self, text, progress_value):
        self.after(100, lambda: self.status_lbl.config(text=text))
        self.after(100, lambda: self.progress_bar.config(value=progress_value))
        
    def finish_reconstruction(self, result):
        self.processing = False
        self.reconstruct_btn.config(state="normal", text="⚡  Reconstruct & Export Vector")
        self.progress_bar.config(value=100)
        self.status_lbl.config(text="Success! Rebuilt files saved to export folder.", foreground="#10b981")
        
        # Switch tab to vector rebuilt
        self.notebook.select(self.vector_tab)
        
        # Load and display vector output preview (using PNG 2K copy)
        if os.path.exists(result["png2k"]):
            try:
                img = Image.open(result["png2k"])
                self.update_preview_label(img, self.vector_preview_lbl)
            except Exception as e:
                print("Failed to show output preview:", e)
                
        # Show success alert dialog box
        messagebox.showinfo(
            "Reconstruction Complete",
            f"Successfully vectorized and rebuilt the logo! All asset files have been generated:\n\n"
            f"1. SVG Vector: {os.path.basename(result['svg'])}\n"
            f"2. PDF Vector: {os.path.basename(result['pdf'])}\n"
            f"3. EPS Vector: {os.path.basename(result['eps'])}\n"
            f"4. High-Res PNG (2K/4K) & JPG copies\n\n"
            f"Saved in: {self.output_directory}"
        )
        
    def handle_error(self, error):
        self.processing = False
        self.reconstruct_btn.config(state="normal", text="⚡  Reconstruct & Export Vector")
        self.progress_bar.pack_forget()
        self.status_lbl.config(text="Failed. An error occurred.", foreground="#ef4444")
        messagebox.showerror("Error", f"An error occurred in the reconstruction pipeline:\n\n{str(error)}")

if __name__ == "__main__":
    app = VectorForgeApp()
    app.mainloop()
