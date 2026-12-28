// 投票器（场景 poll）：由 new-demo.mjs 生成。
// 生成器会把 xhs-minitool/poll 替换为项目专属的存储命名空间。
// 投票器：点选项选中，点主按钮记一票，票数存进平台 Storage。
// 降级说明：低版本/无平台时票数仅本次会话有效，绝不回退浏览器存储。
(function () {
  "use strict";

  var PLATFORM = window.XhsPlatform;
  var MIN_CLIENT = 9460;
  var STORAGE_METHODS = ["setStorage", "getStorage"];
  var STORAGE_KEY = "xhs-minitool/poll/poll";
  var LABELS = ["选项 A", "选项 B", "选项 C"];

  var optionsEl = document.getElementById("options");
  var mainBtn = document.getElementById("mainBtn");
  var resetBtn = document.getElementById("resetBtn");
  var metaEl = document.getElementById("meta");
  var LABELS = ["选项 A", "选项 B", "选项 C"];
  var buttons = [
    document.getElementById("optA"),
    document.getElementById("optB"),
    document.getElementById("optC")
  ];
  var tallyEls = [
    document.getElementById("tallyA"),
    document.getElementById("tallyB"),
    document.getElementById("tallyC")
  ];

  var votes = [0, 0, 0];
  var selected = -1;
  var persisted = false;

  function setMeta(text) {
    metaEl.textContent = text;
  }

  function render() {
    for (var i = 0; i < votes.length; i += 1) {
      tallyEls[i].textContent = votes[i] + " 票";
      buttons[i].classList.remove("selected");
    }
    if (selected >= 0) buttons[selected].classList.add("selected");
    mainBtn.textContent = selected >= 0 ? "投给 " + LABELS[selected] : "先选一个选项";
  }

  function platformStorage() {
    if (!PLATFORM || typeof PLATFORM.getMiniToolForClient !== "function") return Promise.resolve(null);
    return PLATFORM.getMiniToolForClient(MIN_CLIENT, STORAGE_METHODS);
  }

  function save() {
    return platformStorage().then(function (miniTool) {
      if (!miniTool) {
        persisted = false;
        return "当前客户端不支持平台 Storage，票数仅本次会话内有效";
      }
      return miniTool.setStorage({ key: STORAGE_KEY, data: JSON.stringify(votes) }).then(function () {
        persisted = true;
        return "票数已保存到平台 Storage";
      }, function (err) {
        persisted = false;
        return "保存失败，仅本次会话内有效（" + (err && err.errMsg ? err.errMsg : "未知错误") + "）";
      });
    });
  }

  function normalize(raw) {
    var out = [0, 0, 0];
    if (!raw) return out;
    var list = [];
    try {
      list = JSON.parse(raw);
    } catch (e) {
      return out;
    }
    if (!Array.isArray(list)) return out;
    for (var i = 0; i < out.length; i += 1) {
      var n = Number(list[i]);
      out[i] = isFinite(n) && n > 0 ? Math.floor(n) : 0;
    }
    return out;
  }

  function load() {
    return platformStorage().then(function (miniTool) {
      if (!miniTool) return null;
      return miniTool.getStorage({ key: STORAGE_KEY }).then(function (res) {
        return res && res.data ? res.data : null;
      }, function () {
        return null;
      });
    }).then(function (raw) {
      votes = normalize(raw);
    });
  }

  function vibrate() {
    if (PLATFORM && typeof PLATFORM.getMiniToolForClient === "function") {
      PLATFORM.getMiniToolForClient(9500, ["vibrateShort"]).then(function (miniTool) {
        if (miniTool) miniTool.vibrateShort();
      });
    }
  }

  function select(idx) {
    selected = idx;
    render();
    setMeta("已选中 " + LABELS[selected] + "，点主按钮记一票");
  }

  optionsEl.addEventListener("click", function (event) {
    var target = event.target;
    var raw = target && target.getAttribute ? target.getAttribute("data-idx") : null;
    if (raw === null) return;
    select(Number(raw));
  });
  for (var b = 0; b < buttons.length; b += 1) {
    (function (idx) {
      buttons[idx].addEventListener("click", function () {
        select(idx);
      });
    }(b));
  }

  mainBtn.addEventListener("click", function () {
    if (selected < 0) {
      setMeta("先点一个选项再投票");
      return;
    }
    votes[selected] += 1;
    render();
    vibrate();
    save().then(setMeta);
  });

  resetBtn.addEventListener("click", function () {
    votes = [0, 0, 0];
    selected = -1;
    render();
    save().then(setMeta);
  });

  render();
  load().then(function () {
    render();
    var total = votes[0] + votes[1] + votes[2];
    if (total > 0) setMeta("已从平台 Storage 恢复 " + total + " 票");
  });
}());
