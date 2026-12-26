// 二维码名片 demo：QrLite 编码 → Canvas 绘制 → 平台相册保存。
// 演示点：纯离线二维码生成（版本 1~10 / L/M/Q/H / UTF-8）、Canvas 出图、保存降级。
(function () {
  "use strict";

  var textEl = document.getElementById("text");
  var ecEl = document.getElementById("ecLevel");
  var canvas = document.getElementById("qr");
  var metaEl = document.getElementById("meta");
  var statusEl = document.getElementById("status");
  var saveBtn = document.getElementById("saveBtn");
  var copySvgBtn = document.getElementById("copySvgBtn");
  var svgOut = document.getElementById("svgOut");

  var current = null;
  var PRESETS = {
    url: "https://vibe-coding-labs.github.io/xiaohongshu-miniapp-skills/",
    wifi: "WIFI:T:WPA;S:MyNetwork;P:my-password-2026;;",
    vcard: "BEGIN:VCARD\nVERSION:3.0\nFN:小红书工具作者\nORG:Vibe Coding Labs\nTEL:13800000000\nEMAIL:hello@example.com\nEND:VCARD",
    text: "小红书小工具 · 二维码名片 demo"
  };

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function render() {
    var text = String(textEl.value || "").trim();
    if (!text) {
      setMeta("内容为空，先输入或选一个模板。");
      canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
      current = null;
      return;
    }
    var ecLevel = String(ecEl.value || "M").toUpperCase();
    try {
      current = QrLite.encode(text, { ecLevel: ecLevel });
    } catch (error) {
      // QrLite 明确抛错（容量不够 / 版本超出 1~10），不要静默吞掉
      setMeta("编码失败：" + ((error && error.message) || error));
      current = null;
      return;
    }
    QrLite.draw(canvas, current, { scale: 6, margin: 4, dark: "#20212b", light: "#ffffff" });
    setMeta("版本 " + current.version + "（" + current.size + "×" + current.size + " 模块）· 纠错 " +
      current.ecLevel + " · 掩码 " + current.mask + " · UTF-8 " + QrLite.utf8Bytes(text) + " 字节");
  }

  function setMeta(text) {
    metaEl.textContent = text;
  }

  function applyPreset(name) {
    textEl.value = PRESETS[name] || "";
    render();
  }

  function saveToAlbum() {
    if (!current) {
      setStatus("先生成二维码再保存。");
      return;
    }
    XhsPlatform.getMiniToolForClient(9420, ["saveImageToPhotosAlbum"]).then(function (miniTool) {
      if (!miniTool) {
        setStatus("当前客户端不支持保存到相册（需 9.42+）。");
        return;
      }
      var dataUrl = canvas.toDataURL("image/png");
      return miniTool.saveImageToPhotosAlbum({ filePath: dataUrl }).then(function () {
        setStatus("已保存到相册。");
      }, function (err) {
        setStatus("保存失败：" + ((err && err.errMsg) || "未知错误"));
      });
    });
  }

  function copySvg() {
    if (!current) {
      setStatus("先生成二维码再导出。");
      return;
    }
    var svg = QrLite.toSvg(current, { scale: 8, margin: 4 });
    // 平台没有剪贴板 API：把 SVG 放进页面上可选中/长按复制的 <textarea>，
    // 这是容器里唯一可靠的「把文本带出去」的办法。
    if (svgOut) {
      svgOut.value = svg;
      svgOut.hidden = false;
      svgOut.focus();
      if (typeof svgOut.select === "function") svgOut.select();
    }
    setStatus("SVG 已生成（" + svg.length + " 字节），已放到下方文本框，可长按复制。");
  }

  var presetButtons = document.querySelectorAll("[data-preset]");
  for (var i = 0; i < presetButtons.length; i += 1) {
    presetButtons[i].addEventListener("click", function (event) {
      applyPreset(event.currentTarget.getAttribute("data-preset"));
    });
  }
  textEl.addEventListener("input", render);
  ecEl.addEventListener("change", render);
  saveBtn.addEventListener("click", saveToAlbum);
  copySvgBtn.addEventListener("click", copySvg);

  textEl.value = PRESETS.url;
  render();
}());
