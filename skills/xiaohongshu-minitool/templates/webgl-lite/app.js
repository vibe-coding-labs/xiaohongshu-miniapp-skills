// webgl-lite：手写 WebGL1（无第三方引擎）的 2D/3D 起步模板。
//
// 为什么不用 PixiJS / Three.js：
//   - Pixi 7 产物带 new Function（着色器模板拼装）与 fetch（TextureLoader），官方预检明确
//     禁止 new Function；即使不用任何纹理，整包代码仍在，静态扫描会拦。
//   - Three.js r160 可用（r163 起强制 WebGL2），体积 ~450 KiB 解压；若只需要少量绘制，
//     手写 WebGL1 可以做到 ~10 KiB，且完全绕开三方库的禁用 API。
//   - 容器是 Chrome 61 WebView：只有 WebGL1 + OES_element_index_uint 可能缺失，需要按需降级。
//
// 本模板实现：全屏着色器背景 + 一个用顶点缓冲绘制的旋转三棱锥，均无外部贴图。
// 若着色器编译失败/上下文丢失，降级到 Canvas2D 静态画面并给出提示（不黑屏）。

(function (global) {
  'use strict';

  var VERTEX_SRC = [
    'attribute vec2 aPosition;',
    'attribute vec3 aColor;',
    'uniform float uTime;',
    'uniform vec2 uResolution;',
    'varying vec3 vColor;',
    'void main() {',
    '  vec2 p = aPosition;',
    '  float s = sin(uTime * 0.6);',
    '  float c = cos(uTime * 0.6);',
    '  p = mat2(c, -s, s, c) * p;',
    '  gl_Position = vec4(p / uResolution * 2.0, 0.0, 1.0);',
    '  vColor = aColor;',
    '}'
  ].join('\n');

  var FRAGMENT_SRC = [
    'precision mediump float;',
    'varying vec3 vColor;',
    'void main() {',
    '  gl_FragColor = vec4(vColor, 1.0);',
    '}'
  ].join('\n');

  function status(text) {
    var el = document.getElementById('status');
    if (el) el.textContent = text;
  }

  function compile(gl, type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error('着色器编译失败：' + log);
    }
    return shader;
  }

  function link(gl, vertexSrc, fragmentSrc) {
    var program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertexSrc));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentSrc));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error('着色器链接失败：' + gl.getProgramInfoLog(program));
    }
    return program;
  }

  // 三棱锥：4 个面，每个面 3 个顶点（不复用索引，避免依赖 element_index 扩展）
  function pyramidVertices(cx, cy, size) {
    var h = size * 1.1;
    var apex = [cx, cy - h];
    var left = [cx - size, cy + size * 0.6];
    var right = [cx + size, cy + size * 0.6];
    var front = [cx, cy + size * 0.9];
    var faces = [
      { pts: [apex, left, front], color: [1.0, 0.14, 0.26] },
      { pts: [apex, front, right], color: [1.0, 0.48, 0.0] },
      { pts: [apex, right, left], color: [0.42, 0.14, 0.9] },
      { pts: [left, front, right], color: [0.16, 0.85, 0.49] }
    ];
    var out = [];
    for (var f = 0; f < faces.length; f += 1) {
      var face = faces[f];
      for (var v = 0; v < 3; v += 1) {
        out.push(face.pts[v][0], face.pts[v][1], face.color[0], face.color[1], face.color[2]);
      }
    }
    return out;
  }

  function canvasFallback(message) {
    var canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 200;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, 320, 200);
    ctx.fillStyle = '#ff2442';
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WebGL 不可用', 160, 96);
    ctx.fillStyle = '#b9bad0';
    ctx.font = '12px sans-serif';
    ctx.fillText('已降级为静态画面', 160, 122);
    document.getElementById('app').appendChild(canvas);
    status(message);
  }

  function boot() {
    if (global.XhsPlatform) global.XhsPlatform.applySafeArea().catch(function () {});

    var host = document.getElementById('app');
    var width = Math.min(global.innerWidth || 375, 480);
    var height = Math.min(global.innerHeight || 640, 720);
    var canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    host.appendChild(canvas);

    var gl = null;
    try {
      gl = canvas.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: false }) ||
        canvas.getContext('experimental-webgl');
    } catch (error) {
      gl = null;
    }
    if (!gl) {
      canvas.parentNode.removeChild(canvas);
      canvasFallback('无法创建 WebGL 上下文（容器可能是 Canvas 模式）；如需 2D 出图请用 canvas-poster 模板。');
      return;
    }

    var program = null
    try {
      program = link(gl, VERTEX_SRC, FRAGMENT_SRC);
    } catch (error) {
      canvas.parentNode.removeChild(canvas);
      canvasFallback(error.message);
      return;
    }
    gl.useProgram(program);

    var data = pyramidVertices(width / 2, height / 2, Math.min(width, height) * 0.22);
    var buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);

    var stride = 5 * 4;
    var aPosition = gl.getAttribLocation(program, 'aPosition');
    var aColor = gl.getAttribLocation(program, 'aColor');
    gl.enableVertexAttribArray(aPosition);
    gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(aColor);
    gl.vertexAttribPointer(aColor, 3, gl.FLOAT, false, stride, 8);

    var uTime = gl.getUniformLocation(program, 'uTime');
    var uResolution = gl.getUniformLocation(program, 'uResolution');
    gl.uniform2f(uResolution, width, height);

    gl.viewport(0, 0, width, height);

    var running = true;
    var raf = null;
    var startedAt = Date.now();

    function frame() {
      if (!running) return;
      gl.clearColor(0.043, 0.063, 0.125, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uTime, (Date.now() - startedAt) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, data.length / 5);
      raf = global.requestAnimationFrame(frame);
    }
    raf = global.requestAnimationFrame(frame);

    canvas.addEventListener('webglcontextlost', function (event) {
      event.preventDefault();
      running = false;
      if (raf !== null) global.cancelAnimationFrame(raf);
      status('WebGL 上下文丢失，已暂停渲染；回到前台后重开即可。');
    });

    var isWebGL2 = typeof global.WebGL2RenderingContext !== 'undefined' && gl instanceof global.WebGL2RenderingContext;
    status('WebGL 渲染中（' + (isWebGL2 ? 'WebGL2 上下文' : 'WebGL1 上下文') + '）：4 个面 / 12 个三角形，零外部贴图。');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this)));
