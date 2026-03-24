"""Image-level validation on He over multiple timesteps.

Compares GT with two methods (BasisExpert and MoE-INR) on 10 timesteps and
reports SSIM/LPIPS both per-timestep and per-method.
"""

import os
from collections import defaultdict

os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")

import numpy as np
import torch
from PIL import Image
from skimage.metrics import structural_similarity as ssim

try:
    import cv2
except ImportError:  # pragma: no cover - optional dependency
    cv2 = None

try:
    import lpips
except ImportError:  # pragma: no cover - optional dependency
    lpips = None

# ==================== Configuration ====================
CASE_NAME = "PD"
RESULT_ROOT = f"volume-visual/result/{CASE_NAME}"

# Ten timesteps in the current dataset.
TIMESTEPS = list(range(0, 100, 10))

PRED_METHODS = {
    "MoE-INR": {
        "folder": f"{RESULT_ROOT}/MoE-INR_Ionization_{CASE_NAME}",
        "pattern": "pred_t{t:04d}.png",
    },
    "BasisExpert": {
        "folder": f"{RESULT_ROOT}/BasisExpert_Ionization_{CASE_NAME}",
        "pattern": f"pred_{CASE_NAME}_t{{t:04d}}.png",
    },
}

USE_LPIPS = True

# ==================== Helper Functions ====================

def load_image(path):
    """
    Load image from file path.
    Supports: jpg, png, tiff, etc.
    
    Args:
        path: Path to image file
        
    Returns:
        numpy array with shape (H, W, 3) in RGB format, values in [0, 1]
    """
    img = Image.open(path).convert('RGB')
    return np.array(img) / 255.0


def resize_image(img, size):
    """
    Resize image to target (width, height) with an OpenCV fallback.

    Args:
        img: numpy array with values in [0, 1], shape (H, W, 3)
        size: Tuple (width, height)

    Returns:
        Resized numpy array with values in [0, 1]
    """
    if cv2 is not None:
        return cv2.resize(img, size)

    pil_img = Image.fromarray(np.clip(img * 255.0, 0, 255).astype(np.uint8))
    resampling = getattr(Image, "Resampling", Image)
    resized = pil_img.resize(size, resampling.BILINEAR)
    return np.array(resized, dtype=np.float32) / 255.0


def calculate_ssim(img1, img2):
    """
    Calculate SSIM (Structural Similarity Index) between two images.
    
    Args:
        img1: numpy array with values in [0, 1], shape (H, W, 3)
        img2: numpy array with values in [0, 1], shape (H, W, 3)
        
    Returns:
        SSIM value in range [-1, 1], typically [0, 1] for identical images
    """
    # Convert to grayscale or calculate per-channel average
    ssim_val = ssim(img1, img2, data_range=1.0, channel_axis=2)
    return ssim_val


def calculate_lpips(img1, img2, net="alex", device="cuda"):
    """
    Calculate LPIPS (Learned Perceptual Image Patch Similarity) between two images.
    
    Args:
        img1: numpy array with values in [0, 1], shape (H, W, 3)
        img2: numpy array with values in [0, 1], shape (H, W, 3)
        net: Network backbone ('alex', 'vgg', 'squeeze')
        device: 'cuda' or 'cpu'
        
    Returns:
        LPIPS value (distance), typically in [0, 1]
    """
    if lpips is None:
        raise ImportError("lpips is not installed. Install it or call validate_image_pair(..., use_lpips=False).")

    # Initialize LPIPS model (only once for efficiency).
    if not hasattr(calculate_lpips, "loss_fn"):
        calculate_lpips.loss_fn = lpips.LPIPS(net=net, verbose=False).to(device)
        calculate_lpips.device = device
    elif calculate_lpips.device != device:
        calculate_lpips.loss_fn = calculate_lpips.loss_fn.to(device)
        calculate_lpips.device = device
    
    # Convert to tensor format: (1, 3, H, W) with values in [-1, 1]
    img1_tensor = torch.from_numpy(img1.transpose(2, 0, 1)).float().unsqueeze(0).to(device) * 2 - 1
    img2_tensor = torch.from_numpy(img2.transpose(2, 0, 1)).float().unsqueeze(0).to(device) * 2 - 1
    
    # Calculate LPIPS
    with torch.no_grad():
        lpips_val = calculate_lpips.loss_fn(img1_tensor, img2_tensor)
    
    return lpips_val.item()


def validate_image_pair(gt_path, pred_path, use_lpips=True, device="cpu"):
    """
    Calculate SSIM and optionally LPIPS for one GT-pred pair.
    
    Args:
        gt_path: Path to ground truth image
        pred_path: Path to predicted image
        use_lpips: Whether to calculate LPIPS (requires GPU, slower)
        device: 'cuda' or 'cpu'
        
    Returns:
        Dictionary with metrics
    """
    if not gt_path or not os.path.exists(gt_path):
        raise ValueError(f"GT image path does not exist: {gt_path}")

    if not pred_path or not os.path.exists(pred_path):
        raise ValueError(f"Pred image path does not exist: {pred_path}")

    gt_img = load_image(gt_path)

    pred_img = load_image(pred_path)
    if gt_img.shape != pred_img.shape:
        pred_img = resize_image(pred_img, (gt_img.shape[1], gt_img.shape[0]))

    ssim_val = calculate_ssim(gt_img, pred_img)
    lpips_val = None
    if use_lpips:
        lpips_val = calculate_lpips(gt_img, pred_img, device=device)

    return {
        "ssim": ssim_val,
        "lpips": lpips_val,
    }


def build_tasks(case_name=CASE_NAME, timesteps=TIMESTEPS, methods=PRED_METHODS):
    """Build validation tasks for all methods and timesteps."""
    tasks = []
    for t in timesteps:
        gt_path = f"volume-visual/result/{case_name}/GT_{case_name}_{t}.png"
        for method_name, method_cfg in methods.items():
            pred_name = method_cfg["pattern"].format(t=t)
            pred_path = f"{method_cfg['folder']}/{pred_name}"
            tasks.append(
                {
                    "method": method_name,
                    "timestep": t,
                    "gt_path": gt_path,
                    "pred_path": pred_path,
                }
            )
    return tasks


def validate_tasks(tasks, use_lpips=True, device="cpu"):
    """Run validation for all tasks; skips missing files with warnings."""
    results = []
    for idx, task in enumerate(tasks, start=1):
        gt_path = task["gt_path"]
        pred_path = task["pred_path"]
        method = task["method"]
        t = task["timestep"]

        if not os.path.exists(gt_path):
            print(f"[Missing GT] t={t}: {gt_path}")
            continue
        if not os.path.exists(pred_path):
            print(f"[Missing Pred] {method} t={t}: {pred_path}")
            continue

        print(f"[{idx}/{len(tasks)}] {method} t={t}")
        try:
            metrics = validate_image_pair(gt_path, pred_path, use_lpips=use_lpips, device=device)
            row = {
                "method": method,
                "timestep": t,
                "gt_path": gt_path,
                "pred_path": pred_path,
                "ssim": metrics["ssim"],
                "lpips": metrics["lpips"],
            }
            results.append(row)
            lpips_text = f", LPIPS={row['lpips']:.6f}" if row["lpips"] is not None else ""
            print(f"  SSIM={row['ssim']:.6f}{lpips_text}")
        except Exception as exc:
            print(f"  [Error] {method} t={t}: {exc}")

    return results


def print_summary(results):
    """
    Print summary statistics of metrics.
    
    Args:
        results: List of dicts from validate_tasks()
    """
    if not results:
        print("No valid results to summarize.")
        return

    by_method = defaultdict(list)
    for row in results:
        by_method[row["method"]].append(row)

    print("\n" + "="*60)
    print("METHOD SUMMARY")
    print("="*60)
    print(f"Number of images processed: {len(results)}")
    for method, rows in by_method.items():
        ssim_values = [r["ssim"] for r in rows]
        lpips_values = [r["lpips"] for r in rows if r["lpips"] is not None]
        print(f"\n{method} ({len(rows)} samples)")
        print(f"  SSIM mean/std/min/max : {np.mean(ssim_values):.6f} / {np.std(ssim_values):.6f} / {np.min(ssim_values):.6f} / {np.max(ssim_values):.6f}")
        if lpips_values:
            print(f"  LPIPS mean/std/min/max: {np.mean(lpips_values):.6f} / {np.std(lpips_values):.6f} / {np.min(lpips_values):.6f} / {np.max(lpips_values):.6f}")

    print("\n" + "="*60)
    print("TIMESTEP DETAILS")
    print("="*60)
    print("method,timestep,ssim,lpips")
    for row in sorted(results, key=lambda x: (x["timestep"], x["method"])):
        lpips_str = "NA" if row["lpips"] is None else f"{row['lpips']:.6f}"
        print(f"{row['method']},{row['timestep']},{row['ssim']:.6f},{lpips_str}")


# ==================== Main Execution ====================

if __name__ == "__main__":
    try:
        device = "cuda" if torch.cuda.is_available() else "cpu"
        print(f"Case: {CASE_NAME}")
        print(f"Timesteps: {TIMESTEPS}")
        print(f"Using device: {device}")
        print(f"LPIPS enabled: {USE_LPIPS}")

        tasks = build_tasks()
        results = validate_tasks(tasks, use_lpips=USE_LPIPS, device=device)
        print_summary(results)
    except Exception as e:
        print(f"Error: {e}")
        import traceback
        traceback.print_exc()
