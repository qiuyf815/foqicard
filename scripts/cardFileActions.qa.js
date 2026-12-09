// Controlled Preview frame only. No backend writes, LINE login, native sharing, or friend messages.
window.cardFileQA = (() => {
  let modules, root, host;
  const results = [];
  const assert = (value, message) => { if (!value) throw new Error(message); };
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const until = async (check, label) => { for (let i = 0; i < 200; i++) { if (check()) return; await pause(50); } throw new Error(label); };
  const button = text => [...document.querySelectorAll('button')].find(node => node.textContent.trim() === text);
  const fixtures = ['exam', 'career'].map(cardId => ({ cardId, cardTitle: cardId === 'exam' ? '金榜題名卡' : '事業加持卡', applicationNo: `TEST-KAI-${cardId}`, applicationDate: '2026-11-17', applicationLunarDate: '測試日期', applicationLunarMonth: '十月', recipientName: '王小明', prayerContent: '', practiceTexts: [], dedicationText: '', isSimulation: true }));
  async function load() {
    if (modules) return modules;
    const [source, main] = await Promise.all([fetch('/src/features/portal/CardFileActions.tsx').then(r => r.text()), fetch('/src/main.tsx').then(r => r.text())]);
    const reactUrl = source.match(/"([^"\n]*\/react\.js[^"\n]*)"/)?.[1];
    const domUrl = main.match(/"([^"\n]*\/react-dom_client\.js[^"\n]*)"/)?.[1];
    assert(reactUrl && domUrl, 'Vite module links missing');
    const [r, d, renderer, files, actions] = await Promise.all([import(reactUrl), import(domUrl), import('/src/features/portal/cardDownload.ts'), import('/src/features/portal/cardFileExport.ts'), import('/src/features/portal/CardFileActions.tsx')]);
    modules = { React: r.default ?? r, createRoot: d.createRoot ?? d.default.createRoot, renderer, files, Actions: actions.CardFileActions };
    return modules;
  }
  function cleanup() { root?.unmount(); host?.remove(); root = undefined; host = undefined; }
  function mount(element) {
    cleanup(); host = document.createElement('div'); host.className = 'portal-app'; host.id = 'card-file-controlled-qa';
    Object.assign(host.style, { position: 'fixed', inset: '0', padding: '16px', overflow: 'auto', background: '#fffdf8', zIndex: '9999' });
    document.body.append(host); root = modules.createRoot(host); root.render(element);
  }
  async function names() {
    const m = await load(); const output = [];
    for (const fixture of fixtures) {
      const png = await m.renderer.renderPrayerCardImage(fixture);
      const url = URL.createObjectURL(png); const image = new Image(); image.src = url; await image.decode();
      assert(document.fonts.check('400 120px "Prayer Card Kai"', fixture.recipientName), 'embedded Kai not loaded');
      const layout = m.renderer.getExamCareerRecipientNameLayout(fixture.recipientName);
      assert(layout.fontSize === 120 && layout.columns.length === 1, 'wrong larger name layout');
      const face = [...document.fonts].find(item => item.family.replaceAll('"', '') === 'Prayer Card Kai' && item.status === 'loaded');
      assert(face?.status === 'loaded', 'Kai CSS face was not loaded');
      const pdf = await m.files.createPrayerCardPdf(png);
      assert((await pdf.slice(0, 5).text()) === '%PDF-', 'invalid PDF signature');
      const record = { kind: 'real-kai-png-pdf', cardId: fixture.cardId, fontStatus: face.status, fontSize: layout.fontSize, pngType: png.type, pngSize: png.size, imageWidth: image.naturalWidth, imageHeight: image.naturalHeight, pdfType: pdf.type, pdfSize: pdf.size };
      output.push(record); results.push(record); URL.revokeObjectURL(url);
    }
    return output;
  }
  async function interactions() {
    const m = await load(); const data = fixtures[0]; const png = await m.renderer.renderPrayerCardImage(data); const url = URL.createObjectURL(png);
    let mode = 'manual', captured, calls = 0;
    const fileActions = { createPdf: m.files.createPrayerCardPdf, deliver: async file => { calls++; captured = file; return { status: mode, message: mode === 'cancelled' ? '您已取消儲存，未傳送檔案。' : '這個 LINE 瀏覽器不提供檔案儲存選單，請使用下方備援。' }; } };
    mount(m.React.createElement(m.Actions, { cardData: data, blob: png, imageUrl: url, fileActions }));
    await until(() => button('下載／列印 PDF') && !button('下載／列印 PDF').disabled, 'PDF not prepared');
    button('下載祈福卡圖片').click(); await until(() => document.querySelector('.card-file-save-image'), 'PNG click had no visible fallback');
    assert(captured.blob === png && captured.url === url, 'PNG was regenerated or changed');
    assert(document.querySelector('.card-file-save-image').src === url, 'manual-save image changed');
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.querySelector('.card-file-save-image').dispatchEvent(menu); assert(!menu.defaultPrevented, 'long press blocked');
    button('關閉').click(); await pause(100); button('下載／列印 PDF').click();
    await until(() => captured?.blob.type === 'application/pdf' && document.querySelector('.card-file-dialog'), 'PDF button had no response');
    assert((await captured.blob.slice(0, 5).text()) === '%PDF-', 'PDF is not a file');
    assert(captured.filename.endsWith('.pdf') && !captured.filename.includes(data.recipientName), 'PDF filename leaks name or wrong extension');
    button('關閉').click(); await pause(100); mode = 'cancelled'; button('下載祈福卡圖片').click();
    await until(() => document.body.textContent.includes('您已取消儲存'), 'cancel not reported');
    assert(!document.querySelector('.card-file-dialog').textContent.includes('已儲存到相簿'), 'claimed an unverified album save');
    const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
    const record = { kind: 'mock-delivery-ui', calls, samePng: true, actualPdf: true, cancelledVisible: true, longPressAllowed: true, noHorizontalOverflow: !overflow };
    assert(!overflow, 'mobile horizontal overflow'); results.push(record); cleanup(); URL.revokeObjectURL(url); return record;
  }
  async function retry() {
    const m = await load(); const data = fixtures[0]; const png = await m.renderer.renderPrayerCardImage(data); const url = URL.createObjectURL(png); let attempts = 0;
    const fileActions = { createPdf: async blob => { attempts++; if (attempts === 1) throw new Error('controlled PDF failure'); return m.files.createPrayerCardPdf(blob); }, deliver: async () => ({ status: 'manual', message: '備援' }) };
    mount(m.React.createElement(m.Actions, { cardData: data, blob: png, imageUrl: url, fileActions }));
    await until(() => button('重新產生 PDF'), 'PDF failure not visible'); assert(!button('下載祈福卡圖片').disabled, 'PDF error disabled PNG');
    button('重新產生 PDF').click(); await until(() => button('下載／列印 PDF') && !button('下載／列印 PDF').disabled, 'PDF retry failed');
    assert(attempts === 2, 'unexpected retries'); const record = { kind: 'mock-pdf-retry', attempts, pngStillAvailable: true }; results.push(record); cleanup(); URL.revokeObjectURL(url); return record;
  }
  return { names, interactions, retry, fixtures, results, cleanup };
})();
