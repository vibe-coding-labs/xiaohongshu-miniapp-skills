// 记账 demo：平台 Storage 持久化 + chart-mini 分类占比柱状图 + 日切重置。
// 演示点：Storage 读写封装、图表库、日期库（当天判断）、删除/清空动作。
(function () {
  "use strict";

  var STORAGE_DAY_KEY = "demos/spend-track/day";
  var STORAGE_ITEMS_KEY = "demos/spend-track/items";
  var CATEGORIES = ["餐饮", "交通", "购物", "娱乐", "其它"];
  var COLORS = ["#ff4d3f", "#ff9b3d", "#ffd23d", "#3db2d9", "#8a6cf0"];

  var amountEl = document.getElementById("amount");
  var categoryEl = document.getElementById("category");
  var noteEl = document.getElementById("note");
  var addBtn = document.getElementById("addBtn");
  var clearBtn = document.getElementById("clearBtn");
  var listEl = document.getElementById("list");
  var chartCtx = document.getElementById("chart").getContext("2d");
  var sumAllEl = document.getElementById("sumAll");
  var sumCountEl = document.getElementById("sumCount");
  var sumTopEl = document.getElementById("sumTop");
  var statusEl = document.getElementById("status");

  var items = [];
  var loaded = false;

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function today() {
    return DateLite.format(new Date(), "YYYY-MM-DD");
  }

  function money(value) {
    return (Math.round(Number(value) * 100) / 100).toFixed(2);
  }

  function itemTotal(item) {
    return typeof item === "number" ? item : Number(item.amount) || 0;
  }

  function normalize(raw) {
    if (!Array.isArray(raw)) return [];
    var out = [];
    for (var i = 0; i < raw.length; i += 1) {
      var one = raw[i];
      if (typeof one === "number") out.push({ amount: one, category: "其它", note: "", at: "" });
      else if (one && typeof one === "object") out.push({
        amount: Number(one.amount) || 0,
        category: one.category || "其它",
        note: one.note || "",
        at: one.at || ""
      });
    }
    return out;
  }

  function render() {
    var total = 0;
    var top = 0;
    for (var i = 0; i < items.length; i += 1) {
      var value = itemTotal(items[i]);
      total += value;
      if (value > top) top = value;
    }
    sumAllEl.textContent = money(total);
    sumCountEl.textContent = String(items.length);
    sumTopEl.textContent = items.length ? money(top) : "—";

    // 列表
    listEl.textContent = "";
    for (var j = 0; j < items.length; j += 1) {
      listEl.appendChild(rowFor(items[j], j));
    }

    // 分类柱状图
    var byCategory = {};
    for (var k = 0; k < CATEGORIES.length; k += 1) byCategory[CATEGORIES[k]] = 0;
    for (var n = 0; n < items.length; n += 1) {
      var cat = items[n].category;
      if (!Object.prototype.hasOwnProperty.call(byCategory, cat)) byCategory[cat] = 0;
      byCategory[cat] += itemTotal(items[n]);
    }
    var palette = [];
    for (var c = 0; c < CATEGORIES.length; c += 1) palette.push(COLORS[c % COLORS.length]);
    ChartMini.bar(chartCtx, {
      data: CATEGORIES.map(function (name) { return byCategory[name]; }),
      labels: CATEGORIES,
      width: 640,
      height: 300,
      padding: 44,
      fontSize: 20,
      palette: palette,
      background: "#ffffff"
    });
  }

  function rowFor(item, index) {
    var li = document.createElement("li");
    var cat = document.createElement("span");
    cat.className = "cat";
    cat.textContent = item.category + (item.note ? " · " + item.note : "");
    var amt = document.createElement("span");
    amt.className = "amt";
    amt.textContent = money(itemTotal(item));
    var remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "删除";
    remove.addEventListener("click", function () { removeAt(index); });
    li.appendChild(amt);
    li.appendChild(cat);
    li.appendChild(remove);
    return li;
  }

  function removeAt(index) {
    items.splice(index, 1);
    render();
    persist("已删除一条记录");
  }

  function persist(message) {
    return StorageLite.set(STORAGE_ITEMS_KEY, items).then(function (r) {
      if (r.ok) setStatus(message + "，已写入小工具 Storage（" + items.length + " 条）。");
      else setStatus(message + "（仅本次会话）：" + r.message);
    });
  }

  function add() {
    var value = Number(amountEl.value);
    if (!isFinite(value) || value <= 0) {
      setStatus("金额需要是大于 0 的数字。");
      return;
    }
    if (value > 99999) {
      setStatus("单笔金额过大（上限 99999 元），请检查输入。");
      return;
    }
    items.push({
      amount: Math.round(value * 100) / 100,
      category: categoryEl.value,
      note: String(noteEl.value || "").trim(),
      at: DateLite.format(new Date(), "HH:mm")
    });
    amountEl.value = "";
    noteEl.value = "";
    render();
    persist("已记一笔");
  }

  function clear() {
    if (!items.length) {
      setStatus("今天还没有记录。");
      return;
    }
    items = [];
    render();
    StorageLite.remove(STORAGE_ITEMS_KEY).then(function (ok) {
      setStatus(ok ? "已清空今日记录。" : "已清空（仅本次会话）。");
    });
  }

  /** 首次加载：校验「记录所属日期」，跨天自动开新账本。 */
  function boot() {
    addBtn.disabled = true;
    StorageLite.get(STORAGE_ITEMS_KEY, []).then(function (res) {
      items = normalize(res.value);
      return StorageLite.get(STORAGE_DAY_KEY, "").then(function (dayRes) {
        var day = String(dayRes.value || "");
        if (day && day !== today()) {
          items = [];
          return StorageLite.set(STORAGE_DAY_KEY, today()).then(function () {
            return StorageLite.set(STORAGE_ITEMS_KEY, []);
          }).then(function () {
            loaded = true;
            addBtn.disabled = false;
            render();
            setStatus("新的一天，已经开始新的账本。");
          });
        }
        if (!day) return StorageLite.set(STORAGE_DAY_KEY, today()).then(function () {});
        return null;
      });
    }).then(function () {
      if (loaded) return;
      loaded = true;
      addBtn.disabled = false;
      render();
      setStatus("已加载 " + items.length + " 条记录。");
    }).catch(function (error) {
      loaded = true;
      addBtn.disabled = false;
      render();
      setStatus("加载失败：" + ((error && error.message) || error));
    });
  }

  addBtn.addEventListener("click", add);
  clearBtn.addEventListener("click", clear);
  amountEl.addEventListener("keydown", function (event) {
    if (event.key === "Enter") add();
  });
  boot();
}());
