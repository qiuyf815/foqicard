// Run only on the development Preview; fixtures remain in this browser session.
// This checks browser PNG composition, not native LINE album-menu support.
window.composedCardQA = (() => {
  const key = "prayer-card-last-card-data";
  const original = sessionStorage.getItem(key);
  let frame;
  const results = [];
  const cases = [
    ...["HB01-01", "HB02-01", "HB03-01"].map(id => ({ cardId: "birthday", birthdayTemplateId: id, base: `/cards/birthday-templates/${id}.webp`, reference: [2048, 1450], field: [1595, 764, 335, 74] })),
    ...["exam", "career"].map(id => ({ cardId: id, base: `/cards/prayer-templates/${id}-2026.webp`, reference: [3508, 2480], field: [165, 1305, 134, 480] })),
    { cardId: "deceased", deceasedTemplateId: "amitabha", base: "/cards/deceased-templates/deceased-amitabha.webp", reference: [1376, 768], field: [96, 323, 254, 48] },
    { cardId: "deceased", deceasedTemplateId: "ksitigarbha", base: "/cards/deceased-templates/deceased-ksitigarbha.webp", reference: [1376, 768], field: [70, 346, 254, 48] },
    { cardId: "deceased", deceasedTemplateId: "milefo", base: "/cards/deceased-templates/deceased-milefo.webp", reference: [1376, 768], field: [64, 362, 252, 48] },
    { cardId: "health", base: "/cards/prayer-templates/health-2026.webp", reference: [4252, 2598], field: [3069, 1874, 564, 196] },
    { cardId: "karmic-relief", base: "/cards/prayer-templates/karmic-relief-2026.webp", reference: [1413, 1020], field: [95, 563, 84, 369] },
    { cardId: "repentance", repentanceTemplateId: "repentance", base: "/cards/repentance-templates/repentance-2026.webp", reference: [3508, 2480], field: [812, 1230, 132, 620] },
    { cardId: "repentance", repentanceTemplateId: "gratitude", base: "/cards/repentance-templates/gratitude-2026.webp", reference: [3508, 2480], field: [1016, 1090, 120, 590] },
    { cardId: "repentance", repentanceTemplateId: "vow", base: "/cards/repentance-templates/vow-2026.webp", reference: [3508, 2480], field: [1016, 1090, 120, 590] },
  ];
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function until(test) {
    for (let i = 0; i < 100; i++) { if (test()) return; await sleep(100); }
    throw new Error("Preview image or route did not become ready");
  }
  async function init() {
    if (frame) return;
    frame = document.createElement("iframe");
    frame.id = "composed-preview-qa";
    frame.style.cssText = "position:fixed;left:16px;top:16px;width:375px;height:740px;background:white;border:0;z-index:99999";
    document.body.append(frame);
    await new Promise(resolve => { frame.onload = resolve; frame.src = "/portal"; });
    await until(() => frame.contentDocument.querySelector(".home-page"));
  }
  async function navigate(path, selector) {
    const w = frame.contentWindow;
    w.history.pushState({}, "", path);
    w.dispatchEvent(new w.PopStateEvent("popstate"));
    await until(() => frame.contentDocument.querySelector(selector));
  }
  async function pixelChanges(img, baseUrl, reference, field) {
    const w = frame.contentWindow, d = frame.contentDocument;
    const base = new w.Image();
    base.crossOrigin = "anonymous";
    await new Promise((resolve, reject) => { base.onload = resolve; base.onerror = reject; base.src = baseUrl; });
    const a = d.createElement("canvas"), b = d.createElement("canvas");
    a.width = b.width = img.naturalWidth; a.height = b.height = img.naturalHeight;
    const ac = a.getContext("2d"), bc = b.getContext("2d");
    ac.drawImage(img, 0, 0); bc.drawImage(base, 0, 0, b.width, b.height);
    const x = Math.floor(field[0] * a.width / reference[0]);
    const y = Math.floor(field[1] * a.height / reference[1]);
    const width = Math.ceil(field[2] * a.width / reference[0]);
    const height = Math.ceil(field[3] * a.height / reference[1]);
    const ap = ac.getImageData(x, y, width, height).data;
    const bp = bc.getImageData(x, y, width, height).data;
    let changed = 0;
    for (let i = 0; i < ap.length; i += 4) if (ap[i] !== bp[i] || ap[i + 1] !== bp[i + 1] || ap[i + 2] !== bp[i + 2]) changed++;
    return changed;
  }
  async function run(start, end) {
    await init();
    for (let i = start; i < Math.min(end, cases.length); i++) {
      await navigate("/portal", ".home-page");
      const c = cases[i];
      const fixture = { ...c, isSimulation: true, applicationNo: `TEST-COMPOSED-${i}`, applicationDate: "2026-12-01", applicationLunarDate: "測試農曆月份", applicationLunarMonth: "十", cardTitle: "祈福卡測試", prayerContent: "測試", recipientName: "王小明", practiceTexts: ["測試功課"], dedicationText: "測試迴向" };
      sessionStorage.setItem(key, JSON.stringify(fixture));
      await navigate(`/portal/success/${fixture.applicationNo}`, ".success-page");
      await until(() => frame.contentDocument.querySelector(".composed-card-preview > img:not([hidden])") || frame.contentDocument.querySelector(".composed-card-state [role=alert]"));
      const d = frame.contentDocument, w = frame.contentWindow;
      const img = d.querySelector(".composed-card-preview > img:not([hidden])");
      if (!img) throw new Error(d.querySelector("[role=alert]")?.textContent || "PNG missing");
      const download = [...d.querySelectorAll('.card-download-actions button')].find(button => button.textContent.includes('下載祈福卡圖片'));
      download.click();
      await until(() => d.querySelector('.card-file-dialog .card-file-save-image'));
      const link = d.querySelector(".card-file-dialog a[download]");
      const savedImage = d.querySelector('.card-file-dialog .card-file-save-image');
      const blob = await (await w.fetch(img.src)).blob();
      const signature = Array.from(new Uint8Array(await blob.slice(0, 8).arrayBuffer()));
      const nameChanged = await pixelChanges(img, c.base, c.reference, c.field);
      const monthChanged = c.cardId === "birthday" ? await pixelChanges(img, c.base, c.reference, [1230, 895, 174, 108]) : null;
      const menu = new w.MouseEvent("contextmenu", { bubbles: true, cancelable: true });
      img.dispatchEvent(menu);
      const record = { index: i, cardId: c.cardId, template: d.querySelector(".composed-card-preview").dataset.templateId, width: img.naturalWidth, height: img.naturalHeight, mime: blob.type, signature, sameDownloadUrl: savedImage?.src === img.src && (!link || link.href === img.src), filename: link?.download, nameChanged, monthChanged, nativeMenuNotPrevented: !menu.defaultPrevented, overlayCount: d.querySelectorAll('[class*="name-overlay"], [class*="month-overlay"]').length, hint: d.querySelector(".composed-card-save-hint strong")?.textContent, hintFont: w.getComputedStyle(d.querySelector(".composed-card-save-hint")).fontSize, noHorizontalOverflow: d.documentElement.scrollWidth <= d.documentElement.clientWidth };
      results.push(record);
      if (blob.type !== "image/png" || signature.join() !== "137,80,78,71,13,10,26,10" || !record.sameDownloadUrl || nameChanged <= 0 || (monthChanged !== null && monthChanged <= 0) || record.overlayCount !== 0 || !record.nativeMenuNotPrevented || !record.noHorizontalOverflow) throw new Error("PNG validation failed: " + JSON.stringify(record));
      [...d.querySelectorAll('.card-file-dialog button')].find(button => button.textContent === '關閉')?.click();
    }
    frame.contentDocument.querySelector(".composed-card-preview")?.scrollIntoView({ block: "start" });
    return results.slice(start, end);
  }
  async function cleanup() {
    if (frame) { await navigate("/portal", ".home-page"); frame.remove(); frame = null; }
    if (original === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, original);
  }
  return { run, cleanup, results, cases, get frame() { return frame; } };
})();
