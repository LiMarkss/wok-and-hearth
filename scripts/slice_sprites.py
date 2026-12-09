import os
import sys
import json
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

def remove_white_bg_floodfill(img_rgba: Image.Image, white_thresh: int = 232, sat_thresh: int = 30) -> Image.Image:
    """
    Flood-fill background removal from all 4 cell borders only.
    Preserves internal white pixels (porcelain plates, silken tofu, mozzarella, garlic, eggs)!
    Also de-fringes semi-white edge pixels for silky anti-aliased edges on dark kitchen backgrounds.
    """
    arr = np.array(img_rgba, dtype=np.uint8)
    h, w, _ = arr.shape
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)

    min_c = np.minimum(np.minimum(r, g), b)
    max_c = np.maximum(np.maximum(r, g), b)
    sat = max_c - min_c
    # Candidate background pixels: bright and low saturation (white/near-white studio backdrop)
    is_bg_cand = (min_c >= white_thresh) & (sat <= sat_thresh)
    # Also allow slightly shadowed light-gray studio floor directly bordering white
    is_soft_shadow = (min_c >= 205) & (sat <= 22)

    visited = np.zeros((h, w), dtype=bool)
    bg_mask = np.zeros((h, w), dtype=bool)
    q = deque()

    # Seed from entire outer 2px border
    for x in range(w):
        for y in (0, 1, h - 2, h - 1):
            if 0 <= y < h and (is_bg_cand[y, x] or is_soft_shadow[y, x]) and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, 1, w - 2, w - 1):
            if 0 <= x < w and (is_bg_cand[y, x] or is_soft_shadow[y, x]) and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        bg_mask[cy, cx] = True
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx]:
                if is_bg_cand[ny, nx]:
                    visited[ny, nx] = True
                    q.append((ny, nx))
                elif is_soft_shadow[ny, nx] and min_c[cy, cx] >= 225:
                    # Step gently into very faint drop shadow directly adjacent to pure white
                    visited[ny, nx] = True
                    q.append((ny, nx))

    alpha = np.where(bg_mask, 0, 255).astype(np.uint8)

    # Soften 1-pixel fringe directly adjacent to bg_mask where pixel is pale
    # Dilate bg_mask by 1 pixel
    padded = np.pad(bg_mask, 1, mode='constant', constant_values=True)
    near_bg = (
        padded[:-2, 1:-1] | padded[2:, 1:-1] | padded[1:-1, :-2] | padded[1:-1, 2:]
        | padded[:-2, :-2] | padded[:-2, 2:] | padded[2:, :-2] | padded[2:, 2:]
    )
    fringe = (~bg_mask) & near_bg & (min_c >= 185) & (sat <= 40)
    # Feather fringe alpha smoothly
    alpha = np.where(fringe, np.clip((245 - min_c) * 4, 0, 220).astype(np.uint8), alpha)

    # Second soft fringe ring to eliminate any white halo on dark oak/cast iron
    padded2 = np.pad(bg_mask | fringe, 1, mode='constant', constant_values=True)
    near_bg2 = padded2[:-2, 1:-1] | padded2[2:, 1:-1] | padded2[1:-1, :-2] | padded2[1:-1, 2:]
    fringe2 = (~bg_mask) & (~fringe) & near_bg2 & (min_c >= 210) & (sat <= 32)
    alpha = np.where(fringe2, np.clip((250 - min_c) * 5, 40, 235).astype(np.uint8), alpha)

    out = arr.copy()
    out[:, :, 3] = alpha
    res = Image.fromarray(out, mode='RGBA')
    return res

def crop_and_center(img: Image.Image, target_w: int, target_h: int, pad_frac: float = 0.05) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return img.resize((target_w, target_h), Image.Resampling.LANCZOS)
    cropped = img.crop(bbox)
    cw, ch = cropped.size
    max_w = int(target_w * (1 - pad_frac * 2))
    max_h = int(target_h * (1 - pad_frac * 2))
    scale = min(max_w / max(1, cw), max_h / max(1, ch))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
    ox = (target_w - nw) // 2
    oy = (target_h - nh) // 2
    canvas.paste(resized, (ox, oy), resized)
    return canvas

def slice_sheet(
    sheet_path: str,
    cols: int,
    rows: int,
    names: list[str],
    out_dir: str,
    target_w: int = 256,
    target_h: int = 256,
    inset: float = 0.025,
    white_thresh: int = 228,
):
    os.makedirs(out_dir, exist_ok=True)
    img = Image.open(sheet_path).convert('RGBA')
    W, H = img.size
    cw = W / cols
    ch = H / rows

    idx = 0
    for r in range(rows):
        for c in range(cols):
            if idx >= len(names):
                break
            name = names[idx]
            idx += 1
            if not name:
                continue
            x0 = int(round(c * cw + cw * inset))
            y0 = int(round(r * ch + ch * inset))
            x1 = int(round((c + 1) * cw - cw * inset))
            y1 = int(round((r + 1) * ch - ch * inset))
            cell = img.crop((x0, y0, x1, y1))
            matted = remove_white_bg_floodfill(cell, white_thresh=white_thresh)
            final = crop_and_center(matted, target_w, target_h)
            out_path = os.path.join(out_dir, f"{name}.png")
            final.save(out_path, optimize=True)
            print(f"[sliced] {out_path} ({final.size[0]}x{final.size[1]})")

if __name__ == '__main__':
    cfg_path = sys.argv[1]
    with open(cfg_path, 'r', encoding='utf-8') as f:
        jobs = json.load(f)
    for job in jobs:
        slice_sheet(**job)
