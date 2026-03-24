# Volume Batch Renderer

This project has been refactored around a single offline batch-rendering pipeline.

The user-facing entry point is now [`render_task.py`](/d:/Research/Project/Scientific%20Compression/INR/Vis/volume-visual/render_task.py). The old browser UI and manual `http.server + file upload + button click` workflow are no longer the primary path.

## What The Pipeline Does

Given:

- a `.npy` volume file
- a transfer function JSON file
- a viewport JSON file

the pipeline will:

1. convert the `.npy` file into the renderer's `.dat` volume format
2. prepare a self-contained task directory
3. start a local static file server
4. launch the browser renderer in headless mode
5. load the volume, transfer function, and viewport automatically
6. wait for the render to settle
7. export the final PNG
8. clean temporary resources

## Usage

```powershell
python render_task.py `
  --volume path\to\volume.npy `
  --transfer-function path\to\transferfunction.json `
  --viewport path\to\viewport.json `
  --output path\to\render.png
```

Optional flags:

- `--dims X Y Z`
- `--width 2048`
- `--height 2048`
- `--settle-frames 4`
- `--gpu-mode auto`
- `--browser "C:\Program Files\Google\Chrome\Application\chrome.exe"`
- `--timeout 180`
- `--keep-task-dir`

## Inputs

Transfer function JSON keeps the current front-end semantics. The Python pipeline does not reinterpret TF nodes; the browser renderer still parses and applies them.

Viewport JSON also keeps the front-end semantics. The browser renderer remains responsible for applying projection mode, translation, scale, and quaternion rotation.

Flattened `.npy` files are supported. If the input is already a 1D voxel array, the pipeline will first try to recover the volume dimensions from legacy metadata in `transfunc/<dataset>.txt`. If that metadata is unavailable, pass `--dims X Y Z`.

The offline pipeline now uses the original lighting defaults together with a denser ray-marching profile:
- `sampleRate = 5.0`
- `ambient = 0.2`
- `diffuse = 1.0`
- `specular = 1.0`
- `shininess = 128.0`
- `contrast = 0.2`
- `settleFrames = 4`

You can override these from the CLI with `--sample-rate`, `--ambient`, `--diffuse`, `--specular`, `--shininess`, `--contrast`, and `--settle-frames`.

GPU backend selection is controlled by `--gpu-mode`:
- `auto`: try hardware GPU first, then fall back to SwiftShader
- `hardware`: only try hardware GPU
- `swiftshader`: force software rendering

## Renderer Layout

- [`batch/index.html`](/d:/Research/Project/Scientific%20Compression/INR/Vis/volume-visual/batch/index.html): minimal browser-side render page
- [`batch/batch-renderer.js`](/d:/Research/Project/Scientific%20Compression/INR/Vis/volume-visual/batch/batch-renderer.js): programmatic render pipeline, TF loading, viewport loading, and PNG export
- [`render_task.py`](/d:/Research/Project/Scientific%20Compression/INR/Vis/volume-visual/render_task.py): task preparation, local serving, headless browser orchestration, and final PNG write

## Notes

- The browser renderer still uses the existing WebGL volume-rendering path. This refactor does not replace the renderer with a Python-native offscreen renderer.
- Chrome or Edge is required.
- Python packages required at runtime: `numpy`, `websocket-client`.
