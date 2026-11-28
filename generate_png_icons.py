import zlib
import struct
import math
import os

def create_png(width, height, rgba_data):
    """
    rgba_data: list or bytearray of len width * height * 4
    """
    raw_bytes = bytearray()
    for y in range(height):
        raw_bytes.append(0)  # filter type 0 (None)
        start = y * width * 4
        end = start + width * 4
        raw_bytes.extend(rgba_data[start:end])
    
    def chunk(tag, data):
        c = tag + data
        crc = struct.pack(">I", zlib.crc32(c) & 0xffffffff)
        return struct.pack(">I", len(data)) + c + crc

    header = b'\x89PNG\r\n\x1a\n'
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw_bytes), level=9)
    
    return header + chunk(b'IHDR', ihdr) + chunk(b'IDAT', idat) + chunk(b'IEND', b'')

def render_icon(size, is_maskable=False):
    # Create empty RGBA buffer
    pixels = bytearray(size * size * 4)
    
    def set_pixel(x, y, r, g, b, a):
        if 0 <= x < size and 0 <= y < size:
            idx = (y * size + x) * 4
            src_a = a / 255.0
            dst_a = pixels[idx+3] / 255.0
            out_a = src_a + dst_a * (1.0 - src_a)
            if out_a > 0:
                out_r = int((r * src_a + pixels[idx] * dst_a * (1.0 - src_a)) / out_a)
                out_g = int((g * src_a + pixels[idx+1] * dst_a * (1.0 - src_a)) / out_a)
                out_b = int((b * src_a + pixels[idx+2] * dst_a * (1.0 - src_a)) / out_a)
                pixels[idx] = max(0, min(255, out_r))
                pixels[idx+1] = max(0, min(255, out_g))
                pixels[idx+2] = max(0, min(255, out_b))
                pixels[idx+3] = max(0, min(255, int(out_a * 255)))

    # Colors from Stormy Morning & Logo
    STORM_BG = (56, 73, 89)      # #384959
    PUMP_DARK = (26, 37, 48)     # #1a2530
    RED_ACCENT = (230, 57, 70)   # #e63946
    DROP_TOP = (217, 4, 41)      # #d90429
    DROP_BOTTOM = (255, 117, 143) # #ff758f
    WHITE = (255, 255, 255)

    # Base background
    if is_maskable:
        # Full solid storm bg
        for y in range(size):
            for x in range(size):
                set_pixel(x, y, STORM_BG[0], STORM_BG[1], STORM_BG[2], 255)
    else:
        # Rounded squircle container with subtle gradient
        corner_r = size * 0.22
        for y in range(size):
            for x in range(size):
                dx = max(0, abs(x - size/2) - (size/2 - corner_r))
                dy = max(0, abs(y - size/2) - (size/2 - corner_r))
                dist = math.sqrt(dx*dx + dy*dy)
                if dist <= corner_r:
                    alpha = 255 if dist <= corner_r - 1.0 else int((corner_r - dist) * 255)
                    # subtle vertical gradient in background
                    factor = y / size
                    r = int(STORM_BG[0] * (1.1 - 0.2 * factor))
                    g = int(STORM_BG[1] * (1.1 - 0.2 * factor))
                    b = int(STORM_BG[2] * (1.1 - 0.2 * factor))
                    set_pixel(x, y, r, g, b, alpha)

    # Scale factor for drawing elements
    scale = (size * 0.7) / 160.0 if is_maskable else (size * 0.82) / 160.0
    cx = size / 2.0
    cy = size / 2.0 + (size * 0.02) # slightly lower

    def tx(x):
        return cx + (x - 80) * scale
    def ty(y):
        return cy + (y - 75) * scale

    # 1. Left & Right Nozzle hoses & handles (Red outline)
    # Draw thicker lines using anti-aliased circles along path
    def draw_thick_segment(x0, y0, x1, y1, width, color):
        dx = x1 - x0
        dy = y1 - y0
        dist = math.hypot(dx, dy)
        steps = max(1, int(dist * 2))
        for s in range(steps + 1):
            px = x0 + dx * (s / steps)
            py = y0 + dy * (s / steps)
            # draw disc
            r_rad = width / 2.0
            min_x = max(0, int(px - r_rad - 1))
            max_x = min(size - 1, int(px + r_rad + 1))
            min_y = max(0, int(py - r_rad - 1))
            max_y = min(size - 1, int(py + r_rad + 1))
            for iy in range(min_y, max_y + 1):
                for ix in range(min_x, max_x + 1):
                    d = math.hypot(ix - px, iy - py)
                    if d <= r_rad:
                        a = 255 if d <= r_rad - 0.8 else int((r_rad - d + 0.8) * 255)
                        set_pixel(ix, iy, color[0], color[1], color[2], a)

    line_w = max(1.5, 6.0 * scale)

    # Left nozzle lines
    left_points = [
        (48, 24), (32, 42), (36, 47), (50, 33),
        (32, 42), (39, 52), (34, 57),
        (30, 48), (24, 62), (24, 85), (28, 102), (36, 110), (46, 105), (48, 95), (48, 70)
    ]
    for i in range(len(left_points) - 1):
        p1 = left_points[i]
        p2 = left_points[i+1]
        draw_thick_segment(tx(p1[0]), ty(p1[1]), tx(p2[0]), ty(p2[1]), line_w, RED_ACCENT)

    # Right nozzle lines (Mirrored)
    right_points = [
        (112, 24), (128, 42), (124, 47), (110, 33),
        (128, 42), (121, 52), (126, 57),
        (130, 48), (136, 62), (136, 85), (132, 102), (124, 110), (114, 105), (112, 95), (112, 70)
    ]
    for i in range(len(right_points) - 1):
        p1 = right_points[i]
        p2 = right_points[i+1]
        draw_thick_segment(tx(p1[0]), ty(p1[1]), tx(p2[0]), ty(p2[1]), line_w, RED_ACCENT)

    # 2. Main Pump Body (Dark navy body)
    # Pump coordinates:
    # Top arch: from (54, 14) to (106, 14), down to (108, 115), base from 36 to 124, y=115..134
    for iy in range(size):
        for ix in range(size):
            # reverse map to 0..160 coord
            vx = 80 + (ix - cx) / scale
            vy = 75 + (iy - cy) / scale
            
            # Base of pump: y in 115..134, x in 36..124
            in_base = (115 <= vy <= 134) and (36 <= vx <= 124)
            # Body of pump: y in 14..115, x in 52..108
            in_body = (14 <= vy <= 115) and (52 <= vx <= 108)
            # Top rounded corners
            if in_body and vy < 24:
                if vx < 62:
                    in_body = math.hypot(vx - 62, vy - 24) <= 10
                elif vx > 98:
                    in_body = math.hypot(vx - 98, vy - 24) <= 10
                    
            if in_base or in_body:
                set_pixel(ix, iy, PUMP_DARK[0], PUMP_DARK[1], PUMP_DARK[2], 255)

    # 3. Inner White Teardrop Cutout
    # Teardrop center around (80, 72), width ~52, height ~64, pointing up to (80, 20)
    for iy in range(size):
        for ix in range(size):
            vx = 80 + (ix - cx) / scale
            vy = 75 + (iy - cy) / scale
            
            # Lower circle of teardrop
            in_white_drop = False
            d_circle = math.hypot(vx - 80, vy - 72)
            if d_circle <= 26:
                in_white_drop = True
            elif 20 <= vy < 72:
                # Triangular taper to tip at (80, 20)
                t = (vy - 20) / (72 - 20) # 0 at tip, 1 at circle center
                max_dx = t * 26
                if abs(vx - 80) <= max_dx:
                    in_white_drop = True

            if in_white_drop:
                set_pixel(ix, iy, WHITE[0], WHITE[1], WHITE[2], 255)

    # 4. Red/Coral Gradient Fuel Drop inside
    # Scaled down teardrop
    for iy in range(size):
        for ix in range(size):
            vx = 80 + (ix - cx) / scale
            vy = 75 + (iy - cy) / scale
            
            in_red_drop = False
            d_red = math.hypot(vx - 80, vy - 74)
            if d_red <= 20:
                in_red_drop = True
            elif 32 <= vy < 74:
                t = (vy - 32) / (74 - 32)
                max_dx = t * 20
                if abs(vx - 80) <= max_dx:
                    in_red_drop = True

            if in_red_drop:
                # Vertical gradient from crimson to warm coral
                grad_t = max(0.0, min(1.0, (vy - 32) / (94 - 32)))
                r = int(DROP_TOP[0] + (DROP_BOTTOM[0] - DROP_TOP[0]) * grad_t)
                g = int(DROP_TOP[1] + (DROP_BOTTOM[1] - DROP_TOP[1]) * grad_t)
                b = int(DROP_TOP[2] + (DROP_BOTTOM[2] - DROP_TOP[2]) * grad_t)
                
                # Soft inner highlight curve
                d_glow = math.hypot(vx - 76, vy - 68)
                if d_glow <= 9:
                    r = min(255, int(r * 1.25))
                    g = min(255, int(g * 1.35))
                    b = min(255, int(b * 1.35))
                    
                set_pixel(ix, iy, r, g, b, 255)

    return create_png(size, size, pixels)

def main():
    icons_dir = os.path.join(r"C:\Users\ASUS\.gemini\antigravity\scratch\fuelpulse\public\icons")
    sizes = [72, 96, 128, 144, 152, 192, 384, 512]
    
    print("Generating standard icons...")
    for s in sizes:
        png_data = render_icon(s, is_maskable=False)
        out_file = os.path.join(icons_dir, f"icon-{s}x${s}.png".replace('$', ''))
        with open(out_file, "wb") as f:
            f.write(png_data)
        print(f"Generated {out_file}")

    print("Generating maskable icon...")
    maskable_data = render_icon(512, is_maskable=True)
    maskable_file = os.path.join(icons_dir, "icon-maskable-512x512.png")
    with open(maskable_file, "wb") as f:
        f.write(maskable_data)
    print(f"Generated {maskable_file}")

    # Favicon png
    fav_png = os.path.join(r"C:\Users\ASUS\.gemini\antigravity\scratch\fuelpulse\public", "favicon.png")
    with open(fav_png, "wb") as f:
        f.write(render_icon(96, is_maskable=False))

    print("Icon generation completed successfully!")

if __name__ == "__main__":
    main()
