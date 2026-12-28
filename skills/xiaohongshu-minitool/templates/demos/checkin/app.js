// 打卡（场景 checkin）：由 new-demo.mjs 生成。
// 生成器会把 xhs-minitool/checkin 替换为项目专属的存储命名空间。
// 打卡：一天只能打一次，连续天数用 DateLite.dayDiff 判断，记录存进平台 Storage。
(function () {
  "use strict";

  var PLATFORM = window.XhsPlatform;
  var MIN_CLIENT = 9460;
  var STORAGE_METHODS = ["setStorage", "getStorage"];
  var STORAGE_KEY = "xhs-minitool/checkin/checkin";

  var streakEl = document.getElementById("streak");
  var todayEl = document.getElementById("today");
  var historyEl = document.getElementById("history");
  var metaEl = document.getElementById("meta");
  var mainBtn = document.getElementById("mainBtn");
  var resetBtn = document.getElementById("resetBtn");

  var dates = [];
  var checking = false;

  function setMeta(text) {
    metaEl.textContent = text;
  }

  function todayKey() {
    return window.DateLite ? window.DateLite.format(new Date(), "YYYY-MM-DD") : isoToday();
  }

  function isoToday() {
    var d = new Date();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" + m : m) + "-" + (day < 10 ? "0" + day : day);
  }

  function daysBetween(a, b) {
    if (window.DateLite && typeof window.DateLite.dayDiff === "function") {
      return window.DateLite.dayDiff(a, b);
    }
    return Math.round((new Date(a) - new Date(b)) / 86400e3);
  }

  function computeStreak() {
    if (!dates.length) return 0;
    var sorted = dates.slice().sort();
    var last = sorted[sorted.length - 1];
    if (daysBetween(todayKey(), last) > 1) return 0;
    var streak = 1;
    for (var i = sorted.length - 1; i > 0; i -= 1) {
      if (daysBetween(sorted[i], sorted[i - 1]) === 1) streak += 1;
      else break;
    }
    return streak;
  }

  function render() {
    var hasToday = dates.indexOf(todayKey()) !== -1;
    var streak = computeStreak();
    streakEl.textContent = String(streak);
    todayEl.textContent = hasToday ? "今天已打卡 ✓" : (streak > 0 ? "今天还没打卡，别断连" : "今天还没打卡");
    mainBtn.disabled = hasToday || checking;
    mainBtn.textContent = hasToday ? "今天打过了" : "今日打卡";
    var last = dates.slice().sort().slice(-7).reverse();
    historyEl.textContent = last.length ? "最近打卡：" + last.join(" · ") : "暂无记录";
  }

  function platformStorage() {
    if (!PLATFORM || typeof PLATFORM.getMiniToolForClient !== "function") return Promise.resolve(null);
    return PLATFORM.getMiniToolForClient(MIN_CLIENT, STORAGE_METHODS);
  }

  function save() {
    return platformStorage().then(function (miniTool) {
      if (!miniTool) {
        return "当前客户端不支持平台 Storage，打卡记录仅本次会话内有效";
      }
      return miniTool.setStorage({ key: STORAGE_KEY, data: JSON.stringify(dates) }).then(function () {
        return "打卡记录已保存到平台 Storage";
      }, function (err) {
        return "保存失败，记录仅本次会话内有效（" + (err && err.errMsg ? err.errMsg : "未知错误") + "）";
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
      dates = list.filter(function (item) { return typeof item === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item); });
      render();
      if (dates.length) setMeta("已从平台 Storage 恢复 " + dates.length + " 条记录");
    });
  }

  mainBtn.addEventListener("click", function () {
    if (dates.indexOf(todayKey()) !== -1) {
      setMeta("今天已经打过卡了");
      return;
    }
    checking = true;
    dates.push(todayKey());
    render();
    save().then(function () {
      checking = false;
      render();
    }, function () {
      // save 内部已处理失败，这里只保证按钮解冻
      checking = false;
      render();
    });
    if (PLATFORM && typeof PLATFORM.getMiniToolForClient === "function") {
      PLATFORM.getMiniToolForClient(9500, ["vibrateShort"]).then(function (miniTool) {
        if (miniTool) miniTool.vibrateShort();
      });
    }
  });

  resetBtn.addEventListener("click", function () {
    dates = [];
    render();
    save().then(function () {
      setMeta("已清空全部打卡记录");
    });
  });

  render();
  load();
}());
