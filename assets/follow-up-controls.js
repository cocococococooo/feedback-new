const STORAGE_KEY = "feedback-insight-followups-v1";
function readFollowUps() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

const shellFilters = new WeakMap();
const filterRefreshQueue = new WeakSet();
const cardBodyHeights = new WeakMap();

function getFilterState(shell) {
  if (!shellFilters.has(shell)) shellFilters.set(shell, { type: "all", owner: "" });
  return shellFilters.get(shell);
}

function currentUserName() {
  const avatar = document.querySelector("aside .ant-avatar-image");
  return avatar?.nextElementSibling?.querySelector("span")?.textContent.trim() || "";
}

function isSamePerson(a, b) {
  if (!a || !b) return false;
  return a === b || a.startsWith(b) || b.startsWith(a);
}

function frequentFeedbackCard(shell) {
  return [...shell.querySelectorAll(".ant-card")].find(
    (card) => card.querySelector(".ant-card-head-title")?.textContent.trim() === "高频反馈点",
  );
}

function ensureFilterBar(card, shell, userName) {
  const signature = userName ? "me" : "";
  const headWrapper = card.querySelector(".ant-card-head-wrapper");
  let bar = card.querySelector(".followup-filter-bar");
  if (bar && bar.dataset.signature === signature) {
    if (headWrapper && bar.parentElement !== headWrapper) headWrapper.append(bar);
    return bar;
  }
  bar?.remove();

  bar = document.createElement("div");
  bar.className = "followup-filter-bar";
  bar.dataset.signature = signature;

  const addChip = (text, filter) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "followup-filter-chip";
    chip.dataset.filter = filter;
    chip.setAttribute("aria-pressed", "false");
    const textNode = document.createElement("span");
    textNode.textContent = text;
    const count = document.createElement("span");
    count.className = "followup-filter-count";
    count.textContent = "0";
    chip.append(textNode, count);
    bar.append(chip);
    return chip;
  };

  addChip("全部", "all");
  if (userName) addChip("我负责的", "me");

  bar.addEventListener("click", (event) => {
    const chip = event.target.closest(".followup-filter-chip");
    if (!chip || !bar.contains(chip)) return;
    const state = getFilterState(shell);
    const filter = chip.dataset.filter;
    if (filter === "me" || filter === "all") {
      state.type = filter;
      state.owner = "";
    }
    updateActiveFilterChips(bar, state);
    refreshShellFilters(shell);
  });

  if (headWrapper) headWrapper.append(bar);
  else {
    const body = card.querySelector(".ant-card-body");
    if (body) card.insertBefore(bar, body);
    else card.append(bar);
  }
  return bar;
}

function updateActiveFilterChips(bar, state) {
  const active = state.type;
  bar.querySelectorAll(".followup-filter-chip").forEach((chip) => {
    const isActive = chip.dataset.filter === active;
    if (chip.classList.contains("is-active") !== isActive) chip.classList.toggle("is-active", isActive);
    const pressed = String(isActive);
    if (chip.getAttribute("aria-pressed") !== pressed) chip.setAttribute("aria-pressed", pressed);
  });
}

function rowMatchesFilter(state, owners, userName) {
  if (state.type === "me") return owners.some((owner) => isSamePerson(owner, userName));
  return true;
}

function refreshShellFilters(shell) {
  if (!shell) return;
  const card = frequentFeedbackCard(shell);
  if (!card) return;
  const rows = [...card.querySelectorAll(".ant-card-body > .ff-row")];
  const userName = currentUserName();
  const state = getFilterState(shell);
  const body = card.querySelector(".ant-card-body");

  if (body && state.type === "all") {
    body.classList.remove("is-filter-empty");
    body.style.minHeight = "";
  }

  let mine = 0;
  const rowData = rows.map((row) => {
    const controls = row.nextElementSibling?.classList.contains("followup-controls")
      ? row.nextElementSibling
      : null;
    const owners = controls
      ? [...controls.querySelectorAll(".followup-owner-tag-label")].map((tag) => tag.textContent.trim()).filter(Boolean)
      : [];
    if (owners.some((owner) => isSamePerson(owner, userName))) mine += 1;
    return { row, controls, owners };
  });

  const bar = ensureFilterBar(card, shell, userName);

  bar.querySelectorAll(".followup-filter-chip").forEach((chip) => {
    const count = chip.dataset.filter === "me" ? mine : rows.length;
    const countEl = chip.querySelector(".followup-filter-count");
    const next = String(count);
    if (countEl && countEl.textContent !== next) countEl.textContent = next;
  });

  updateActiveFilterChips(bar, state);

  let visible = 0;
  rowData.forEach(({ row, controls, owners }) => {
    const match = rowMatchesFilter(state, owners, userName);
    if (match) visible += 1;
    const display = match ? "" : "none";
    if (row.style.display !== display) row.style.display = display;
    if (controls && controls.style.display !== display) controls.style.display = display;
  });

  if (body) {
    let empty = body.querySelector(":scope > .followup-filter-empty");
    const isEmpty = state.type === "me" && visible === 0;
    if (isEmpty) {
      if (!empty) {
        empty = document.createElement("div");
        empty.className = "followup-filter-empty";
        body.append(empty);
      }
      const emptyText = "暂无我负责的反馈";
      if (empty.textContent !== emptyText) empty.textContent = emptyText;
      const fixedHeight = cardBodyHeights.get(card);
      body.style.minHeight = fixedHeight ? `${fixedHeight}px` : "";
      body.classList.add("is-filter-empty");
    } else {
      empty?.remove();
      body.style.minHeight = "";
      body.classList.remove("is-filter-empty");
    }
    if (state.type === "all") cardBodyHeights.set(card, body.offsetHeight);
  }
}

function scheduleFilterRefresh(shell) {
  if (!shell || filterRefreshQueue.has(shell)) return;
  filterRefreshQueue.add(shell);
  queueMicrotask(() => {
    filterRefreshQueue.delete(shell);
    refreshShellFilters(shell);
  });
}

function issueText(row) {
  const copy = row.cloneNode(true);
  copy.querySelectorAll("button, .ff-count, .followup-controls").forEach((node) => node.remove());
  return copy.textContent.replace(/\s+/g, " ").trim();
}

function enhanceIssue(row, sectionTitle, week, category) {
  const text = issueText(row);
  if (!text) return;

  const key = JSON.stringify([week, category, sectionTitle, text]);
  const existingControls = row.nextElementSibling?.classList.contains("followup-controls")
    ? row.nextElementSibling
    : null;
  const existingChecks = row.querySelectorAll(":scope > .followup-check");
  if (existingControls?.dataset.followupKey === key && existingChecks.length === 1) return;
  existingControls?.remove();
  existingChecks.forEach((node) => node.remove());

  const saved = readFollowUps()[key] || {};
  const controls = document.createElement("div");
  controls.className = "followup-controls";
  if (row.classList.contains("ff-row")) controls.classList.add("is-frequent-feedback");
  controls.dataset.followupKey = key;

  const rosterLabel = shellOwnerLabel(row);
  const roster = rosterLabel
    ? rosterLabel.split(/[、,，]/).map((name) => name.trim()).filter(Boolean)
    : [];

  const check = document.createElement("button");
  check.type = "button";
  check.className = "followup-check";
  check.setAttribute("role", "checkbox");
  check.setAttribute("aria-checked", String(Boolean(saved.complete)));

  const completedTag = document.createElement("span");
  completedTag.className = "followup-completed-tag";
  completedTag.textContent = "已完成";

  const ownerTags = document.createElement("span");
  ownerTags.className = "followup-owner-tags";

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "followup-toggle";
  toggle.setAttribute("aria-expanded", "false");

  const editor = document.createElement("div");
  editor.className = "followup-editor";
  editor.setAttribute("role", "listbox");
  editor.setAttribute("aria-label", "选择负责人");

  let ownerList = Array.isArray(saved.owners)
    ? saved.owners.filter(Boolean)
    : saved.owner
      ? [saved.owner]
      : [];
  let isComplete = Boolean(saved.complete);
  let editIndex = null;

  const persist = () => {
    const all = readFollowUps();
    all[key] = { owners: [...ownerList], complete: isComplete };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    } catch (error) {
      console.warn("Unable to save insight follow-up locally.", error);
    }
  };

  const chevronMarkup =
    '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const setOpen = (isOpen) => {
    controls.classList.toggle("is-open", isOpen);
    toggle.setAttribute("aria-expanded", String(isOpen));
    if (!isOpen) {
      ownerTags.querySelectorAll(".followup-owner-select").forEach((button) => {
        button.setAttribute("aria-expanded", "false");
      });
    }
  };

  const closeEditor = () => {
    editIndex = null;
    setOpen(false);
  };

  const renderOwnerTags = () => {
    ownerTags.textContent = "";
    ownerTags.hidden = ownerList.length === 0;
    const open = controls.classList.contains("is-open");
    ownerList.forEach((name, index) => {
      const tag = document.createElement("span");
      tag.className = "followup-owner-tag";
      const label = document.createElement("span");
      label.className = "followup-owner-tag-label";
      label.textContent = name;
      const select = document.createElement("button");
      select.type = "button";
      select.className = "followup-owner-select";
      select.setAttribute("aria-label", "重新选择负责人");
      select.setAttribute("aria-haspopup", "listbox");
      select.setAttribute("aria-expanded", String(open && editIndex === index));
      select.innerHTML = chevronMarkup;
      select.addEventListener("click", () => openEditor(index));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "followup-owner-remove";
      remove.setAttribute("aria-label", "删除负责人");
      remove.textContent = "×";
      remove.addEventListener("click", () => {
        ownerList.splice(index, 1);
        persist();
        updateView();
        closeEditor();
      });
      tag.append(label, select, remove);
      ownerTags.append(tag);
    });
  };

  const renderEditor = () => {
    editor.textContent = "";
    const excluded = editIndex === null
      ? new Set(ownerList)
      : new Set(ownerList.filter((_, index) => index !== editIndex));
    const candidates = [...new Set([...roster, ...ownerList])].filter((name) => !excluded.has(name));
    if (!candidates.length) {
      const empty = document.createElement("div");
      empty.className = "followup-owner-empty";
      empty.textContent = "暂无可选负责人";
      editor.append(empty);
      return;
    }
    candidates.forEach((name) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "followup-owner-option";
      option.setAttribute("role", "option");
      option.dataset.owner = name;
      option.setAttribute("aria-selected", String(editIndex !== null && ownerList[editIndex] === name));
      option.textContent = name;
      option.addEventListener("click", () => {
        if (editIndex === null) {
          if (!ownerList.includes(name)) ownerList.push(name);
        } else {
          ownerList[editIndex] = name;
        }
        persist();
        updateView();
        closeEditor();
      });
      editor.append(option);
    });
  };

  const openEditor = (index) => {
    editIndex = index;
    setOpen(true);
    renderEditor();
    renderOwnerTags();
  };

  const updateView = () => {
    row.classList.toggle("is-complete", isComplete);
    controls.classList.toggle("is-complete", isComplete);
    check.classList.toggle("is-checked", isComplete);
    check.setAttribute("aria-checked", String(isComplete));
    check.setAttribute("aria-label", isComplete ? "标记为未完成" : "标记为已完成");
    toggle.textContent = "＋ 跟进";
    completedTag.hidden = !isComplete;
    controls.classList.toggle("is-assigned", ownerList.length > 0);
    renderOwnerTags();
    scheduleFilterRefresh(row.closest(".demo-insight-shell"));
  };

  check.addEventListener("click", () => {
    isComplete = !isComplete;
    persist();
    updateView();
  });
  toggle.addEventListener("click", () => {
    if (controls.classList.contains("is-open") && editIndex === null) {
      setOpen(false);
    } else {
      openEditor(null);
    }
  });

  controls.append(completedTag, ownerTags, toggle, editor);
  row.insertBefore(check, row.firstChild);
  updateView();
  row.insertAdjacentElement("afterend", controls);
}

document.addEventListener("pointerdown", (event) => {
  document.querySelectorAll(".followup-controls.is-open").forEach((controls) => {
    if (controls.contains(event.target)) return;
    controls.classList.remove("is-open");
    controls.querySelector(".followup-toggle")?.setAttribute("aria-expanded", "false");
    controls.querySelectorAll(".followup-owner-select").forEach((button) => {
      button.setAttribute("aria-expanded", "false");
    });
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  document.querySelectorAll(".followup-controls.is-open").forEach((controls) => {
    controls.classList.remove("is-open");
    controls.querySelector(".followup-toggle")?.setAttribute("aria-expanded", "false");
    controls.querySelectorAll(".followup-owner-select").forEach((button) => {
      button.setAttribute("aria-expanded", "false");
    });
  });
});

function shellOwnerLabel(row) {
  return row.closest(".demo-insight-shell")
    ?.querySelector(".owner-footer button[aria-label]")
    ?.getAttribute("aria-label")
    ?.match(/负责人：(.+?)[，,]/)?.[1] || "";
}

function cleanupInjected(shell) {
  shell.querySelectorAll(".followup-controls").forEach((controls) => {
    const prev = controls.previousElementSibling;
    if (!prev || !prev.classList.contains("ff-row")) controls.remove();
  });
  shell.querySelectorAll(".ff-row").forEach((row) => {
    let sibling = row.nextElementSibling;
    let seen = false;
    while (sibling && sibling.classList.contains("followup-controls")) {
      if (seen) sibling.remove();
      else seen = true;
      sibling = sibling.nextElementSibling;
    }
  });
  shell.querySelectorAll(".followup-check").forEach((check) => {
    const row = check.parentElement;
    if (!row || !row.classList.contains("ff-row")) check.remove();
  });
}

function enhanceInsightRows() {
  document.querySelectorAll(".demo-insight-shell").forEach((shell) => {
    cleanupInjected(shell);
    const week = shell.querySelector(".insight-hero-eyebrow")?.textContent.trim() || "当前报告";
    const category = shell.querySelector(".demo-insight-pill.is-active")?.textContent.trim() || "全部分类";

    shell.querySelectorAll(".ant-card").forEach((card) => {
      const title = card.querySelector(".ant-card-head-title")?.textContent.trim();
      if (title !== "高频反馈点") return;
      const body = card.querySelector(".ant-card-body");
      if (!body) return;
      [...body.children].forEach((row) => {
        if (!row.classList.contains("ff-row")) return;
        if (row.matches(".ant-empty, .followup-controls")) return;
        enhanceIssue(row, title, week, category);
      });
    });

    refreshShellFilters(shell);
  });
}

const observer = new MutationObserver(enhanceInsightRows);
observer.observe(document.documentElement, { childList: true, subtree: true });
enhanceInsightRows();
