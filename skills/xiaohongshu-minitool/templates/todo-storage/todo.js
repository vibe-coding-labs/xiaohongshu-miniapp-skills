// todo-storage：用容器 Storage 持久化待办列表。
// 关键点都在官方的 Storage 规范里：
//   - 只读写 window.xhs.miniTool Storage；版本未知/方法缺失/失败一律不碰浏览器存储；
//   - data 必须是 JSON 字符串；读回空串或 null 按「没有数据」处理；
//   - 写入失败保留当前输入并提示未保存，不能假装成功。

(function () {
  "use strict";

  var MIN_STORAGE_CLIENT = 9460; // 9.46.0
  var STORAGE_KEY = "todos.v1";
  var platform = null;
  var state = { todos: [], loaded: false };

  function $(id) { return document.getElementById(id); }

  function setStatus(text, kind) {
    var el = $("status");
    if (!el) return;
    el.textContent = text;
    if (kind) el.setAttribute("data-state", kind);
    else el.removeAttribute("data-state");
  }

  function getStorageTool() {
    return platform.getMiniToolForClient(MIN_STORAGE_CLIENT, [
      "setStorage", "getStorage", "getStorageInfo", "removeStorage", "clearStorage"
    ]);
  }

  // ---- 数据 ----
  function normalizeTodo(raw) {
    if (!raw || typeof raw.text !== "string") return null;
    return {
      id: typeof raw.id === "string" ? raw.id : createId(),
      text: raw.text.slice(0, 60),
      done: !!raw.done
    };
  }

  function createId() {
    return "t" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  }

  function saveTodos() {
    return getStorageTool().then(function (miniTool) {
      if (!miniTool) {
        setStatus("当前版本不支持本地保存（需客户端 9.46+），改动不会持久化", "error");
        return false;
      }
      var payload;
      try {
        payload = JSON.stringify(state.todos);
      } catch (e) {
        setStatus("数据序列化失败，改动未保存", "error");
        return false;
      }
      return miniTool.setStorage({ key: STORAGE_KEY, data: payload }).then(function (res) {
        if (res && res.errMsg === "setStorage:ok") {
          setStatus("已保存", "ok");
          refreshStorageInfo();
          return true;
        }
        setStatus("保存未确认，请重试", "error");
        return false;
      }, function (err) {
        var code = platform.readErrCode(err);
        setStatus("保存失败" + (code === null ? "" : "（" + code + "）") + "，改动仅在本次打开期间有效", "error");
        return false;
      });
    });
  }

  function loadTodos() {
    return getStorageTool().then(function (miniTool) {
      if (!miniTool) {
        state.loaded = true;
        setStatus("当前版本不支持本地保存（需客户端 9.46+），列表不会持久化", "error");
        render();
        return;
      }
      return miniTool.getStorage({ key: STORAGE_KEY }).then(function (res) {
        var raw = res && res.data;
        if (raw === null || raw === undefined || raw === "") {
          state.todos = [];
          state.loaded = true;
          render();
          return;
        }
        var parsed;
        try {
          parsed = JSON.parse(raw);
        } catch (e) {
          setStatus("历史数据解析失败，已保留原数据未覆盖", "error");
          state.loaded = true;
          render();
          return;
        }
        state.todos = Array.isArray(parsed) ? parsed.map(normalizeTodo).filter(Boolean) : [];
        state.loaded = true;
        render();
      }, function (err) {
        // 读取失败 ≠ 没有数据：保留当前状态，提示读取失败，不用默认值覆盖
        state.loaded = true;
        var code = platform.readErrCode(err);
        setStatus("读取失败" + (code === null ? "" : "（" + code + "）") + "，本次仅显示新内容", "error");
        render();
      });
    }).then(refreshStorageInfo);
  }

  function refreshStorageInfo() {
    var el = $("storageInfo");
    return getStorageTool().then(function (miniTool) {
      if (!miniTool) {
        if (el) el.textContent = "存储不可用";
        return;
      }
      return miniTool.getStorageInfo().then(function (info) {
        if (!el) return;
        var used = Math.round(((info.usedBytes || 0) / 1024) * 10) / 10;
        var limit = Math.round(((info.limitBytes || 0) / 1024 / 1024) * 10) / 10;
        el.textContent = used + " KB / " + limit + " MB · " + (info.keys || []).length + " 个 key";
      }, function () {
        if (el) el.textContent = "";
      });
    });
  }

  // ---- 渲染 ----
  function render() {
    var list = $("list");
    var empty = $("empty");
    if (!list) return;
    list.textContent = "";
    var hasItems = state.todos.length > 0;
    if (empty) empty.hidden = hasItems;

    state.todos.forEach(function (todo) {
      var li = document.createElement("li");
      li.setAttribute("data-done", todo.done ? "true" : "false");

      var check = document.createElement("button");
      check.className = "check";
      check.type = "button";
      check.setAttribute("aria-label", (todo.done ? "标记未完成：" : "标记完成：") + todo.text);
      check.addEventListener("click", function () { toggleTodo(todo.id); });

      var text = document.createElement("span");
      text.className = "text";
      text.textContent = todo.text;

      var del = document.createElement("button");
      del.className = "del";
      del.type = "button";
      del.textContent = "删除";
      del.setAttribute("aria-label", "删除：" + todo.text);
      del.addEventListener("click", function () { removeTodo(todo.id); });

      li.appendChild(check);
      li.appendChild(text);
      li.appendChild(del);
      list.appendChild(li);
    });
  }

  // ---- 动作 ----
  function addTodo() {
    var input = $("input");
    if (!input) return;
    var text = input.value.trim();
    if (!text) {
      setStatus("先写点内容再添加", "error");
      return;
    }
    state.todos.unshift({ id: createId(), text: text.slice(0, 60), done: false });
    input.value = "";
    render();
    // 先渲染再保存：保存失败时条目仍在界面上，只是提示「仅本次有效」
    saveTodos();
  }

  function toggleTodo(id) {
    state.todos = state.todos.map(function (todo) {
      return todo.id === id ? { id: todo.id, text: todo.text, done: !todo.done } : todo;
    });
    render();
    saveTodos();
  }

  function removeTodo(id) {
    state.todos = state.todos.filter(function (todo) { return todo.id !== id; });
    render();
    saveTodos();
  }

  function clearAll() {
    if (state.todos.length === 0) {
      setStatus("列表已经是空的");
      return;
    }
    var confirmed = typeof window.confirm === "function" ? window.confirm("清空全部待办？此操作不可撤销。") : true;
    if (!confirmed) return;
    state.todos = [];
    render();
    // 清业务数据也用 removeStorage；不要 clearStorage 把未来别的 key 一起清掉
    getStorageTool().then(function (miniTool) {
      if (!miniTool) {
        setStatus("当前版本不支持本地保存，本次仅清空界面", "error");
        return;
      }
      return miniTool.removeStorage({ key: STORAGE_KEY }).then(function () {
        setStatus("已清空", "ok");
        refreshStorageInfo();
      }, function (err) {
        var code = platform.readErrCode(err);
        setStatus("清空失败" + (code === null ? "" : "（" + code + "）"), "error");
      });
    });
  }

  function boot() {
    platform = window.XhsPlatform || null;
    if (!platform) {
      setStatus("平台守卫脚本未加载", "error");
      render();
      return;
    }
    var addButton = $("addButton");
    if (addButton) addButton.addEventListener("click", addTodo);
    var clearButton = $("clearButton");
    if (clearButton) clearButton.addEventListener("click", clearAll);
    var input = $("input");
    if (input) {
      input.addEventListener("keydown", function (event) {
        if (event.key === "Enter") addTodo();
      });
    }
    render();
    loadTodos();
    platform.applySafeArea().catch(function () {});
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
