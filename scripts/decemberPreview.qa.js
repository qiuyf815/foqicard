// Manual QA harness: import from the development Preview browser console only.
// It interacts with real UI controls. It never sets Math.random or mocks the API.
const RECEIPT_KEY = "prayer-card-last-card-data";
const RECORDS_KEY = "prayer-card-december-qa";
const pause = (ms = 50) => new Promise((resolve) => setTimeout(resolve, ms));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitFor(predicate, message, timeout = 12000) {
  const deadline = performance.now() + timeout;
  while (performance.now() < deadline) {
    const result = predicate();
    if (result) return result;
    await pause();
  }
  throw new Error(message);
}

function setInput(input, value) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

async function fillNames(name = "王小明") {
  const inputs = [...document.querySelectorAll(".application-form input")].filter((input) => input.type === "text");
  assert(inputs.length === 2, "Expected only applicant and recipient name fields");
  setInput(inputs[0], "前台測試居士");
  await pause();
  setInput(inputs[1], name);
  await pause();
}

function assertSimulation() {
  assert(document.querySelector(".prayer-simulation-notice")?.textContent.includes("2026-12-01"), "Missing simulation warning");
}

export async function validateAndReview() {
  assertSimulation();
  const form = await waitFor(() => document.querySelector(".application-form"), "Form did not open");
  form.requestSubmit();
  const missingNamesBlocked = [...form.querySelectorAll("input[required]")].filter((input) => input.validity.valueMissing).length === 2;
  assert(missingNamesBlocked, "Empty required names were not blocked");
  await fillNames();
  form.requestSubmit();
  const practiceError = await waitFor(() => document.querySelector("[role=alert]")?.textContent, "Missing practice-completion validation");
  assert(practiceError.includes("申請前已每日做懺悔法門"), "Wrong practice validation message");
  document.querySelector("input[name=practiceCompleted]").click();
  await pause();
  form.requestSubmit();
  const consentError = await waitFor(() => document.querySelector("[role=alert]")?.textContent, "Missing consent validation");
  assert(consentError.includes("資料使用同意"), "Wrong consent validation message");
  const consent = document.querySelector(".consent-section input[type=checkbox]");
  consent.click();
  await pause();
  form.requestSubmit();
  await waitFor(() => document.querySelector(".review-card"), "Review page did not open");
  assert(document.querySelector(".review-list").textContent.includes("申請前已完成"), "Completion evidence missing from review");
  assertSimulation();
  return { missingNamesBlocked, practiceError, consentError, reviewReady: true };
}

export async function submitReview() {
  assertSimulation();
  const button = [...document.querySelectorAll("button")].find((element) => element.textContent.includes("確認送出申請"));
  assert(button, "Review submit button missing");
  button.click();
  const root = await waitFor(() => document.querySelector("[data-repentance-template-id]"), "Success preview did not appear");
  const receipt = JSON.parse(sessionStorage.getItem(RECEIPT_KEY));
  assert(receipt.isSimulation === true && receipt.applicationDate === "2026-12-01", "Receipt is not a December 1 simulation");
  assert(receipt.applicationNo.startsWith("TEST-FC-20261201-"), "Not a TEST application number");
  assert(root.dataset.repentanceTemplateId === receipt.repentanceTemplateId, "Preview and stored template mismatch");
  const image = root.querySelector("img");
  await waitFor(() => image.complete && image.naturalWidth > 0, "Template did not load");
  const records = JSON.parse(sessionStorage.getItem(RECORDS_KEY) || "[]");
  records.push(receipt);
  sessionStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  const name = root.querySelector(".dedicated-template-name-vertical");
  root.scrollIntoView({ block: "center" });
  return { number: records.length, applicationNo: receipt.applicationNo, templateId: receipt.repentanceTemplateId, nameColor: getComputedStyle(name).color, imageLoaded: true };
}

export async function nextApplication() {
  const home = document.querySelector('a[href="/portal"].full-button');
  assert(home, "Success return-to-catalog link missing");
  home.click();
  const card = await waitFor(() => document.querySelector('a[href="/portal/card/repentance"]'), "Catalog missing repentance card");
  card.click();
  const apply = await waitFor(() => document.querySelector('a[href="/portal/apply/repentance"]'), "Apply link unavailable");
  apply.click();
  await waitFor(() => document.querySelector(".application-form"), "Next form did not open");
  assertSimulation();
  await fillNames();
  document.querySelector("input[name=practiceCompleted]").click();
  document.querySelector(".consent-section input[type=checkbox]").click();
  await pause();
  document.querySelector(".application-form").requestSubmit();
  await waitFor(() => document.querySelector(".review-card"), "Next review did not open");
  return submitReview();
}

export async function capturePng() {
  const receipt = JSON.parse(sessionStorage.getItem(RECEIPT_KEY));
  assert(receipt.isSimulation === true, "Refusing to instrument a real receipt");
  const originalCreate = URL.createObjectURL;
  const originalClick = HTMLAnchorElement.prototype.click;
  let blob;
  let fileName;
  try {
    URL.createObjectURL = function (value) { blob = value; return originalCreate.call(URL, value); };
    HTMLAnchorElement.prototype.click = function () { fileName = this.download; };
    const button = [...document.querySelectorAll("button")].find((element) => element.textContent.includes("下載祈福卡圖片"));
    button.click();
    await waitFor(() => blob && fileName, "PNG download did not complete", 20000);
    const bytes = new Uint8Array(await blob.slice(0, 24).arrayBuffer());
    const view = new DataView(bytes.buffer);
    assert(blob.type === "image/png", "Wrong download MIME type");
    assert(fileName.includes("2026-12-01") && fileName.includes(receipt.applicationNo), "Wrong download date or application number");
    return { templateId: receipt.repentanceTemplateId, mime: blob.type, width: view.getUint32(16, false), height: view.getUint32(20, false), bytes: blob.size, fileName };
  } finally {
    URL.createObjectURL = originalCreate;
    HTMLAnchorElement.prototype.click = originalClick;
  }
}

export function getRecords() {
  return JSON.parse(sessionStorage.getItem(RECORDS_KEY) || "[]");
}
