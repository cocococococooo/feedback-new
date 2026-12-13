(() => {
  const filterableHeaders = ["用户", "原始评论", "反馈时间", "一级分类", "二级分类", "负责人", "情感", "严重程度", "优先级", "复核", "状态"];
  const quickValueHeaders = new Set(["一级分类", "二级分类", "负责人", "情感", "严重程度", "优先级", "复核", "状态"]);
  window.__feedbackTableColumnFilters = window.__feedbackTableColumnFilters || {};

  let activeMenu = null;

  function pulseSearch() {
    const input = [...document.querySelectorAll('input[placeholder*="搜索"]')]
      .find((item) => item.offsetParent !== null);
    if (!input) return;
    if (input._valueTracker) {
      input._valueTracker.setValue(`${input.value}\u200b`);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    const current = input.value;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(input, `${current} `);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    setter.call(input, current);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function closeMenu() {
    if (!activeMenu) return;
    activeMenu.trigger.setAttribute("aria-expanded", "false");
    activeMenu.menu.remove();
    activeMenu = null;
  }

  function applyFilter(label, value, exact = false, shouldClose = true) {
    const next = { ...window.__feedbackTableColumnFilters };
    const clean = String(value || "").trim();
    if (clean) next[label] = { value: clean, exact };
    else delete next[label];
    window.__feedbackTableColumnFilters = next;

    const pageOne = document.querySelector(".feedback-table-card .ant-pagination-item-1:not(.ant-pagination-item-active) a, .feedback-table-card .ant-pagination-item-1:not(.ant-pagination-item-active) button");
    if (pageOne) pageOne.click();
    pulseSearch();
    if (shouldClose) closeMenu();
    requestAnimationFrame(syncHeaders);
  }

  function getQuickValues(table, header) {
    if (!quickValueHeaders.has(header.textContent.trim())) return [];
    const index = [...header.parentElement.children].indexOf(header);
    const values = [...new Set([...table.querySelectorAll("tbody tr")]
      .map((row) => row.children[index]?.innerText.trim())
      .filter((value) => value && value !== "-")
      .map((value) => value === "+选择状态" ? "未设置" : value))];
    return values.slice(0, 8);
  }

  function openMenu(trigger, label, table, header) {
    if (activeMenu?.trigger === trigger) {
      closeMenu();
      return;
    }
    closeMenu();

    const menu = document.createElement("div");
    menu.className = "feedback-table-filter-popover";
    menu.setAttribute("role", "dialog");
    menu.setAttribute("aria-label", `筛选${label}`);

    const heading = document.createElement("div");
    heading.className = "feedback-table-filter-title";
    heading.textContent = `筛选${label}`;

    const input = document.createElement("input");
    input.type = "search";
    input.className = "feedback-table-filter-input";
    input.placeholder = `搜索${label}`;
    const savedFilter = window.__feedbackTableColumnFilters[label];
    input.value = typeof savedFilter === "string" ? savedFilter : savedFilter?.value || "";
    input.setAttribute("aria-label", `搜索${label}`);

    const quickValues = getQuickValues(table, header);
    let choices;
    if (quickValues.length) {
      const labelEl = document.createElement("div");
      labelEl.className = "feedback-table-filter-caption";
      labelEl.textContent = "当前页常见值";
      choices = document.createElement("div");
      choices.className = "feedback-table-filter-values";
      quickValues.forEach((value) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "feedback-table-filter-value";
        chip.textContent = value;
        chip.addEventListener("click", (event) => {
          event.stopPropagation();
          applyFilter(label, value, true);
        });
        choices.append(chip);
      });
      menu.append(heading, input, labelEl, choices);
    } else {
      const hint = document.createElement("div");
      hint.className = "feedback-table-filter-caption";
      hint.textContent = "输入关键词以匹配此列";
      menu.append(heading, input, hint);
    }

    const actions = document.createElement("div");
    actions.className = "feedback-table-filter-actions";
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "feedback-table-filter-clear";
    clear.textContent = "清除";
    clear.addEventListener("click", (event) => {
      event.stopPropagation();
      applyFilter(label, "");
    });
    const apply = document.createElement("button");
    apply.type = "button";
    apply.className = "feedback-table-filter-apply";
    apply.textContent = "应用筛选";
    apply.addEventListener("click", (event) => {
      event.stopPropagation();
      applyFilter(label, input.value);
    });
    actions.append(clear, apply);
    menu.append(actions);
    menu.addEventListener("click", (event) => event.stopPropagation());
    menu.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        applyFilter(label, input.value);
      }
    });

    document.body.append(menu);
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(288, window.innerWidth - 24);
    menu.style.width = `${width}px`;
    menu.style.left = `${Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12))}px`;
    menu.style.top = `${Math.max(12, Math.min(rect.bottom + 6, window.innerHeight - menu.offsetHeight - 12))}px`;
    trigger.setAttribute("aria-expanded", "true");
    activeMenu = { trigger, menu };
    input.focus();
    input.select();
  }

  function syncHeaders() {
    document.querySelectorAll(".feedback-table-card .feedback-table").forEach((table) => {
      table.querySelectorAll("thead th").forEach((header) => {
        const label = header.innerText.trim().replace(/\s+/g, " ");
        if (!filterableHeaders.includes(label)) return;
        const existing = header.querySelector(".feedback-table-filter-trigger");
        if (existing) {
          existing.classList.toggle("is-active", Boolean(window.__feedbackTableColumnFilters[label]));
          return;
        }
        header.classList.add("feedback-table-filterable-head");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "feedback-table-filter-trigger";
        button.setAttribute("aria-label", `搜索或筛选${label}`);
        button.setAttribute("aria-haspopup", "dialog");
        button.setAttribute("aria-expanded", "false");
        button.title = `搜索或筛选${label}`;
        button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10m-7 6h4"/></svg>';
        if (window.__feedbackTableColumnFilters[label]) button.classList.add("is-active");
        button.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          openMenu(button, label, table, header);
        });
        header.append(button);
      });
    });
  }

  document.addEventListener("pointerdown", (event) => {
    if (activeMenu && !activeMenu.menu.contains(event.target) && !activeMenu.trigger.contains(event.target)) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (button && button.textContent.trim() === "重置") {
      window.__feedbackTableColumnFilters = {};
      setTimeout(syncHeaders, 0);
    }
  });

  const observer = new MutationObserver(syncHeaders);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  syncHeaders();
})();
