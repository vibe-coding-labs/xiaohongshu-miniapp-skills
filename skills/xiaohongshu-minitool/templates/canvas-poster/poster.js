// canvas-poster：Canvas 绘制海报 → 保存相册 / 发布笔记。
// 结构：平台能力守卫（public/xhs-platform.js）+ 本文件业务逻辑。
// 兼容基线：Chrome 61 / ES2017；脚本外置、事件 addEventListener。

(function () {
  "use strict";

  var MIN_SAVE_CLIENT = 9420; // 9.42.0
  var MIN_POST_CLIENT = 9420; // postNote 文档未写门槛；保守按 9.42，且仍做方法探测
  var MIN_WRITE_TEMP_CLIENT = 9420;

  var STYLES = {
    warm: { bg: "#fff1e6", accent: "#ff2442", text: "#3a2a20", sub: "#8a6a58" },
    night: { bg: "#151821", accent: "#8ab4ff", text: "#f2f4fa", sub: "#8f97ad" },
    paper: { bg: "#f4efe4", accent: "#2f5d4a", text: "#2c2a24", sub: "#6f6a5c" }
  };

  var RATIOS = {
    "3:4": { width: 640, height: 854 },
    "1:1": { width: 640, height: 640 },
    "9:16": { width: 640, height: 1138 }
  };

  var state = {
    style: "warm",
    ratio: "3:4",
    title: "今天也要好好生活"
  };

  var platform = null;

  function $(id) {
    return document.getElementById(id);
  }

  function setStatus(text, kind) {
    var el = $("status");
    if (!el) return;
    el.textContent = text;
    if (kind) el.setAttribute("data-state", kind);
    else el.removeAttribute("data-state");
  }

  // ---- 绘制 ----
  function drawPoster() {
    var canvas = $("poster");
    if (!canvas) return false;
    var ctx;
    try {
      ctx = canvas.getContext("2d");
    } catch (e) {
      ctx = null;
    }
    if (!ctx) {
      setStatus("当前设备无法绘制海报，请换一台设备试试", "error");
      return false;
    }

    var ratio = RATIOS[state.ratio] || RATIOS["3:4"];
    canvas.width = ratio.width;
    canvas.height = ratio.height;

    var palette = STYLES[state.style] || STYLES.warm;
    var w = canvas.width;
    var h = canvas.height;

    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, w, h);

    // 几何装饰：用简单的圆与线条，避免依赖外部图片
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(w * 0.82, h * 0.18, w * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = palette.sub;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.1, h * 0.62);
    ctx.lineTo(w * 0.9, h * 0.62);
    ctx.stroke();
    ctx.restore();

    // 标题：最多两行，超出省略
    var title = String(state.title || "").slice(0, 20);
    var maxWidth = w * 0.8;
    ctx.fillStyle = palette.text;
    ctx.textBaseline = "top";

    var fontSize = Math.round(w * 0.075);
    ctx.font = "700 " + fontSize + "px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
    var lines = wrapText(ctx, title, maxWidth, 2);
    lines.forEach(function (line, i) {
      ctx.fillText(line, w * 0.1, h * 0.34 + i * fontSize * 1.35);
    });

    // 副标题与签名
    var subSize = Math.round(w * 0.042);
    ctx.fillStyle = palette.sub;
    ctx.font = subSize + "px -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
    ctx.fillText("小红书小工具 · 海报生成器", w * 0.1, h - subSize * 3);
    ctx.fillText(new Date().toLocaleDateString("zh-CN"), w * 0.1, h - subSize * 1.8);

    return true;
  }

  function wrapText(ctx, text, maxWidth, maxLines) {
    var chars = String(text).split("");
    var lines = [];
    var current = "";
    for (var i = 0; i < chars.length; i += 1) {
      var next = current + chars[i];
      if (ctx.measureText(next).width > maxWidth && current) {
        lines.push(current);
        current = chars[i];
        if (lines.length >= maxLines - 1) {
          // 最后一行容纳剩余内容并加省略号
          current = chars.slice(i).join("");
          if (ctx.measureText(current).width > maxWidth) {
            while (current.length > 1 && ctx.measureText(current + "…").width > maxWidth) {
              current = current.slice(0, -1);
            }
            current += "…";
          }
          break;
        }
      } else {
        current = next;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    return lines;
  }

  // ---- 动作 ----
  function exportDataUrl() {
    var canvas = $("poster");
    if (!canvas || typeof canvas.toDataURL !== "function") return null;
    try {
      return canvas.toDataURL("image/png");
    } catch (e) {
      return null;
    }
  }

  function saveToAlbum() {
    // 必须在用户手势内先开始能力判断再调用；此处的 Promise 链由点击同步触发，浏览器视为手势内
    if (!platform) {
      setStatus("平台能力正在初始化，请稍后再试", "error");
      return;
    }
    return platform.getMiniToolForClient(MIN_SAVE_CLIENT, ["saveImageToPhotosAlbum"]).then(function (miniTool) {
      if (!miniTool) {
        setStatus("当前版本暂不支持保存到相册（需客户端 9.42+）", "error");
        return;
      }
      var dataUrl = exportDataUrl();
      if (!dataUrl) {
        setStatus("海报生成失败，请重试", "error");
        return;
      }
      setStatus("正在保存…");
      return miniTool.saveImageToPhotosAlbum({ filePath: dataUrl }).then(function () {
        setStatus("已保存到相册", "ok");
      });
    }).catch(function (err) {
      var code = err && err.errCode ? "（" + err.errCode + "）" : "";
      setStatus("保存失败" + code + "，请检查相册权限", "error");
    });
  }

  function postNote() {
    if (!platform) {
      setStatus("平台能力正在初始化，请稍后再试", "error");
      return;
    }
    // 先尝试 writeTempFile 换本地路径，避免超长 base64 上行；失败才直接用 data URL
    var dataUrl = exportDataUrl();
    if (!dataUrl) {
      setStatus("海报生成失败，请重试", "error");
      return;
    }
    var title = String(state.title || "").slice(0, 20);

    platform.getMiniToolForClient(MIN_WRITE_TEMP_CLIENT, ["writeTempFile"]).then(function (miniTool) {
      if (!miniTool) return dataUrl;
      return miniTool.writeTempFile({ data: dataUrl }).then(function (res) {
        return (res && res.filePath) || dataUrl;
      }, function () {
        return dataUrl; // 换路径失败不阻塞：直接传 base64
      });
    }).then(function (imageRef) {
      return platform.getMiniToolForClient(MIN_POST_CLIENT, ["postNote"]).then(function (miniTool) {
        if (!miniTool) {
          setStatus("当前版本暂不支持发布笔记", "error");
          return;
        }
        setStatus("正在打开发布页…");
        return miniTool.postNote({
          title: title,
          content: "用「海报生成器」做的海报。",
          pageType: "photo_publish",
          mediaInfo: { image_resources: [{ url: imageRef }] }
        }).then(function () {
          setStatus("已打开发布页，发布完成后可取消或编辑", "ok");
        });
      });
    }).catch(function (err) {
      var code = err && err.errCode ? "（" + err.errCode + "）" : "";
      setStatus("发布失败" + code, "error");
    });
  }

  // ---- 交互 ----
  function bindChips(selector, attribute, apply) {
    var chips = document.querySelectorAll(selector);
    Array.prototype.forEach.call(chips, function (chip) {
      chip.addEventListener("click", function () {
        Array.prototype.forEach.call(chips, function (other) {
          other.setAttribute("aria-pressed", other === chip ? "true" : "false");
        });
        apply(chip.getAttribute(attribute));
      });
    });
  }

  function boot() {
    platform = window.XhsPlatform || null;
    if (!platform) {
      setStatus("平台守卫脚本未加载，无法调用小红书能力", "error");
      return;
    }

    var input = $("titleInput");
    if (input) {
      input.addEventListener("input", function () {
        state.title = input.value.slice(0, 20);
      });
    }

    bindChips(".chip[data-style]", "data-style", function (value) {
      if (STYLES[value]) {
        state.style = value;
        drawPoster();
      }
    });
    bindChips(".chip[data-ratio]", "data-ratio", function (value) {
      if (RATIOS[value]) {
        state.ratio = value;
        drawPoster();
      }
    });

    var saveButton = $("saveButton");
    if (saveButton) saveButton.addEventListener("click", saveToAlbum);
    var postButton = $("postButton");
    if (postButton) postButton.addEventListener("click", postNote);

    if (drawPoster()) {
      setStatus("海报已生成，可直接保存或发布");
      platform.applySafeArea().catch(function () {});
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
