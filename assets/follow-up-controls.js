const STORAGE_KEY = "feedback-insight-followups-v1";
const STATUS_OPTIONS = ["待处理", "处理中", "已解决"];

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

function makeControl(labelText, control) {
  const label = document.createElement("label");
  label.append(document.createTextNode(labelText), control);
  return label;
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

  const status = document.createElement("select");
  status.setAttribute("aria-label", "跟进状态");
  STATUS_OPTIONS.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    status.append(option);
  });
  status.value = STATUS_OPTIONS.includes(saved.status) ? saved.status : "待处理";

  const owner = document.createElement("input");
  owner.type = "text";
  owner.value = saved.owner || "";
  owner.placeholder = "未分配";
  owner.maxLength = 40;
  owner.setAttribute("aria-label", "负责人");

  const hint = document.createElement("span");
  hint.className = "followup-local-hint";
  hint.textContent = "本地记录";

  const save = () => {
    const all = readFollowUps();
    all[key] = { status: status.value, owner: owner.value.trim() };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    } catch {
      hint.textContent = "无法保存";
    }
  };

  status.addEventListener("change", save);
  owner.addEventListener("input", save);
  owner.addEventListener("keydown", (event) => {
    if (event.key === "Enter") owner.blur();
  });

  controls.append(
    hint,
    makeControl("状态", status),
    makeControl("负责人", owner),
  );
  row.insertAdjacentElement("afterend", controls);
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
