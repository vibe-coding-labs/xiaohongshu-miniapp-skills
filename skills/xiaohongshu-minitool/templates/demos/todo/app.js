// 待办清单（场景 todo）：由 new-demo.mjs 生成。
// 生成器会把 xhs-minitool/todo 替换为项目专属的存储命名空间。
// 待办清单：添加 / 勾选完成 / 清空，全部存进平台 Storage。
(function () {
  "use strict";

  var PLATFORM = window.XhsPlatform;
  var MIN_CLIENT = 9460;
  var STORAGE_METHODS = ["setStorage", "getStorage"];
  var STORAGE_KEY = "xhs-minitool/todo/todo";

  var textInput = document.getElementById("textInput");
  var mainBtn = document.getElementById("mainBtn");
  var resetBtn = document.getElementById("resetBtn");
  var listEl = document.getElementById("list");
  var metaEl = document.getElementById("meta");

  var items = [];
  var seq = 0;

  function setMeta(text) {
    metaEl.textContent = text;
  }

  function platformStorage() {
    if (!PLATFORM || typeof PLATFORM.getMiniToolForClient !== "function") return Promise.resolve(null);
    return PLATFORM.getMiniToolForClient(MIN_CLIENT, STORAGE_METHODS);
  }

  function save() {
    return platformStorage().then(function (miniTool) {
      if (!miniTool) {
        return "当前客户端不支持平台 Storage，清单仅本次会话内有效";
      }
      return miniTool.setStorage({ key: STORAGE_KEY, data: JSON.stringify(items) }).then(function () {
        return "清单已保存到平台 Storage";
      }, function (err) {
        return "保存失败，清单仅本次会话内有效（" + (err && err.errMsg ? err.errMsg : "未知错误") + "）";
      });
    }).then(setMeta);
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
      if (!raw) return;
      var list = [];
      try {
        list = JSON.parse(raw);
      } catch (e) {
        return;
      }
      if (!Array.isArray(list)) return;
      items = list.filter(function (one) {
        return one && typeof one.text === "string" && one.text.trim();
      }).map(function (one) {
        seq += 1;
        return { id: seq, text: String(one.text), done: !!one.done };
      });
      render();
      if (items.length) setMeta("已从平台 Storage 恢复 " + items.length + " 条待办");
    });
  }

  function render() {
    listEl.innerHTML = "";
    for (var i = 0; i < items.length; i += 1) {
      (function (item, index) {
        var li = document.createElement("li");
        li.className = item.done ? "done" : "";
        var check = document.createElement("span");
        check.className = "check" + (item.done ? " on" : "");
        check.setAttribute("data-index", String(index));
        var text = document.createElement("span");
        text.className = "text";
        text.textContent = item.text;
        li.appendChild(check);
        li.appendChild(text);
        listEl.appendChild(li);
      }(items[i], i));
    }
    var left = 0;
    for (var j = 0; j < items.length; j += 1) if (!items[j].done) left += 1;
    mainBtn.textContent = items.length ? "添加待办（还剩 " + left + " 项）" : "添加待办";
  }

  function add() {
    var value = String(textInput.value || "").trim();
    if (!value) {
      setMeta("先输入一条待办");
      return;
    }
    if (items.length >= 50) {
      setMeta("最多 50 条，先清掉一些");
      return;
    }
    seq += 1;
    items.push({ id: seq, text: value, done: false });
    textInput.value = "";
    render();
    save();
  }

  mainBtn.addEventListener("click", add);
  textInput.addEventListener("keydown", function (event) {
    if (event && event.key === "Enter") add();
  });
  listEl.addEventListener("click", function (event) {
    var target = event.target;
    var raw = target && target.getAttribute ? target.getAttribute("data-index") : null;
    if (raw === null) return;
    var index = Number(raw);
    if (!items[index]) return;
    items[index].done = !items[index].done;
    render();
    save();
    if (PLATFORM && typeof PLATFORM.getMiniToolForClient === "function") {
      PLATFORM.getMiniToolForClient(9500, ["vibrateShort"]).then(function (miniTool) {
        if (miniTool) miniTool.vibrateShort();
      });
    }
  });
  resetBtn.addEventListener("click", function () {
    items = [];
    render();
    save();
  });

  render();
  load();
}());
