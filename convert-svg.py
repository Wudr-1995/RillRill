#!/usr/bin/env python3

from PIL import Image, ImageDraw
import os
import subprocess

# Icon sizes needed for macOS
sizes = [16, 32, 64, 128, 256, 512, 1024]

def create_clock_icon(size):
    """Create a countdown clock icon with transparent background"""
    # Create image with RGBA (includes alpha channel for transparency)
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    
    # Calculate proportions based on size
    center = size // 2
    radius = int(size * 0.41)  # Main circle radius
    
    # Colors
    blue_main = (59, 130, 246, 255)  # #3b82f6
    blue_dark = (29, 78, 216, 255)   # #1d4ed8
    orange_main = (249, 115, 22, 255)  # #f97316
    white_marks = (226, 232, 240, 200)  # #e2e8f0 with transparency
    
    # Draw main clock face circle with gradient effect
    # Create a subtle gradient by drawing multiple circles
    for i in range(radius, 0, -2):
        alpha = int(255 * (i / radius))
        # Blend blue colors for gradient effect
        r = int(blue_main[0] + (blue_dark[0] - blue_main[0]) * (1 - i / radius))
        g = int(blue_main[1] + (blue_dark[1] - blue_main[1]) * (1 - i / radius))
        b = int(blue_main[2] + (blue_dark[2] - blue_main[2]) * (1 - i / radius))
        
        draw.ellipse([center - i, center - i, center + i, center + i], 
                    fill=(r, g, b, alpha))
    
    # Draw clock border
    border_width = max(1, size // 128)
    draw.ellipse([center - radius, center - radius, center + radius, center + radius], 
                outline=blue_dark, width=border_width)
    
    # Draw clock markers
    mark_length = size // 25
    mark_width = max(1, size // 170)
    
    # Major markers at 12, 3, 6, 9
    # 12 o'clock
    draw.line([center, center - radius + mark_length//2, center, center - radius + mark_length*2], 
              fill=white_marks, width=mark_width*2)
    # 3 o'clock  
    draw.line([center + radius - mark_length*2, center, center + radius - mark_length//2, center], 
              fill=white_marks, width=mark_width*2)
    # 6 o'clock
    draw.line([center, center + radius - mark_length*2, center, center + radius - mark_length//2], 
              fill=white_marks, width=mark_width*2)
    # 9 o'clock
    draw.line([center - radius + mark_length//2, center, center - radius + mark_length*2, center], 
              fill=white_marks, width=mark_width*2)
    
    # Draw countdown pointer pointing to 10 o'clock position
    import math
    angle = math.radians(300)  # 10 o'clock position (300 degrees)
    pointer_length = radius * 0.7
    end_x = center + pointer_length * math.cos(angle)
    end_y = center + pointer_length * math.sin(angle)
    
    pointer_width = max(2, size // 64)
    draw.line([center, center, end_x, end_y], fill=orange_main, width=pointer_width)
    
    # Draw arrowhead at pointer tip
    arrow_size = size // 40
    if arrow_size > 0:
        # Calculate arrowhead points
        arrow_angle1 = angle + math.radians(150)
        arrow_angle2 = angle - math.radians(150)
        
        arrow_x1 = end_x + arrow_size * math.cos(arrow_angle1)
        arrow_y1 = end_y + arrow_size * math.sin(arrow_angle1)
        arrow_x2 = end_x + arrow_size * math.cos(arrow_angle2)
        arrow_y2 = end_y + arrow_size * math.sin(arrow_angle2)
        
        draw.polygon([end_x, end_y, arrow_x1, arrow_y1, arrow_x2, arrow_y2], fill=orange_main)
    
    # Draw center point
    center_radius = max(1, size // 64)
    draw.ellipse([center - center_radius, center - center_radius, 
                 center + center_radius, center + center_radius], 
                fill=orange_main)
    
    return img

def main():
    # Create assets directory if it doesn't exist
    assets_dir = "src/assets"
    os.makedirs(assets_dir, exist_ok=True)
    
    print("Generating countdown clock icons...")
    
    # Generate PNG files for each size
    for size in sizes:
        print(f"Creating {size}x{size} icon...")
        icon = create_clock_icon(size)
        
        # Save PNG with transparency
        icon_path = f"{assets_dir}/icon-{size}.png"
        icon.save(icon_path, "PNG")
        print(f"Saved: {icon_path}")
    
    # Create .icns file for macOS
    print("\nCreating .icns file...")
    iconset_dir = f"{assets_dir}/icon.iconset"
    
    # Remove existing iconset if it exists
    if os.path.exists(iconset_dir):
        subprocess.run(["rm", "-rf", iconset_dir])
    
    os.makedirs(iconset_dir)
    
    # Copy files to iconset with proper naming
    size_mapping = {
        16: ["icon_16x16.png"],
        32: ["icon_16x16@2x.png", "icon_32x32.png"],
        64: ["icon_32x32@2x.png"],
        128: ["icon_128x128.png"],
        256: ["icon_128x128@2x.png", "icon_256x256.png"],
        512: ["icon_256x256@2x.png", "icon_512x512.png"],
        1024: ["icon_512x512@2x.png"]
    }
    
    for size, filenames in size_mapping.items():
        source_file = f"{assets_dir}/icon-{size}.png"
        for filename in filenames:
            dest_file = f"{iconset_dir}/{filename}"
            subprocess.run(["cp", source_file, dest_file])
    
    # Generate .icns file
    icns_path = f"{assets_dir}/icon.icns"
    result = subprocess.run(["iconutil", "-c", "icns", iconset_dir, "-o", icns_path], 
                          capture_output=True, text=True)
    
    if result.returncode == 0:
        print(f"Successfully created: {icns_path}")
    else:
        print(f"Error creating .icns: {result.stderr}")
    
    # Create .ico file for Windows
    print("Creating .ico file...")
    try:
        # Use the largest icon as base for .ico
        large_icon = Image.open(f"{assets_dir}/icon-256.png")
        ico_path = f"{assets_dir}/icon.ico"
        large_icon.save(ico_path, format='ICO')
        print(f"Successfully created: {ico_path}")
    except Exception as e:
        print(f"Error creating .ico: {e}")
    
    # Clean up iconset directory
    subprocess.run(["rm", "-rf", iconset_dir])
    
    print("\nIcon generation complete!")
    print("Generated files:")
    for size in sizes:
        print(f"  - icon-{size}.png")
    print("  - icon.icns (macOS)")
    print("  - icon.ico (Windows)")

if __name__ == "__main__":
    main()