from __future__ import annotations

import argparse
import base64
import functools
import http.server
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

import numpy as np
from websocket import create_connection


REPO_ROOT = Path(__file__).resolve().parent
TASK_ROOT = REPO_ROOT / ".render_tasks"
DEFAULT_TIMEOUT_SECONDS = 180.0


class QuietStaticFileHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:
        return


class StaticFileServer:
    def __init__(self, root: Path) -> None:
        handler = functools.partial(QuietStaticFileHandler, directory=str(root))
        self._server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self._thread = threading.Thread(target=self._server.serve_forever, daemon=True)

    @property
    def port(self) -> int:
        return int(self._server.server_port)

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self._server.shutdown()
        self._server.server_close()
        self._thread.join(timeout=5)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run the offline batch volume-rendering pipeline."
    )
    parser.add_argument("--volume", required=True, help="Path to the input .npy volume.")
    parser.add_argument("--transfer-function", required=True, help="Path to the transfer function JSON.")
    parser.add_argument("--viewport", required=True, help="Path to the viewport JSON.")
    parser.add_argument("--dims", type=int, nargs=3, metavar=("X", "Y", "Z"), help="Optional volume dimensions. Needed when the .npy file is already flattened.")
    parser.add_argument("--width", type=int, default=2048, help="Output PNG width in pixels.")
    parser.add_argument("--height", type=int, default=2048, help="Output PNG height in pixels.")
    parser.add_argument("--settle-frames", type=int, default=4, help="Render frames to wait before export.")
    parser.add_argument("--sample-rate", type=float, default=5.0, help="Volume ray-marching sample rate.")
    parser.add_argument("--ambient", type=float, default=0.2, help="Ambient lighting factor.")
    parser.add_argument("--diffuse", type=float, default=1.0, help="Diffuse lighting factor.")
    parser.add_argument("--specular", type=float, default=1.0, help="Specular lighting factor.")
    parser.add_argument("--shininess", type=float, default=128.0, help="Specular highlight exponent.")
    parser.add_argument("--contrast", type=float, default=0.2, help="Transfer-function contrast shaping factor.")
    parser.add_argument(
        "--gpu-mode",
        choices=("auto", "hardware", "swiftshader"),
        default="auto",
        help="GPU backend selection. 'auto' tries hardware first and falls back to SwiftShader.",
    )
    parser.add_argument("--browser", help="Optional Chrome/Edge executable path.")
    parser.add_argument("--timeout", type=float, default=DEFAULT_TIMEOUT_SECONDS, help="End-to-end timeout in seconds.")
    parser.add_argument("--keep-task-dir", action="store_true", help="Keep the generated temporary task directory.")
    return parser.parse_args()


def ensure_parent_directory(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)


def infer_dataset_key(volume_path: Path, transfer_function_path: Path) -> str | None:
    transfer_parent = transfer_function_path.parent.name
    if transfer_parent and transfer_parent.lower() not in {"config", "ionization"}:
        return transfer_parent

    stem = volume_path.stem
    if "_" in stem:
        return stem.rsplit("_", 1)[-1]
    return stem


def read_legacy_dims(dataset_key: str | None) -> list[int] | None:
    if not dataset_key:
        return None

    metadata_path = REPO_ROOT / "transfunc" / f"{dataset_key}.txt"
    if not metadata_path.is_file():
        return None

    tokens = metadata_path.read_text(encoding="utf-8", errors="ignore").split()
    if len(tokens) < 3:
        return None
    dims = [int(tokens[0]), int(tokens[1]), int(tokens[2])]
    if any(value <= 0 for value in dims):
        return None
    return dims


def resolve_volume_dims(
    input_path: Path,
    transfer_function_path: Path,
    array: np.ndarray,
    explicit_dims: list[int] | None,
) -> list[int]:
    if explicit_dims is not None:
        dims = [int(value) for value in explicit_dims]
    elif array.ndim == 3:
        dims = [int(dim) for dim in array.shape]
    elif array.ndim == 1:
        dataset_key = infer_dataset_key(input_path, transfer_function_path)
        dims = read_legacy_dims(dataset_key)
        if dims is None:
            raise ValueError(
                "The input .npy is flattened. Provide --dims X Y Z or place matching legacy metadata in transfunc/<dataset>.txt."
            )
    else:
        raise ValueError(f"Expected a 3D or flattened 1D volume, got shape {array.shape!r}")

    expected_size = int(np.prod(dims))
    if expected_size != int(array.size):
        raise ValueError(
            f"Resolved dims {dims} imply {expected_size} voxels, but the input contains {int(array.size)} values."
        )
    return dims


def load_npy_and_convert(
    input_path: Path,
    output_path: Path,
    transfer_function_path: Path,
    explicit_dims: list[int] | None = None,
) -> list[int]:
    array = np.load(input_path)
    dims = resolve_volume_dims(input_path, transfer_function_path, array, explicit_dims)

    volume = np.asarray(array, dtype=np.float32).reshape(-1)
    src_min = float(volume.min())
    src_max = float(volume.max())
    if not np.isfinite(src_min) or not np.isfinite(src_max) or src_max <= src_min:
        raise ValueError("Input volume has an invalid numeric range.")

    normalized = (volume - src_min) / (src_max - src_min)
    normalized = normalized * 255.0
    normalized.astype(np.float32).tofile(output_path)
    return dims


def detect_browser(browser_override: str | None) -> Path:
    candidates = []
    if browser_override:
        candidate = Path(browser_override).expanduser().resolve()
        if candidate.is_file():
            return candidate
        raise FileNotFoundError(f"Browser executable not found: {candidate}")

    env_browser = os.environ.get("VOLUME_RENDER_BROWSER")
    if env_browser:
        candidates.append(Path(env_browser))

    candidates.extend(
        [
            Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
            Path(r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"),
            Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
            Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
        ]
    )

    for candidate in candidates:
        if candidate.is_file():
            return candidate

    raise FileNotFoundError("Could not find Chrome or Edge. Use --browser to specify the executable.")


def create_task_directory(volume_path: Path) -> Path:
    TASK_ROOT.mkdir(parents=True, exist_ok=True)
    return Path(tempfile.mkdtemp(prefix=f"{volume_path.stem}_", dir=TASK_ROOT))


def write_task_files(
    task_dir: Path,
    volume_input: Path,
    transfer_function_input: Path,
    viewport_input: Path,
    explicit_dims: list[int] | None,
    render_width: int,
    render_height: int,
    settle_frames: int,
    sample_rate: float,
    ambient: float,
    diffuse: float,
    specular: float,
    shininess: float,
    contrast: float,
) -> Path:
    dat_path = task_dir / "volume.dat"
    tf_path = task_dir / "transferfunction.json"
    viewport_path = task_dir / "viewport.json"
    task_json_path = task_dir / "task.json"

    dims = load_npy_and_convert(
        volume_input,
        dat_path,
        transfer_function_input,
        explicit_dims=explicit_dims,
    )
    shutil.copy2(transfer_function_input, tf_path)
    shutil.copy2(viewport_input, viewport_path)

    task = {
        "volume": {
            "url": "volume.dat",
            "dims": dims,
        },
        "transferFunction": {
            "url": "transferfunction.json",
        },
        "viewport": {
            "url": "viewport.json",
        },
        "render": {
            "width": render_width,
            "height": render_height,
            "settleFrames": settle_frames,
            "sampleRate": sample_rate,
            "ambient": ambient,
            "diffuse": diffuse,
            "specular": specular,
            "shininess": shininess,
            "contrast": contrast,
        },
    }

    task_json_path.write_text(json.dumps(task, indent=2), encoding="utf-8")
    return task_json_path


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def http_get_json(url: str) -> Any:
    with urllib.request.urlopen(url) as response:
        return json.loads(response.read().decode("utf-8"))


def wait_for(predicate, timeout_seconds: float, error_message: str) -> Any:
    deadline = time.monotonic() + timeout_seconds
    last_error: Exception | None = None
    while time.monotonic() < deadline:
        try:
            value = predicate()
            if value:
                return value
        except Exception as exc:  # noqa: BLE001
            last_error = exc
        time.sleep(0.2)

    if last_error is not None:
        raise RuntimeError(error_message) from last_error
    raise RuntimeError(error_message)


def resolve_gpu_attempt_order(gpu_mode: str) -> list[str]:
    if gpu_mode == "auto":
        return ["hardware", "swiftshader"]
    return [gpu_mode]


def build_gpu_flags(gpu_mode: str) -> list[str]:
    flags = [
        "--enable-webgl",
        "--ignore-gpu-blocklist",
    ]
    if gpu_mode == "hardware":
        flags.append("--enable-gpu")
    elif gpu_mode == "swiftshader":
        flags.append("--use-angle=swiftshader")
    else:
        raise ValueError(f"Unsupported gpu mode: {gpu_mode}")
    return flags


def launch_browser(
    browser_path: Path,
    remote_debugging_port: int,
    user_data_dir: Path,
    target_url: str,
    window_width: int,
    window_height: int,
    gpu_mode: str,
) -> subprocess.Popen[bytes]:
    command = [
        str(browser_path),
        "--headless=new",
        f"--remote-debugging-port={remote_debugging_port}",
        "--remote-allow-origins=*",
        f"--user-data-dir={user_data_dir}",
        "--hide-scrollbars",
        "--no-first-run",
        "--no-default-browser-check",
        f"--window-size={window_width},{window_height}",
    ]
    command.extend(build_gpu_flags(gpu_mode))
    command.append(target_url)
    return subprocess.Popen(
        command,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def wait_for_page_websocket(debug_port: int, target_url: str, timeout_seconds: float) -> str:
    def _lookup() -> str | None:
        targets = http_get_json(f"http://127.0.0.1:{debug_port}/json/list")
        for target in targets:
            if target.get("type") == "page" and target.get("url") == target_url:
                websocket_url = target.get("webSocketDebuggerUrl")
                if websocket_url:
                    return str(websocket_url)
        return None

    return str(
        wait_for(
            _lookup,
            timeout_seconds,
            "Timed out waiting for the browser debugging target.",
        )
    )


class CdpClient:
    def __init__(self, websocket_url: str, timeout_seconds: float) -> None:
        self._timeout_seconds = timeout_seconds
        self._ws = create_connection(websocket_url, timeout=timeout_seconds, suppress_origin=True)
        self._next_id = 0

    def close(self) -> None:
        self._ws.close()

    def _send(self, method: str, params: dict[str, Any] | None = None, timeout_seconds: float | None = None) -> dict[str, Any]:
        self._next_id += 1
        message_id = self._next_id
        payload: dict[str, Any] = {"id": message_id, "method": method}
        if params:
            payload["params"] = params

        self._ws.settimeout(timeout_seconds or self._timeout_seconds)
        self._ws.send(json.dumps(payload))

        while True:
            raw = self._ws.recv()
            response = json.loads(raw)
            if response.get("id") != message_id:
                continue
            if "error" in response:
                raise RuntimeError(f"CDP error for {method}: {response['error']}")
            return response.get("result", {})

    def enable_runtime(self) -> None:
        self._send("Page.enable")
        self._send("Runtime.enable")

    def evaluate(
        self,
        expression: str,
        *,
        await_promise: bool = False,
        timeout_seconds: float | None = None,
    ) -> Any:
        result = self._send(
            "Runtime.evaluate",
            {
                "expression": expression,
                "returnByValue": True,
                "awaitPromise": await_promise,
            },
            timeout_seconds=timeout_seconds,
        )
        if "exceptionDetails" in result:
            description = result["exceptionDetails"].get("text") or "Unknown runtime exception"
            raise RuntimeError(f"Browser evaluation failed: {description}")
        remote = result.get("result", {})
        if "value" in remote:
            return remote["value"]
        raise RuntimeError(f"Browser returned a non-serializable value: {remote}")


def wait_for_renderer_ready(client: CdpClient, timeout_seconds: float) -> None:
    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        ready = client.evaluate(
            "Boolean(document.readyState === 'complete' && window.BatchRenderer && window.BatchRenderer.isReady)"
        )
        if ready:
            return
        time.sleep(0.2)
    raise RuntimeError("Timed out waiting for the batch renderer page to initialize.")


def run_browser_task(
    browser_path: Path,
    page_url: str,
    task_url: str,
    user_data_dir: Path,
    width: int,
    height: int,
    timeout_seconds: float,
    gpu_mode: str,
) -> dict[str, Any]:
    attempt_errors: list[str] = []
    for attempt_gpu_mode in resolve_gpu_attempt_order(gpu_mode):
        attempt_user_data_dir = user_data_dir / attempt_gpu_mode
        debug_port = find_free_port()
        process = launch_browser(
            browser_path=browser_path,
            remote_debugging_port=debug_port,
            user_data_dir=attempt_user_data_dir,
            target_url=page_url,
            window_width=width,
            window_height=height,
            gpu_mode=attempt_gpu_mode,
        )
        client: CdpClient | None = None
        try:
            websocket_url = wait_for_page_websocket(debug_port, page_url, timeout_seconds)
            client = CdpClient(websocket_url, timeout_seconds)
            client.enable_runtime()
            wait_for_renderer_ready(client, timeout_seconds)
            expression = (
                f"(async () => await window.BatchRenderer.runTaskFromUrl({json.dumps(task_url)}))()"
            )
            render_result = client.evaluate(
                expression,
                await_promise=True,
                timeout_seconds=timeout_seconds,
            )
            render_result["gpuModeUsed"] = attempt_gpu_mode
            return render_result
        except Exception as exc:
            attempt_errors.append(f"{attempt_gpu_mode}: {exc}")
        finally:
            if client is not None:
                client.close()
            terminate_process(process)

    joined_errors = "; ".join(attempt_errors) if attempt_errors else "no attempts were made"
    raise RuntimeError(f"Browser render failed for gpu mode {gpu_mode}. Attempts: {joined_errors}")


def terminate_process(process: subprocess.Popen[Any]) -> None:
    if process.poll() is not None:
        return
    process.terminate()
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait(timeout=5)


def write_png(data_url: str, output_path: Path) -> None:
    prefix = "data:image/png;base64,"
    if not data_url.startswith(prefix):
        raise ValueError("Renderer did not return a PNG data URL.")
    raw = base64.b64decode(data_url[len(prefix):])
    ensure_parent_directory(output_path)
    output_path.write_bytes(raw)


def main() -> int:
    args = parse_args()

    volume_path = Path(args.volume).expanduser().resolve()
    transfer_function_path = Path(args.transfer_function).expanduser().resolve()
    viewport_path = Path(args.viewport).expanduser().resolve()
    output_path = volume_path.with_suffix(".png")

    for required_path in (volume_path, transfer_function_path, viewport_path):
        if not required_path.is_file():
            raise FileNotFoundError(f"Required input file does not exist: {required_path}")

    browser_path = detect_browser(args.browser)
    task_dir = create_task_directory(volume_path)
    try:
        task_json_path = write_task_files(
            task_dir=task_dir,
            volume_input=volume_path,
            transfer_function_input=transfer_function_path,
            viewport_input=viewport_path,
            explicit_dims=args.dims,
            render_width=args.width,
            render_height=args.height,
            settle_frames=args.settle_frames,
            sample_rate=args.sample_rate,
            ambient=args.ambient,
            diffuse=args.diffuse,
            specular=args.specular,
            shininess=args.shininess,
            contrast=args.contrast,
        )

        static_server = StaticFileServer(REPO_ROOT)
        static_server.start()
        try:
            page_url = f"http://127.0.0.1:{static_server.port}/batch/index.html"
            task_url = f"http://127.0.0.1:{static_server.port}/{task_json_path.relative_to(REPO_ROOT).as_posix()}"
            user_data_dir = task_dir / "browser-profile"
            render_result = run_browser_task(
                browser_path=browser_path,
                page_url=page_url,
                task_url=task_url,
                user_data_dir=user_data_dir,
                width=args.width,
                height=args.height,
                timeout_seconds=args.timeout,
                gpu_mode=args.gpu_mode,
            )
            write_png(render_result["pngDataUrl"], output_path)
        finally:
            static_server.stop()
    finally:
        if not args.keep_task_dir:
            shutil.rmtree(task_dir, ignore_errors=True)

    gpu_mode_used = render_result.get("gpuModeUsed", args.gpu_mode)
    print(f"Rendered PNG written to {output_path} (gpu mode: {gpu_mode_used})")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"render_task.py failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
