// api-playground：逐项演示 window.xhs 能力与降级。
// 每项能力声明：名称、最低客户端版本、所需方法、说明、执行函数。
// 版本不够或方法缺失时按钮禁用并给出原因；调用失败统一展示 errMsg / errCode。

(function () {
  "use strict";

  var platform = null;
  var env = { buildVersion: null, clientVersion: null, windowInfo: null };

  function $(id) { return document.getElementById(id); }

  function setStatus(text, kind) {
    var el = $("status");
    if (!el) return;
    el.textContent = text;
    if (kind) el.setAttribute("data-state", kind);
    else el.removeAttribute("data-state");
  }

  function showOutput(card, value) {
    var out = card.querySelector(".output");
    if (!out) return;
    var text;
    try {
      text = JSON.stringify(value, null, 2);
    } catch (e) {
      text = String(value);
    }
    out.textContent = text;
  }

  function describeError(err) {
    var code = platform.readErrCode(err);
    var msg = platform.readErrMsg(err) || "未知失败";
    return msg + (code === null ? "" : "（errCode " + code + "）");
  }

  // ---- 能力表 ----
  var CAPABILITIES = [
    {
      id: "windowInfo",
      title: "获取窗口信息",
      minVersion: 9490,
      methods: ["getWindowInfo"],
      note: "布局避让的基础：容器尺寸、安全区、顶部按钮/胶囊。9.55+ 胶囊容器返回 menuButtons.capsule。",
      async run() {
        var info = await platform.getMiniToolForClient(this.minVersion, this.methods);
        if (!info) throw new Error("版本或方法不可用");
        return await info.getWindowInfo();
      }
    },
    {
      id: "storage",
      title: "Storage 本地缓存",
      minVersion: 9460,
      methods: ["setStorage", "getStorage", "getStorageInfo"],
      note: "data 必须是 JSON 字符串；key 不存在时 data 为空串，不能直接 JSON.parse 空串。",
      async run() {
        var miniTool = await platform.getMiniToolForClient(this.minVersion, this.methods);
        if (!miniTool) throw new Error("版本或方法不可用");
        await miniTool.setStorage({ key: "playground.probe", data: JSON.stringify({ at: Date.now() }) });
        var got = await miniTool.getStorage({ key: "playground.probe" });
        var info = await miniTool.getStorageInfo();
        await miniTool.removeStorage({ key: "playground.probe" });
        return { readBack: got.data === "" ? "(空)" : got.data.length + " 字节 JSON", storageInfo: info };
      }
    },
    {
      id: "saveImage",
      title: "保存图片到相册",
      minVersion: 9420,
      methods: ["saveImageToPhotosAlbum"],
      note: "filePath 只收 data: base64 或本地路径；必须由用户点击触发，首次会弹相册权限。",
      async run() {
        var miniTool = await platform.getMiniToolForClient(this.minVersion, this.methods);
        if (!miniTool) throw new Error("版本或方法不可用");
        var dataUrl = makeProbeImage();
        return await miniTool.saveImageToPhotosAlbum({ filePath: dataUrl });
      }
    },
    {
      id: "share",
      title: "分享小工具",
      minVersion: 9530,
      methods: ["share"],
      note: "type=card 分享小工具卡片；type=image 需 image_resource。仅全屏容器可用，用户取消也会走成功回调。",
      async run() {
        var miniTool = await platform.getMiniToolForClient(this.minVersion, this.methods);
        if (!miniTool) throw new Error("版本或方法不可用");
        return await miniTool.share({ type: "card" });
      }
    },
    {
      id: "postNote",
      title: "发布笔记",
      minVersion: 9420,
      methods: ["postNote"],
      note: "mediaInfo.image_resources 1–18 张；url 只收 base64 或本地路径。成功只代表打开了发布页。",
      async run() {
        var miniTool = await platform.getMiniToolForClient(this.minVersion, this.methods);
        if (!miniTool) throw new Error("版本或方法不可用");
        return await miniTool.postNote({
          title: "能力试验台",
          content: "来自 api-playground 模板的测试笔记。",
          pageType: "photo_publish",
          mediaInfo: { image_resources: [{ url: makeProbeImage() }] }
        });
      }
    },
    {
      id: "location",
      title: "单次定位",
      minVersion: 9490,
      methods: ["getLocation"],
      note: "地图场景显式传 type=gcj02。字段可能缺失，SDK 不会补 0。",
      async run() {
        var miniTool = await platform.getMiniToolForClient(this.minVersion, this.methods);
        if (!miniTool) throw new Error("版本或方法不可用");
        return await miniTool.getLocation({ type: "gcj02" });
      }
    },
    {
      id: "vibrate",
      title: "短振动",
      minVersion: 9500,
      methods: ["vibrateShort"],
      note: "9.50+ 可用，用于点击触感反馈；异步结果不保证有业务字段。",
      async run() {
        var miniTool = await platform.getMiniToolForClient(this.minVersion, this.methods);
        if (!miniTool) throw new Error("版本或方法不可用");
        return await miniTool.vibrateShort({ type: "light" });
      }
    },
    {
      id: "ai",
      title: "AI 文本生成",
      minVersion: 9420,
      methods: [],
      note: "检查 window.xhs.AI；发布时未勾选「AI 对话」会返回 AI_NOT_ALLOWED。本期只支持非流式整段返回。",
      async run() {
        var ai = window.xhs && window.xhs.AI;
        if (!ai || typeof ai.createModel !== "function") throw new Error("window.xhs.AI 不存在");
        var model = ai.createModel("DeepSeek-V4.1-Flash-1017");
        var result = await model.generateText({
          messages: [
            { role: "system", content: "你是简洁的助手。" },
            { role: "user", content: "用一句话介绍小红书小工具。" }
          ]
        });
        return {
          content: result.choices[0].message.content
        };
      }
    }
  ];

  // 生成一张小尺寸 PNG data URL（用 Canvas，避免网络资源）
  function makeProbeImage() {
    try {
      var canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ff2442";
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = "#fff";
      ctx.font = "16px sans-serif";
      ctx.fillText("test", 12, 38);
      return canvas.toDataURL("image/png");
    } catch (e) {
      // 最小 1×1 PNG
      return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    }
  }

  // ---- 渲染 ----
  function renderCapabilities() {
    var list = $("capabilityList");
    if (!list) return;
    list.textContent = "";

    CAPABILITIES.forEach(function (cap) {
      var card = document.createElement("section");
      card.className = "card";
      card.setAttribute("data-cap", cap.id);

      var head = document.createElement("div");
      head.className = "card-head";
      var title = document.createElement("h2");
      title.textContent = cap.title;
      var badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = "需 9." + String(cap.minVersion).slice(1, 3) + "." + String(cap.minVersion).slice(3);
      head.appendChild(title);
      head.appendChild(badge);

      var desc = document.createElement("p");
      desc.textContent = cap.note;

      var actions = document.createElement("div");
      actions.className = "card-actions";
      var button = document.createElement("button");
      button.className = "run";
      button.type = "button";
      button.textContent = "运行";
      button.setAttribute("data-api", cap.id);
      button.addEventListener("click", function () {
        runCapability(cap, card, button, badge);
      });
      actions.appendChild(button);

      var out = document.createElement("div");
      out.className = "output";
      out.textContent = "未运行";

      card.appendChild(head);
      card.appendChild(desc);
      card.appendChild(actions);
      card.appendChild(out);
      list.appendChild(card);

      evaluateAvailability(cap, button, badge);
    });
  }

  function evaluateAvailability(cap, button, badge) {
    var ready;
    if (cap.methods.length === 0) {
      // AI：只查 window.xhs.AI
      ready = typeof window.xhs !== "undefined" && !!window.xhs && typeof window.xhs.AI === "object" && !!window.xhs.AI;
      if (!ready) {
        button.disabled = true;
        badge.setAttribute("data-state", "off");
        badge.textContent = "无 window.xhs.AI";
        return;
      }
    }

    platform.getMiniToolForClient(cap.minVersion, cap.methods).then(function (miniTool) {
      var hasMethods = cap.methods.length === 0 ? ready : !!miniTool;
      if (hasMethods) {
        button.disabled = false;
        badge.setAttribute("data-state", "ok");
        return;
      }
      button.disabled = true;
      badge.setAttribute("data-state", "off");
      if (env.clientVersion === null) {
        badge.textContent = "版本未知 · 不可用";
      } else if (env.clientVersion < cap.minVersion) {
        badge.textContent = "需 " + formatClient(cap.minVersion) + " · 当前 " + formatClient(env.clientVersion);
      } else if (getMiniToolMissing(cap)) {
        badge.textContent = "方法缺失";
      } else {
        badge.textContent = "不可用";
      }
    });
  }

  function getMiniToolMissing(cap) {
    var miniTool = window.xhs && window.xhs.miniTool;
    if (!miniTool) return true;
    return cap.methods.some(function (name) { return typeof miniTool[name] !== "function"; });
  }

  function formatClient(value) {
    if (value === null) return "未知";
    var text = String(value);
    return text.length >= 4 ? "9." + text.slice(1, 3) + "." + text.slice(3) : String(value);
  }

  function runCapability(cap, card, button, badge) {
    button.disabled = true;
    setStatus("正在运行：" + cap.title + "…");
    Promise.resolve()
      .then(function () { return cap.run(); })
      .then(function (result) {
        showOutput(card, result === undefined ? "(无返回值)" : result);
        setStatus(cap.title + " 调用成功", "ok");
        badge.setAttribute("data-state", "ok");
      }, function (err) {
        showOutput(card, { error: describeError(err) });
        setStatus(cap.title + " 调用失败：" + describeError(err), "error");
        badge.setAttribute("data-state", "off");
      })
      .then(function () {
        // 运行结束后按真实可用性恢复按钮
        evaluateAvailability(cap, button, badge);
      });
  }

  function renderEnv() {
    var clientEl = $("envClient");
    var windowEl = $("envWindow");
    var safeEl = $("envSafe");

    if (clientEl) {
      if (env.clientVersion === null) {
        clientEl.textContent = "客户端版本：未知";
        clientEl.setAttribute("data-state", "error");
      } else {
        clientEl.textContent = "客户端版本：" + formatClient(env.clientVersion);
        clientEl.setAttribute("data-state", "ok");
      }
    }
    if (windowEl && env.windowInfo) {
      windowEl.textContent = "窗口：" + Math.round(env.windowInfo.windowWidth) + "×" + Math.round(env.windowInfo.windowHeight);
      windowEl.setAttribute("data-state", "ok");
    } else if (windowEl) {
      windowEl.textContent = "窗口：不可用（需 9.49+）";
      windowEl.setAttribute("data-state", "error");
    }
    if (safeEl) {
      if (env.windowInfo && env.windowInfo.safeArea) {
        safeEl.textContent = "安全区 top " + Math.round(env.windowInfo.safeArea.top) + " / bottom " + Math.round(env.windowInfo.safeArea.bottom);
        safeEl.setAttribute("data-state", "ok");
      } else {
        safeEl.textContent = "安全区：回退 env()";
      }
    }
  }

  function boot() {
    platform = window.XhsPlatform || null;
    if (!platform) {
      setStatus("平台守卫脚本未加载", "error");
      renderCapabilities();
      renderEnv();
      return;
    }

    renderCapabilities();
    renderEnv();

    platform.getBuildVersion().then(function (buildVersion) {
      env.buildVersion = buildVersion;
      env.clientVersion = platform.getClientVersion(buildVersion);
      renderEnv();
      // 版本确定后重新评估每张卡
      var list = $("capabilityList");
      if (!list) return;
      var buttons = {};
      var badges = {};
      var cards = {};
      Array.prototype.forEach.call(list.children || [], function (card) {
        var capId = card.getAttribute("data-cap");
        cards[capId] = card;
        buttons[capId] = card.querySelector(".run");
        badges[capId] = card.querySelector(".badge");
      });
      CAPABILITIES.forEach(function (cap) {
        if (buttons[cap.id]) evaluateAvailability(cap, buttons[cap.id], badges[cap.id]);
      });
    });

    platform.applySafeArea().then(function (info) {
      if (info) {
        env.windowInfo = info;
        renderEnv();
      }
    }).catch(function () {});
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
