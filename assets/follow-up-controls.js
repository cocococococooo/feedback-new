const STORAGE_KEY = "feedback-insight-followups-v1";
function readFollowUps() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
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
  let controls = row.nextElementSibling?.classList.contains("followup-controls")
    ? row.nextElementSibling
    : null;
  if (controls?.dataset.followupKey === key) return;
  controls?.remove();

  const saved = readFollowUps()[key] || {};
  controls = document.createElement("div");
  controls.className = "followup-controls";
  if (row.classList.contains("ff-row")) controls.classList.add("is-frequent-feedback");
  controls.dataset.followupKey = key;

  const rosterLabel = shellOwnerLabel(row);
  const owners = rosterLabel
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

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "followup-toggle";
  toggle.setAttribute("aria-expanded", "false");

  const editor = document.createElement("div");
  editor.className = "followup-editor";

  const owner = document.createElement("select");
  owner.className = "followup-owner-select";
  owner.setAttribute("aria-label", "指派负责人");
  const unset = document.createElement("option");
  unset.value = "";
  unset.textContent = "选择负责人";
  owner.append(unset);
  owners.forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    owner.append(option);
  });
  if (saved.owner && !owners.includes(saved.owner)) {
    const option = document.createElement("option");
    option.value = saved.owner;
    option.textContent = saved.owner;
    owner.append(option);
  }
  owner.value = owners.includes(saved.owner) ? saved.owner : "";
  if (saved.owner && !owners.includes(saved.owner)) owner.value = saved.owner;

  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "followup-cancel";
  cancel.textContent = "取消";

  const save = (next = {}) => {
    const all = readFollowUps();
    all[key] = {
      owner: next.owner ?? owner.value,
      complete: next.complete ?? Boolean(all[key]?.complete),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    } catch (error) {
      console.warn("Unable to save insight follow-up locally.", error);
    }
  };

  const updateView = (complete = Boolean(saved.complete), assignedOwner = saved.owner || "") => {
    row.classList.toggle("is-complete", complete);
    controls.classList.toggle("is-complete", complete);
    controls.classList.toggle("is-assigned", Boolean(assignedOwner));
    check.classList.toggle("is-checked", complete);
    check.setAttribute("aria-checked", String(complete));
    check.setAttribute("aria-label", complete ? "标记为未完成" : "标记为已完成");
    toggle.textContent = assignedOwner ? `跟进 · ${assignedOwner}` : "＋ 跟进";
    completedTag.hidden = !complete;
  };

  check.addEventListener("click", () => {
    const complete = !row.classList.contains("is-complete");
    save({ complete });
    updateView(complete, owner.value);
  });
  toggle.addEventListener("click", () => {
    const isOpen = controls.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", String(isOpen));
    if (isOpen) owner.focus();
  });
  owner.addEventListener("change", () => {
    save({ owner: owner.value });
    updateView(row.classList.contains("is-complete"), owner.value);
    controls.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
  });
  cancel.addEventListener("click", () => {
    owner.value = saved.owner || "";
    controls.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
  });

  editor.append(owner, cancel);
  controls.append(completedTag, toggle, editor);
  row.insertBefore(check, row.firstChild);
  updateView();
  row.insertAdjacentElement("afterend", controls);
}

function shellOwnerLabel(row) {
  return row.closest(".demo-insight-shell")
    ?.querySelector(".owner-footer button[aria-label]")
    ?.getAttribute("aria-label")
    ?.match(/负责人：(.+?)[，,]/)?.[1] || "";
}

function enhanceInsightRows() {
  document.querySelectorAll(".demo-insight-shell").forEach((shell) => {
    const week = shell.querySelector(".insight-hero-eyebrow")?.textContent.trim() || "当前报告";
    const category = shell.querySelector(".demo-insight-pill.is-active")?.textContent.trim() || "全部分类";

    shell.querySelectorAll(".ant-card").forEach((card) => {
      const title = card.querySelector(".ant-card-head-title")?.textContent.trim();
      if (!["用户共性诉求", "高频反馈点"].includes(title)) return;
      const body = card.querySelector(".ant-card-body");
      if (!body) return;
      [...body.children].forEach((row) => {
        if (row.matches(".ant-empty, .followup-controls")) return;
        enhanceIssue(row, title, week, category);
      });
    });
  });
}

const observer = new MutationObserver(enhanceInsightRows);
observer.observe(document.documentElement, { childList: true, subtree: true });
enhanceInsightRows();
