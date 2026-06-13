import os
import re
import math
import xml.etree.ElementTree as ET
from PIL import Image
import numpy as np
import vtracer

# Import ReportLab for PDF compilation
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor

# Calculate color distance
def color_distance(c1, c2):
    return math.sqrt(sum((a - b) ** 2 for a, b in zip(c1, c2)))

# Pre-process image to replace solid background with transparency
def preprocess_transparency(input_path, output_path, tolerance=45):
    img = Image.open(input_path).convert("RGBA")
    # Sample boundary pixels to find background color
    width, height = img.size
    pixels = list(img.getdata())
    
    # Check edges
    boundary_pixels = []
    for x in range(width):
        boundary_pixels.append(pixels[x]) # top
        boundary_pixels.append(pixels[(height-1)*width + x]) # bottom
    for y in range(height):
        boundary_pixels.append(pixels[y*width]) # left
        boundary_pixels.append(pixels[y*width + width - 1]) # right
        
    # Find most common color that is fully opaque
    opaque_pixels = [p for p in boundary_pixels if p[3] > 100]
    if not opaque_pixels:
        # Already transparent
        img.save(output_path, "PNG")
        return None
        
    # Group similar boundary colors
    color_counts = {}
    for p in opaque_pixels:
        rgb = p[:3]
        found = False
        for c in color_counts:
            if color_distance(rgb, c) < 20:
                color_counts[c] += 1
                found = True
                break
        if not found:
            color_counts[rgb] = 1
            
    if not color_counts:
        img.save(output_path, "PNG")
        return None
        
    bg_color = max(color_counts, key=color_counts.get)
    
    # Make background pixels transparent using fast vectorized NumPy operations
    arr = np.array(img)  # shape: (height, width, 4)
    tol_sq = tolerance ** 2
    
    rgb = arr[:, :, :3].astype(np.float32)
    bg_rgb = np.array(bg_color, dtype=np.float32)
    
    # Calculate squared distance to background color
    dist_sq = np.sum((rgb - bg_rgb) ** 2, axis=-1)
    
    # Create mask where alpha is low OR color is close to background color
    mask = (arr[:, :, 3] < 50) | (dist_sq < tol_sq)
    
    # Set matching pixels to transparent white
    arr[mask] = [255, 255, 255, 0]
    
    new_img = Image.fromarray(arr)
    new_img.save(output_path, "PNG")
    return bg_color

# Extract dominant colors from image
def get_dominant_colors(image_path, max_colors=8):
    img = Image.open(image_path).convert("RGBA")
    img.thumbnail((200, 200)) # resize to speed up
    pixels = [p[:3] for p in img.getdata() if p[3] > 100]
    
    if not pixels:
        return []
        
    # Simple quantization / clustering
    clusters = []
    for p in pixels:
        found = False
        for c in clusters:
            if color_distance(p, c["color"]) < 45:
                # average color
                count = c["count"]
                c["color"] = tuple((c["color"][i]*count + p[i]) / (count + 1) for i in range(3))
                c["count"] += 1
                found = True
                break
        if not found:
            clusters.append({"color": p, "count": 1})
            
    clusters.sort(key=lambda x: x["count"], reverse=True)
    
    hex_colors = []
    for c in clusters[:max_colors]:
        r, g, b = [int(round(x)) for x in c["color"]]
        hex_str = f"#{r:02X}{g:02X}{b:02X}"
        hex_colors.append(hex_str)
        
    return hex_colors

# Parse SVG path token stream
def parse_svg_path(path_str):
    commands = []
    # Tokenize path
    tokens = re.split(r'([MmLlHhVvCcSsQqTtZz])', path_str)
    current_cmd = ""
    
    for token in tokens:
        token = token.strip()
        if not token:
            continue
        if re.match(r'^[MmLlHhVvCcSsQqTtZz]$', token):
            current_cmd = token
            if current_cmd.lower() == 'z':
                commands.append({'cmd': current_cmd, 'args': []})
        else:
            # Match decimal numbers including signs
            args = [float(x) for x in re.findall(r'-?\d*\.?\d+(?:e[-+]?\d+)?', token)]
            if current_cmd:
                commands.append({'cmd': current_cmd, 'args': args})
                
    return commands

# Build PDF from SVG paths using ReportLab
def compile_pdf(svg_path, pdf_path, width, height, bg_hex=None):
    doc = canvas.Canvas(pdf_path, pagesize=(width, height))
    
    # Draw background
    if bg_hex and bg_hex != "transparent":
        doc.setFillColor(HexColor(bg_hex))
        doc.rect(0, 0, width, height, fill=True, stroke=False)
        
    # Parse SVG elements
    tree = ET.parse(svg_path)
    root = tree.getroot()
    
    # Namespace handling
    ns = {'svg': 'http://www.w3.org/2000/svg'}
    paths = root.findall('.//{http://www.w3.org/2000/svg}path')
    if not paths:
        paths = root.findall('.//path') # fallback if no namespace
        
    for p in paths:
        d = p.get('d', '')
        fill = p.get('fill', '#000000')
        if fill == 'none':
            continue
            
        doc.setFillColor(HexColor(fill))
        path_cmds = parse_svg_path(d)
        
        pdf_path_obj = doc.beginPath()
        cur_x, cur_y = 0, 0
        start_x, start_y = 0, 0
        
        for c in path_cmds:
            cmd = c['cmd']
            args = c['args']
            
            idx = 0
            while idx < len(args) or cmd.lower() == 'z':
                if cmd == 'M':
                    x, y = args[idx], height - args[idx+1] # Y inversion
                    pdf_path_obj.moveTo(x, y)
                    cur_x, cur_y = args[idx], args[idx+1]
                    start_x, start_y = cur_x, cur_y
                    idx += 2
                elif cmd == 'm':
                    x, y = cur_x + args[idx], height - (cur_y + args[idx+1])
                    pdf_path_obj.moveTo(x, y)
                    cur_x += args[idx]
                    cur_y += args[idx+1]
                    idx += 2
                elif cmd == 'L':
                    x, y = args[idx], height - args[idx+1]
                    pdf_path_obj.lineTo(x, y)
                    cur_x, cur_y = args[idx], args[idx+1]
                    idx += 2
                elif cmd == 'l':
                    x, y = cur_x + args[idx], height - (cur_y + args[idx+1])
                    pdf_path_obj.lineTo(x, y)
                    cur_x += args[idx]
                    cur_y += args[idx+1]
                    idx += 2
                elif cmd == 'C':
                    x1, y1 = args[idx], height - args[idx+1]
                    x2, y2 = args[idx+2], height - args[idx+3]
                    x, y = args[idx+4], height - args[idx+5]
                    pdf_path_obj.curveTo(x1, y1, x2, y2, x, y)
                    cur_x, cur_y = args[idx+4], args[idx+5]
                    idx += 6
                elif cmd == 'c':
                    x1, y1 = cur_x + args[idx], height - (cur_y + args[idx+1])
                    x2, y2 = cur_x + args[idx+2], height - (cur_y + args[idx+3])
                    x, y = cur_x + args[idx+4], height - (cur_y + args[idx+5])
                    pdf_path_obj.curveTo(x1, y1, x2, y2, x, y)
                    cur_x += args[idx+4]
                    cur_y += args[idx+5]
                    idx += 6
                elif cmd.lower() == 'z':
                    pdf_path_obj.close()
                    cur_x, cur_y = start_x, start_y
                    break
                else:
                    idx += len(args) or 1
                    
        doc.drawPath(pdf_path_obj, fill=True, stroke=False, fillMode=0)
        
    doc.showPage()
    doc.save()

# Build EPS from SVG paths using native PostScript commands
def compile_eps(svg_path, eps_path, width, height, bg_hex=None):
    eps_content = f"""%!PS-Adobe-3.0 EPSF-3.0
%%BoundingBox: 0 0 {width} {height}
%%Title: Rebuilt Vector Logo
%%Creator: VectorForge Desktop
%%Pages: 1
%%EndComments
%%BeginProlog
%%EndProlog
%%Page: 1 1
"""

    if bg_hex and bg_hex != "transparent":
        # Convert hex background to PS RGB
        r = int(bg_hex[1:3], 16) / 255.0
        g = int(bg_hex[3:5], 16) / 255.0
        b = int(bg_hex[5:7], 16) / 255.0
        eps_content += f"newpath\n0 0 moveto\n{width} 0 lineto\n{width} {height} lineto\n0 {height} lineto\nclosepath\n{r:.3f} {g:.3f} {b:.3f} setrgbcolor\nfill\n\n"

    tree = ET.parse(svg_path)
    root = tree.getroot()
    
    paths = root.findall('.//{http://www.w3.org/2000/svg}path')
    if not paths:
        paths = root.findall('.//path')
        
    for p in paths:
        d = p.get('d', '')
        fill = p.get('fill', '#000000')
        if fill == 'none':
            continue
            
        r = int(fill[1:3], 16) / 255.0
        g = int(fill[3:5], 16) / 255.0
        b = int(fill[5:7], 16) / 255.0
        
        eps_content += f"% Color: {fill}\ngsave\nnewpath\n"
        path_cmds = parse_svg_path(d)
        
        cur_x, cur_y = 0, 0
        start_x, start_y = 0, 0
        
        for c in path_cmds:
            cmd = c['cmd']
            args = c['args']
            
            idx = 0
            while idx < len(args) or cmd.lower() == 'z':
                if cmd == 'M':
                    x, y = args[idx], height - args[idx+1]
                    eps_content += f"{x:.2f} {y:.2f} moveto\n"
                    cur_x, cur_y = args[idx], args[idx+1]
                    start_x, start_y = cur_x, cur_y
                    idx += 2
                elif cmd == 'm':
                    x, y = cur_x + args[idx], height - (cur_y + args[idx+1])
                    eps_content += f"{x:.2f} {y:.2f} moveto\n"
                    cur_x += args[idx]
                    cur_y += args[idx+1]
                    idx += 2
                elif cmd == 'L':
                    x, y = args[idx], height - args[idx+1]
                    eps_content += f"{x:.2f} {y:.2f} lineto\n"
                    cur_x, cur_y = args[idx], args[idx+1]
                    idx += 2
                elif cmd == 'l':
                    x, y = cur_x + args[idx], height - (cur_y + args[idx+1])
                    eps_content += f"{x:.2f} {y:.2f} lineto\n"
                    cur_x += args[idx]
                    cur_y += args[idx+1]
                    idx += 2
                elif cmd == 'C':
                    x1, y1 = args[idx], height - args[idx+1]
                    x2, y2 = args[idx+2], height - args[idx+3]
                    x, y = args[idx+4], height - args[idx+5]
                    eps_content += f"{x1:.2f} {y1:.2f} {x2:.2f} {y2:.2f} {x:.2f} {y:.2f} curveto\n"
                    cur_x, cur_y = args[idx+4], args[idx+5]
                    idx += 6
                elif cmd == 'c':
                    x1, y1 = cur_x + args[idx], height - (cur_y + args[idx+1])
                    x2, y2 = cur_x + args[idx+2], height - (cur_y + args[idx+3])
                    x, y = cur_x + args[idx+4], height - (cur_y + args[idx+5])
                    eps_content += f"{x1:.2f} {y1:.2f} {x2:.2f} {y2:.2f} {x:.2f} {y:.2f} curveto\n"
                    cur_x += args[idx+4]
                    cur_y += args[idx+5]
                    idx += 6
                elif cmd.lower() == 'z':
                    eps_content += "closepath\n"
                    cur_x, cur_y = start_x, start_y
                    break
                else:
                    idx += len(args) or 1
                    
        eps_content += f"{r:.3f} {g:.3f} {b:.3f} setrgbcolor\neofill\ngrestore\n\n"
        
    eps_content += "showpage\n"
    with open(eps_path, "w") as f:
        f.write(eps_content)

# Main Vectorization Orchestrator
def vectorize_logo(
    input_image_path,
    output_dir,
    target_width=2000,
    transparent=True,
    custom_bg=None,
    turd_size=5,
    alpha_max=1.0,
    color_precision=6,
    corner_threshold=60
):
    os.makedirs(output_dir, exist_ok=True)
    base_name = os.path.splitext(os.path.basename(input_image_path))[0]
    
    # 1. Image loading and sizing
    img = Image.open(input_image_path)
    orig_w, orig_h = img.size
    target_height = int(round((orig_h / orig_w) * target_width))
    
    # Temp files path
    temp_input_png = os.path.join(output_dir, f"temp_{base_name}.png")
    temp_svg = os.path.join(output_dir, f"temp_{base_name}.svg")
    
    # Determine background / transparency pre-processing
    bg_color = None
    if transparent:
        bg_color = preprocess_transparency(input_image_path, temp_input_png)
    else:
        img.save(temp_input_png)
        
    # Resize temp image using Lanczos
    resized_img = Image.open(temp_input_png).resize((target_width, target_height), Image.Resampling.LANCZOS)
    resized_img.save(temp_input_png)
    
    # 2. Run VTracer (creates the clean SVG)
    vtracer.convert_image_to_svg_py(
        temp_input_png,
        temp_svg,
        "color",            # colormode
        "stacked",          # hierarchical
        "spline",           # mode
        turd_size,          # filter_speckle
        color_precision,    # color_precision
        16,                 # layer_difference
        corner_threshold,   # corner_threshold
        4,                  # length_threshold
        10,                 # max_iterations
        45,                 # splice_threshold
        8                   # path_precision
    )
    
    # Define final output paths
    svg_out = os.path.join(output_dir, f"{base_name}-rebuilt.svg")
    pdf_out = os.path.join(output_dir, f"{base_name}-print.pdf")
    eps_out = os.path.join(output_dir, f"{base_name}-vector.eps")
    png_2k_out = os.path.join(output_dir, f"{base_name}-2k.png")
    png_4k_out = os.path.join(output_dir, f"{base_name}-4k.png")
    jpg_2k_out = os.path.join(output_dir, f"{base_name}-2k.jpg")
    
    # Copy temporary SVG to final SVG
    if os.path.exists(temp_svg):
        os.replace(temp_svg, svg_out)
    else:
        raise FileNotFoundError("vtracer failed to generate SVG file.")
        
    # Remove temporary PNG
    if os.path.exists(temp_input_png):
        os.remove(temp_input_png)
        
    # 3. Generate PDF and EPS from the SVG vector paths
    bg_hex = "transparent" if transparent else (custom_bg or "#FFFFFF")
    compile_pdf(svg_out, pdf_out, target_width, target_height, bg_hex)
    compile_eps(svg_out, eps_out, target_width, target_height, bg_hex)
    
    # 4. Generate high-res raster copies from SVG
    # In python, we can open SVG using Pillow + svglib or directly render it to PNG/JPG.
    # To avoid complex native binary rendering libraries, we can scale the original pre-processed image or use ReportLab PDF to export images.
    # But wait, Pillow can load and save PNG and JPG at high-res easily from the resized image!
    # Let's save high-res raster PNG and JPG directly from the upscaled Pillow image
    high_res_pil = Image.open(input_image_path)
    
    # PNG 2K
    png_2k = high_res_pil.resize((2000, int(round((orig_h / orig_w) * 2000))), Image.Resampling.LANCZOS)
    png_2k.save(png_2k_out, "PNG")
    
    # PNG 4K
    png_4k = high_res_pil.resize((4000, int(round((orig_h / orig_w) * 4000))), Image.Resampling.LANCZOS)
    png_4k.save(png_4k_out, "PNG")
    
    # JPG 2K
    jpg_bg = HexColor(custom_bg or "#FFFFFF") if not transparent else HexColor("#FFFFFF")
    jpg_2k = Image.new("RGB", (2000, int(round((orig_h / orig_w) * 2000))), (255, 255, 255))
    # Paste resizing onto white background if transparent
    r_png_2k = png_2k.convert("RGBA")
    jpg_2k.paste(r_png_2k, (0, 0), r_png_2k)
    jpg_2k.save(jpg_2k_out, "JPEG", quality=95)
    
    # Get dominant color list for display swatches
    dominant_colors = get_dominant_colors(input_image_path)
    
    return {
        "svg": svg_out,
        "pdf": pdf_out,
        "eps": eps_out,
        "png2k": png_2k_out,
        "png4k": png_4k_out,
        "jpg2k": jpg_2k_out,
        "colors": dominant_colors
    }
