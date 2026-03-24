"use strict";

(function() {
    const TF_WIDTH = 512;
    const CIRCLE_RADIUS = 5;
    const ENDPOINT_OFFSET = CIRCLE_RADIUS + 2;
    const OPACITY_SHADOW_RANGE = 0.8;
    const DEFAULT_RENDER = {
        width: 2048,
        height: 2048,
        settleFrames: 2,
        ambient: 0.2,
        diffuse: 1.0,
        specular: 1.0,
        shininess: 128.0,
        contrast: 0.2,
        sampleRate: 2.0,
        sliceXMin: 0.0,
        sliceYMin: 0.0,
        sliceZMin: 0.0,
        sliceX: 1.0,
        sliceY: 1.0,
        sliceZ: 1.0,
        background: [255, 255, 255, 255]
    };

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function nearlyEqual(left, right) {
        return Math.abs(left - right) < 1e-6;
    }

    function nextAnimationFrame() {
        return new Promise(function(resolve) {
            requestAnimationFrame(resolve);
        });
    }

    async function fetchJson(url) {
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) {
            throw new Error("Failed to load JSON: " + url + " (" + response.status + ")");
        }
        return await response.json();
    }

    async function fetchArrayBuffer(url) {
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) {
            throw new Error("Failed to load binary data: " + url + " (" + response.status + ")");
        }
        return await response.arrayBuffer();
    }

    function resolveTaskUrl(baseUrl, relativeOrAbsoluteUrl) {
        return new URL(relativeOrAbsoluteUrl, baseUrl).toString();
    }

    function parseColorString(rawColor) {
        if (typeof rawColor !== "string") {
            return null;
        }

        const value = rawColor.trim();
        if (!value) {
            return null;
        }

        if (value[0] === "#") {
            if (value.length === 4) {
                return {
                    r: parseInt(value[1] + value[1], 16),
                    g: parseInt(value[2] + value[2], 16),
                    b: parseInt(value[3] + value[3], 16)
                };
            }
            if (value.length === 7) {
                return {
                    r: parseInt(value.slice(1, 3), 16),
                    g: parseInt(value.slice(3, 5), 16),
                    b: parseInt(value.slice(5, 7), 16)
                };
            }
        }

        const rgbMatch = /^rgb\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/i.exec(value);
        if (rgbMatch) {
            return {
                r: parseFloat(rgbMatch[1]),
                g: parseFloat(rgbMatch[2]),
                b: parseFloat(rgbMatch[3])
            };
        }

        return null;
    }

    function parseColorNode(node) {
        if (node && node.r !== undefined && node.g !== undefined && node.b !== undefined) {
            return {
                r: clamp(Math.round(parseFloat(node.r) || 0), 0, 255),
                g: clamp(Math.round(parseFloat(node.g) || 0), 0, 255),
                b: clamp(Math.round(parseFloat(node.b) || 0), 0, 255)
            };
        }

        const parsed = parseColorString(node ? node.color : "");
        if (parsed) {
            return {
                r: clamp(Math.round(parsed.r), 0, 255),
                g: clamp(Math.round(parsed.g), 0, 255),
                b: clamp(Math.round(parsed.b), 0, 255)
            };
        }

        return { r: 255, g: 255, b: 255 };
    }

    function srgbToLinear(channel) {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
    }

    function linearToSrgb(channel) {
        const value = channel <= 0.0031308 ? channel * 12.92 : 1.055 * Math.pow(channel, 1 / 2.4) - 0.055;
        return clamp(Math.round(value * 255), 0, 255);
    }

    function rgbToLab(color) {
        const r = srgbToLinear(color.r);
        const g = srgbToLinear(color.g);
        const b = srgbToLinear(color.b);

        const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
        const y = (0.2126729 * r + 0.7151522 * g + 0.0721750 * b) / 1.0;
        const z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / 1.08883;

        function f(value) {
            return value > 0.008856 ? Math.cbrt(value) : (7.787037 * value) + (16 / 116);
        }

        const fx = f(x);
        const fy = f(y);
        const fz = f(z);

        return {
            l: (116 * fy) - 16,
            a: 500 * (fx - fy),
            b: 200 * (fy - fz)
        };
    }

    function labToRgb(color) {
        const fy = (color.l + 16) / 116;
        const fx = fy + (color.a / 500);
        const fz = fy - (color.b / 200);

        function fInverse(value) {
            const cube = value * value * value;
            return cube > 0.008856 ? cube : (value - (16 / 116)) / 7.787037;
        }

        const x = 0.95047 * fInverse(fx);
        const y = 1.0 * fInverse(fy);
        const z = 1.08883 * fInverse(fz);

        const rl = 3.2404542 * x - 1.5371385 * y - 0.4985314 * z;
        const gl = -0.9692660 * x + 1.8760108 * y + 0.0415560 * z;
        const bl = 0.0556434 * x - 0.2040259 * y + 1.0572252 * z;

        return {
            r: linearToSrgb(clamp(rl, 0, 1)),
            g: linearToSrgb(clamp(gl, 0, 1)),
            b: linearToSrgb(clamp(bl, 0, 1))
        };
    }

    function interpolateLab(left, right, t) {
        const leftLab = rgbToLab(left);
        const rightLab = rgbToLab(right);
        return labToRgb({
            l: leftLab.l + (rightLab.l - leftLab.l) * t,
            a: leftLab.a + (rightLab.a - leftLab.a) * t,
            b: leftLab.b + (rightLab.b - leftLab.b) * t
        });
    }

    function ensureArrayLength(values, expectedLength, fallbackFactory) {
        if (values.length === 0) {
            while (values.length < expectedLength) {
                values.push(fallbackFactory());
            }
            return values;
        }

        const last = values[values.length - 1];
        while (values.length < expectedLength) {
            values.push(typeof last === "object" ? Object.assign({}, last) : last);
        }

        if (values.length > expectedLength) {
            values.length = expectedLength;
        }

        return values;
    }

    function buildColorArray(colorNodes) {
        const nodes = (colorNodes || []).map(function(node) {
            return {
                cx: parseFloat(node.cx),
                color: parseColorNode(node)
            };
        }).filter(function(node) {
            return Number.isFinite(node.cx);
        }).sort(function(left, right) {
            return left.cx - right.cx;
        });

        if (nodes.length < 2) {
            throw new Error("Transfer function must contain at least two color nodes");
        }

        const colorArray = [];
        for (let i = 0; i < nodes.length - 1; i++) {
            let lx = nodes[i].cx;
            let rx = nodes[i + 1].cx;
            if (nearlyEqual(lx, ENDPOINT_OFFSET)) {
                lx = 0;
            }
            if (nearlyEqual(rx, TF_WIDTH - CIRCLE_RADIUS - 2)) {
                rx = TF_WIDTH;
            }
            for (let j = lx; j < rx; j++) {
                const t = (j - lx) / (rx - lx);
                colorArray.push(interpolateLab(nodes[i].color, nodes[i + 1].color, t));
            }
        }

        return ensureArrayLength(colorArray, TF_WIDTH, function() {
            return { r: 255, g: 255, b: 255 };
        });
    }

    function buildOpacityArray(opacityNodes) {
        const nodes = (opacityNodes || []).map(function(node) {
            return {
                opacity: parseFloat(node.opacity),
                cx: parseFloat(node.cx),
                cy: parseFloat(node.cy)
            };
        }).filter(function(node) {
            return Number.isFinite(node.opacity) && Number.isFinite(node.cx) && Number.isFinite(node.cy);
        }).sort(function(left, right) {
            return left.cx - right.cx;
        });

        if (nodes.length < 2) {
            throw new Error("Transfer function must contain at least two opacity nodes");
        }

        const opacityArray = [];
        const maxY = 150;
        for (let i = 0; i < nodes.length - 1; i++) {
            let lx = nodes[i].cx;
            let rx = nodes[i + 1].cx;
            let leftOpacity = nodes[i].opacity;
            let rightOpacity = nodes[i + 1].opacity;
            const ly = nodes[i].cy;
            const ry = nodes[i + 1].cy;

            if (nearlyEqual(lx, ENDPOINT_OFFSET)) {
                lx = 0;
            }
            if (nearlyEqual(rx, TF_WIDTH - CIRCLE_RADIUS - 2)) {
                rx = TF_WIDTH;
            }
            if (ly <= (CIRCLE_RADIUS + 2 + OPACITY_SHADOW_RANGE)) {
                leftOpacity = 1.0;
            }
            if (ly >= (maxY - CIRCLE_RADIUS - 2 - OPACITY_SHADOW_RANGE)) {
                leftOpacity = 0.0;
            }
            if (ry <= (CIRCLE_RADIUS + 2 + OPACITY_SHADOW_RANGE)) {
                rightOpacity = 1.0;
            }
            if (ry >= (maxY - CIRCLE_RADIUS - 2 - OPACITY_SHADOW_RANGE)) {
                rightOpacity = 0.0;
            }

            for (let j = lx; j < rx; j++) {
                const t = (j - lx) / (rx - lx);
                opacityArray.push(leftOpacity + (rightOpacity - leftOpacity) * t);
            }
        }

        return ensureArrayLength(opacityArray, TF_WIDTH, function() {
            return 0;
        });
    }

    function buildTransferFunctionTexture(tfData, sampleRate) {
        const colorArray = buildColorArray(tfData.colorNodes);
        const opacityArray = buildOpacityArray(tfData.opacityNodes);
        const texture = new Float32Array(TF_WIDTH * 4);

        for (let i = 0; i < TF_WIDTH; i++) {
            const color = colorArray[i];
            let alpha = opacityArray[i];
            alpha = 1.0 - Math.pow((1.0 - alpha), 1.0 / sampleRate);
            texture[4 * i] = (color.r / 255.0) * alpha;
            texture[4 * i + 1] = (color.g / 255.0) * alpha;
            texture[4 * i + 2] = (color.b / 255.0) * alpha;
            texture[4 * i + 3] = alpha;
        }

        return texture;
    }

    function parseViewport(viewportData) {
        const quaternion = Array.isArray(viewportData.rotationQuaternion) ? viewportData.rotationQuaternion.slice(0, 4).map(function(value) {
            return parseFloat(value);
        }) : [0, 0, 0, 1];
        const hasValidQuaternion = quaternion.length === 4 && quaternion.every(function(value) {
            return Number.isFinite(value);
        });

        return {
            translateX: clamp(parseFloat(viewportData.translateX) || 0.0, -0.5, 0.5),
            translateY: clamp(parseFloat(viewportData.translateY) || 0.0, -0.5, 0.5),
            scale: clamp(parseFloat(viewportData.scale) || 1.0, 0.5, 5.0),
            isOrthogonal: parseInt(viewportData.isOrthogonal, 10) === 1 || viewportData.projectionMode === "orthogonal" ? 1 : 0,
            rotationQuaternion: hasValidQuaternion ? quaternion : [0, 0, 0, 1]
        };
    }

    class VolumeBatchRenderer {
        constructor() {
            this.canvas = document.getElementById("webgl_volume");
            this.statusElement = document.getElementById("status");
            this.gl = this.canvas.getContext("webgl2", {
                antialias: true,
                preserveDrawingBuffer: true
            });
            if (!this.gl) {
                throw new Error("WebGL2 is not available in this browser environment.");
            }

            this.programs = {};
            this.textures = {};
            this.buffers = {};
            this.vertexArray = null;
            this.frameBuffer = null;
            this.frameTargetSize = {
                width: 0,
                height: 0
            };
            this.state = {
                render: Object.assign({}, DEFAULT_RENDER),
                volumeDims: null,
                maxEdgeSize: null,
                rotationQuaternion: [0, 0, 0, 1],
                translateX: 0.0,
                translateY: 0.0,
                scale: 1.0,
                isOrthogonal: 0
            };

            this._initGlResources();
        }

        setStatus(message) {
            const text = String(message);
            this.statusElement.textContent = text;
            console.log("[BatchRenderer]", text);
        }

        _initGlResources() {
            const gl = this.gl;

            gl.getExtension("OES_texture_float_linear");
            gl.getExtension("EXT_color_buffer_float");
            gl.getExtension("WEBGL_depth_texture");

            this.programs.volume = initShaders(gl, "vol_vertexShader", "vol_fragmentShader");
            this.programs.backface = initShaders(gl, "BackFace_VertexShader", "BackFace_FragmentShader");
            if (this.programs.volume === -1 || this.programs.backface === -1) {
                throw new Error("Shader program compilation failed.");
            }

            this.buffers.vertices = gl.createBuffer();
            this.buffers.texCoords = gl.createBuffer();
            this.buffers.indices = gl.createBuffer();

            this.vertexArray = gl.createVertexArray();
            this.frameBuffer = gl.createFramebuffer();

            this.textures.transfer = gl.createTexture();
            this.textures.volume = gl.createTexture();
            this.textures.backface = null;
            this.textures.depth = null;

            this.geometry = {
                texCoords: new Float32Array([
                    0, 0, 1,
                    0, 1, 1,
                    1, 1, 1,
                    1, 0, 1,
                    0, 0, 0,
                    0, 1, 0,
                    1, 1, 0,
                    1, 0, 0
                ]),
                indices: new Uint16Array([
                    1, 0, 3,
                    1, 3, 2,
                    2, 3, 7,
                    2, 7, 6,
                    3, 0, 4,
                    3, 4, 7,
                    2, 5, 1,
                    2, 6, 5,
                    5, 7, 4,
                    5, 6, 7,
                    1, 4, 0,
                    1, 5, 4
                ])
            };

            gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.texCoords);
            gl.bufferData(gl.ARRAY_BUFFER, this.geometry.texCoords, gl.STATIC_DRAW);

            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.indices);
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.geometry.indices, gl.STATIC_DRAW);
        }

        _reallocateTargets(width, height) {
            const gl = this.gl;
            if (this.frameTargetSize.width === width && this.frameTargetSize.height === height) {
                this.canvas.width = width;
                this.canvas.height = height;
                return;
            }

            this.canvas.width = width;
            this.canvas.height = height;

            if (this.textures.backface) {
                gl.deleteTexture(this.textures.backface);
            }
            if (this.textures.depth) {
                gl.deleteTexture(this.textures.depth);
            }

            this.textures.backface = gl.createTexture();
            this.textures.depth = gl.createTexture();

            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.textures.backface);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height);

            gl.activeTexture(gl.TEXTURE3);
            gl.bindTexture(gl.TEXTURE_2D, this.textures.depth);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
            gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, width, height);

            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.frameBuffer);
            gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.textures.backface, 0);
            gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.textures.depth, 0);
            gl.drawBuffers([gl.COLOR_ATTACHMENT0]);

            const status = gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER);
            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
            if (status !== gl.FRAMEBUFFER_COMPLETE) {
                throw new Error("Framebuffer is incomplete: 0x" + status.toString(16));
            }

            this.frameTargetSize.width = width;
            this.frameTargetSize.height = height;
        }

        async loadVolume(volumeUrl, dims) {
            if (!Array.isArray(dims) || dims.length !== 3) {
                throw new Error("Task volume dims must be a 3-element array.");
            }

            const volumeDims = dims.map(function(value) {
                return parseInt(value, 10);
            });
            if (volumeDims.some(function(value) { return !Number.isFinite(value) || value <= 0; })) {
                throw new Error("Volume dims contain invalid values.");
            }

            this.setStatus("Loading volume data...");
            const buffer = await fetchArrayBuffer(volumeUrl);
            const volumeData = new Float32Array(buffer);
            const expectedLength = volumeDims[0] * volumeDims[1] * volumeDims[2];
            if (volumeData.length !== expectedLength) {
                throw new Error("Volume data length mismatch. Expected " + expectedLength + ", got " + volumeData.length + ".");
            }

            let min = Number.POSITIVE_INFINITY;
            let max = Number.NEGATIVE_INFINITY;
            for (let i = 0; i < volumeData.length; i++) {
                const value = volumeData[i];
                if (value < min) {
                    min = value;
                }
                if (value > max) {
                    max = value;
                }
            }

            const range = max - min;
            if (!Number.isFinite(range) || range <= 0) {
                throw new Error("Volume data range is invalid.");
            }

            for (let i = 0; i < volumeData.length; i++) {
                volumeData[i] = (volumeData[i] - min) / range;
            }

            const gl = this.gl;
            if (this.textures.volume) {
                gl.deleteTexture(this.textures.volume);
            }
            this.textures.volume = gl.createTexture();
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_3D, this.textures.volume);
            gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameterf(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameterf(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameterf(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
            gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R32F, volumeDims[0], volumeDims[1], volumeDims[2]);
            gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, volumeDims[0], volumeDims[1], volumeDims[2], gl.RED, gl.FLOAT, volumeData);

            this.state.volumeDims = volumeDims;
            this.state.maxEdgeSize = Math.max(volumeDims[0], volumeDims[1], volumeDims[2]);
        }

        async loadTransferFunction(transferFunctionUrl) {
            this.setStatus("Loading transfer function...");
            const tfData = await fetchJson(transferFunctionUrl);
            const textureData = buildTransferFunctionTexture(tfData, this.state.render.sampleRate);
            const gl = this.gl;

            if (this.textures.transfer) {
                gl.deleteTexture(this.textures.transfer);
            }
            this.textures.transfer = gl.createTexture();
            gl.activeTexture(gl.TEXTURE2);
            gl.bindTexture(gl.TEXTURE_2D, this.textures.transfer);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, TF_WIDTH, 1);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TF_WIDTH, 1, gl.RGBA, gl.FLOAT, textureData);
        }

        async loadViewport(viewportUrl) {
            this.setStatus("Loading viewport...");
            const viewportData = parseViewport(await fetchJson(viewportUrl));
            this.state.rotationQuaternion = viewportData.rotationQuaternion;
            this.state.translateX = viewportData.translateX;
            this.state.translateY = viewportData.translateY;
            this.state.scale = viewportData.scale;
            this.state.isOrthogonal = viewportData.isOrthogonal;
        }

        _buildSceneState() {
            const dims = this.state.volumeDims;
            const maxEdgeSize = this.state.maxEdgeSize;
            const width = dims[0] / maxEdgeSize;
            const height = dims[1] / maxEdgeSize;
            const depth = dims[2] / maxEdgeSize;

            const vertices = new Float32Array([
                -0.5, -0.5, -0.5 + depth, 1.0,
                -0.5, -0.5 + height, -0.5 + depth, 1.0,
                -0.5 + width, -0.5 + height, -0.5 + depth, 1.0,
                -0.5 + width, -0.5, -0.5 + depth, 1.0,
                -0.5, -0.5, -0.5, 1.0,
                -0.5, -0.5 + height, -0.5, 1.0,
                -0.5 + width, -0.5 + height, -0.5, 1.0,
                -0.5 + width, -0.5, -0.5, 1.0
            ]);

            const volumeCenter = [0.0, 0.0, 0.0];
            for (let axis = 0; axis < 3; axis++) {
                for (let i = 0; i < vertices.length; i += 4) {
                    volumeCenter[axis] += vertices[i + axis];
                }
                volumeCenter[axis] /= 8.0;
            }

            let modelView = build_rotmatrix(this.state.rotationQuaternion);
            modelView = mult(modelView, translate(-volumeCenter[0], -volumeCenter[1], -volumeCenter[2]));

            const viewTranslate = translate(this.state.translateX, this.state.translateY, 0);
            modelView = mult(viewTranslate, modelView);

            const scaleMatrix = scalem(this.state.scale, this.state.scale, this.state.scale);
            modelView = mult(scaleMatrix, modelView);

            let projectionMatrix;
            if (this.state.isOrthogonal === 0) {
                const lookatMatrix = lookAt(vec3(0.0, 0.0, 2.0), vec3(0.0, 0.0, -10.0), vec3(0.0, 1.0, 0.0));
                modelView = mult(lookatMatrix, modelView);
                projectionMatrix = perspective(60, 1.0, 0.1, 20.0);
            } else {
                const orthogonalTranslate = translate(0.0, 0.0, -9.0);
                modelView = mult(orthogonalTranslate, modelView);
                projectionMatrix = ortho(-1, 1, -1, 1, -2.0, 20.0);
            }

            return {
                cubeVertices: vertices,
                clipTransform: mult(projectionMatrix, modelView),
                projectionMatrix: projectionMatrix,
                inverseModelView: inverse(modelView)
            };
        }

        renderFrame(width, height) {
            if (!this.state.volumeDims) {
                throw new Error("Volume data has not been loaded.");
            }

            this._reallocateTargets(width, height);
            const gl = this.gl;
            const scene = this._buildSceneState();
            window.__batchDebugState = {
                dims: this.state.volumeDims.slice(0),
                quat: this.state.rotationQuaternion.slice(0),
                translateX: this.state.translateX,
                translateY: this.state.translateY,
                scale: this.state.scale,
                isOrthogonal: this.state.isOrthogonal,
                ctMatrix: Array.from(flatten(scene.clipTransform)),
                inverseMV: Array.from(flatten(scene.inverseModelView)),
                width: width,
                height: height,
            };

            gl.bindVertexArray(this.vertexArray);

            gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.vertices);
            gl.bufferData(gl.ARRAY_BUFFER, scene.cubeVertices, gl.STATIC_DRAW);
            gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
            gl.enableVertexAttribArray(0);

            gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.texCoords);
            gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
            gl.enableVertexAttribArray(1);

            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.indices);
            gl.viewport(0, 0, width, height);

            gl.useProgram(this.programs.backface);
            gl.uniformMatrix4fv(gl.getUniformLocation(this.programs.backface, "ctMatrix"), false, flatten(scene.clipTransform));

            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.frameBuffer);
            gl.enable(gl.DEPTH_TEST);
            gl.frontFace(gl.CCW);
            gl.enable(gl.CULL_FACE);
            gl.cullFace(gl.BACK);
            gl.clearColor(1.0, 1.0, 1.0, 0.9);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.drawElements(gl.TRIANGLES, this.geometry.indices.length, gl.UNSIGNED_SHORT, 0);

            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
            gl.useProgram(this.programs.volume);

            const volumeProgram = this.programs.volume;
            const dims = this.state.volumeDims;
            const render = this.state.render;
            const refSampleRate = 1.0 / (this.state.maxEdgeSize / 2.0);

            gl.uniformMatrix4fv(gl.getUniformLocation(volumeProgram, "ctMatrix"), false, flatten(scene.clipTransform));
            gl.uniformMatrix4fv(gl.getUniformLocation(volumeProgram, "projectMatrix"), false, flatten(scene.projectionMatrix));
            gl.uniformMatrix4fv(gl.getUniformLocation(volumeProgram, "inverseMVmatrix"), false, flatten(scene.inverseModelView));

            gl.uniform1f(gl.getUniformLocation(volumeProgram, "slice_X"), render.sliceX);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "slice_Y"), render.sliceY);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "slice_Z"), render.sliceZ);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "slice_X_min"), render.sliceXMin);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "slice_Y_min"), render.sliceYMin);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "slice_Z_min"), render.sliceZMin);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "ambient_density"), render.ambient);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "diffuse_density"), render.diffuse);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "shiness_density"), render.shininess);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "sampleRate"), render.sampleRate);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "refSampleRate"), refSampleRate);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "specular_density"), render.specular);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "constrast_ratio"), render.contrast);
            gl.uniform1i(gl.getUniformLocation(volumeProgram, "IsOrthogonal"), this.state.isOrthogonal);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "volSizeX"), dims[0]);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "volSizeY"), dims[1]);
            gl.uniform1f(gl.getUniformLocation(volumeProgram, "volSizeZ"), dims[2]);
            gl.uniform2f(gl.getUniformLocation(volumeProgram, "viewportSize"), width, height);

            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.textures.backface);
            gl.uniform1i(gl.getUniformLocation(volumeProgram, "backFaceTexture"), 0);

            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_3D, this.textures.volume);
            gl.uniform1i(gl.getUniformLocation(volumeProgram, "volumeTexture"), 1);

            gl.activeTexture(gl.TEXTURE2);
            gl.bindTexture(gl.TEXTURE_2D, this.textures.transfer);
            gl.uniform1i(gl.getUniformLocation(volumeProgram, "transferFunc"), 2);

            gl.activeTexture(gl.TEXTURE3);
            gl.bindTexture(gl.TEXTURE_2D, this.textures.depth);
            gl.uniform1i(gl.getUniformLocation(volumeProgram, "depthTexture"), 3);

            gl.clearColor(1.0, 1.0, 1.0, 1.0);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.enable(gl.DEPTH_TEST);
            gl.frontFace(gl.CCW);
            gl.enable(gl.CULL_FACE);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.depthMask(true);
            gl.cullFace(gl.FRONT);
            gl.drawElements(gl.TRIANGLES, this.geometry.indices.length, gl.UNSIGNED_SHORT, 0);
            gl.finish();
        }

        readPngDataUrl(background) {
            const gl = this.gl;
            const width = this.canvas.width;
            const height = this.canvas.height;
            const pixels = new Uint8Array(width * height * 4);

            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

            const exportCanvas = document.createElement("canvas");
            exportCanvas.width = width;
            exportCanvas.height = height;
            const context = exportCanvas.getContext("2d");
            const imageData = context.createImageData(width, height);
            const output = imageData.data;

            const bg = background || DEFAULT_RENDER.background;
            for (let y = 0; y < height; y++) {
                const sourceRow = height - 1 - y;
                for (let x = 0; x < width; x++) {
                    const sourceIndex = (sourceRow * width + x) * 4;
                    const outputIndex = (y * width + x) * 4;
                    const alpha = pixels[sourceIndex + 3] / 255.0;
                    output[outputIndex] = Math.round(pixels[sourceIndex] * alpha + bg[0] * (1.0 - alpha));
                    output[outputIndex + 1] = Math.round(pixels[sourceIndex + 1] * alpha + bg[1] * (1.0 - alpha));
                    output[outputIndex + 2] = Math.round(pixels[sourceIndex + 2] * alpha + bg[2] * (1.0 - alpha));
                    output[outputIndex + 3] = 255;
                }
            }

            context.putImageData(imageData, 0, 0);
            return exportCanvas.toDataURL("image/png");
        }

        async runTask(task) {
            if (!task || !task.volume || !task.transferFunction || !task.viewport) {
                throw new Error("Task JSON must define volume, transferFunction, and viewport.");
            }

            this.state.render = Object.assign({}, DEFAULT_RENDER, task.render || {});

            await this.loadVolume(task.volume.url, task.volume.dims);
            await this.loadViewport(task.viewport.url);
            await this.loadTransferFunction(task.transferFunction.url);

            const renderWidth = parseInt(this.state.render.width, 10) || DEFAULT_RENDER.width;
            const renderHeight = parseInt(this.state.render.height, 10) || DEFAULT_RENDER.height;
            const settleFrames = Math.max(1, parseInt(this.state.render.settleFrames, 10) || DEFAULT_RENDER.settleFrames);

            this.setStatus("Rendering...");
            for (let i = 0; i < settleFrames; i++) {
                this.renderFrame(renderWidth, renderHeight);
                await nextAnimationFrame();
            }

            this.setStatus("Encoding PNG...");
            const pngDataUrl = this.readPngDataUrl(this.state.render.background);
            this.setStatus("Completed.");
            return {
                width: renderWidth,
                height: renderHeight,
                pngDataUrl: pngDataUrl
            };
        }
    }

    let rendererInstance = null;

    function getRenderer() {
        if (!rendererInstance) {
            rendererInstance = new VolumeBatchRenderer();
        }
        return rendererInstance;
    }

    async function runTaskFromUrl(taskUrl) {
        const absoluteTaskUrl = new URL(taskUrl, window.location.href);
        const baseUrl = new URL(".", absoluteTaskUrl);
        const task = await fetchJson(absoluteTaskUrl.toString());

        task.volume.url = resolveTaskUrl(baseUrl, task.volume.url);
        task.transferFunction.url = resolveTaskUrl(baseUrl, task.transferFunction.url);
        task.viewport.url = resolveTaskUrl(baseUrl, task.viewport.url);

        return await getRenderer().runTask(task);
    }

    window.BatchRenderer = {
        version: 1,
        isReady: true,
        runTaskFromUrl: runTaskFromUrl,
        runTask: async function(task) {
            return await getRenderer().runTask(task);
        }
    };

    const statusElement = document.getElementById("status");
    if (statusElement) {
        statusElement.textContent = "Renderer ready.";
    }
})();
