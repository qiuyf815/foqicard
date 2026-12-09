// Execute only inside a controlled Preview iframe. No real identity, DB write, or LINE message.
window.userCardQA = (() => {
  let modules;
  let root;
  let host;
  const results = [];
  const id = "11111111-1111-4111-8111-111111111111";
  const prayerData = { applicationNo: "FC-20261116-UI-QA", applicationDate: "2026-11-16", applicationLunarDate: "農曆十月初八", applicationLunarMonth: "十", cardId: "birthday", cardTitle: "生日祈福卡（壽星卡）", recipientName: "測試稱呼", birthdayTemplateId: "HB01-01", prayerContent: "", practiceTexts: [], dedicationText: "" };
  const assert = (value, label) => { if (!value) throw new Error(label); };
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function until(check, label) { for (let i=0;i<100;i++) { if(check()) return; await pause(50); } throw new Error(label); }
  const button = text => [...document.querySelectorAll("button")].find(node => node.textContent.trim() === text);
  async function load() {
    if (modules) return modules;
    const [componentSource, mainSource] = await Promise.all([fetch('/src/features/portal/ComposedPrayerCardImage.tsx').then(r=>r.text()),fetch('/src/main.tsx').then(r=>r.text())]);
    const reactUrl = componentSource.match(/"([^"\n]*\/react\.js[^"\n]*)"/)?.[1];
    const domUrl = mainSource.match(/"([^"\n]*\/react-dom_client\.js[^"\n]*)"/)?.[1];
    assert(reactUrl && domUrl,'Vite React module URLs not found');
    const [r,d,c,g,renderer,errors] = await Promise.all([import(reactUrl),import(domUrl),import('/src/features/portal/ComposedPrayerCardImage.tsx'),import('/src/features/portal/MyCardsPage.tsx'),import('/src/features/portal/cardDownload.ts'),import('/src/features/line/cardAccount.ts')]);
    modules = { React:r.default??r, createRoot:d.createRoot??d.default.createRoot, Composed:c.ComposedPrayerCardImage, Gallery:g.default, renderer, errors };
    modules.png = await renderer.renderPrayerCardImage(prayerData);
    return modules;
  }
  function unmount() { root?.unmount(); host?.remove(); root=undefined; host=undefined; }
  function mount(element) { unmount(); host=document.createElement('div'); host.className='portal-app';host.id='controlled-card-qa';Object.assign(host.style,{position:'fixed',inset:'0',overflow:'auto',background:'#fffaf2',zIndex:'9999'});document.body.append(host);root=modules.createRoot(host);root.render(modules.React.createElement('main',{className:'portal-main'},element)); }
  async function sha(blob) { const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join(''); }
  async function actions() {
    const m=await load();let collects=0,shares=0,revokes=0,mode='cancelled',payload;
    const accountActions={collect:async input=>{collects++;payload=input;return{id,alreadyCollected:false,expiresAt:'2027-02-16T00:00:00Z'};},share:async()=>{shares++;if(mode==='revoke-error')throw new m.errors.LineCardRevocationError(id);return{status:'cancelled'};},revoke:async()=>{revokes++;return{revoked:true};}};
    mount(m.React.createElement(m.Composed,{cardData:prayerData,storedImage:m.png,accountActions}));
    await until(()=>host.querySelector('.composed-card-preview img')?.naturalWidth>0,'full PNG not loaded');
    const image=host.querySelector('.composed-card-preview img');button('下載祈福卡圖片').click();
    await until(()=>document.querySelector('.card-file-dialog .card-file-save-image'),'save fallback missing');
    assert(image.src===document.querySelector('.card-file-dialog .card-file-save-image').src,'preview/download must be same URL');
    button('關閉').click();await pause(100);
    assert(collects===0&&shares===0,'no action before consent');
    button('加入我的卡片').click();await until(()=>button('同意並加入收藏'),'collection dialog missing');
    assert(collects===0,'collection called before confirmation');
    button('同意並加入收藏').click();await until(()=>button('已加入我的卡片'),'collection result missing');
    const decoded=Uint8Array.from(atob(payload.pngBase64),c=>c.charCodeAt(0));
    assert(await sha(new Blob([decoded]))===await sha(m.png),'saved PNG changed bytes');assert(payload.cardData.birthdayTemplateId==='HB01-01'&&payload.cardData.applicationLunarMonth==='十','saved provenance changed');
    button('分享給好友').click();await until(()=>button('選擇好友並分享'),'share consent missing');assert(shares===0,'sharing started before consent');
    button('選擇好友並分享').click();await until(()=>host.textContent.includes('您已取消分享'),'cancel outcome missing');
    assert(!host.textContent.includes('已分享完整祈福卡給'),'cancel reported success');
    mode='revoke-error';button('分享給好友').click();await until(()=>button('選擇好友並分享'),'second share dialog missing');button('選擇好友並分享').click();
    await until(()=>button('重新撤銷分享連結'),'failed revoke retry missing');button('重新撤銷分享連結').click();await until(()=>revokes===1&&!document.querySelector('.card-account-dialog'),'revoke retry not complete');
    const result={kind:'controller-actions',collects,shares,revokes,samePng:true,template:'HB01-01',month:'十',overflow:host.scrollWidth>host.clientWidth};results.push(result);unmount();return result;
  }
  async function gallery() {
    const m=await load();let rows=[],listCalls=0,previewCalls=0,fullCalls=0,removes=0;
    const item={id,cardData:prayerData,createdAt:'2026-11-16T00:00:00Z',expiresAt:'2027-02-16T00:00:00Z',previewUrl:`/api/my-cards/${id}/preview`};
    const account={listMyCards:async()=>{listCalls++;return{items:rows,total:rows.length,page:1,pageSize:12};},fetchMyCardImage:async(_id,preview)=>{preview?previewCalls++:fullCalls++;return m.png;},removeMyCard:async()=>{removes++;rows=[];return{removed:true};}};
    mount(m.React.createElement(m.Gallery,{account}));await until(()=>host.textContent.includes('目前還沒有收藏的卡片'),'empty state missing');const count=listCalls;await pause(300);assert(listCalls===count,'empty state keeps refetching');
    rows=[item];mount(m.React.createElement(m.Gallery,{account}));await until(()=>host.querySelector('.my-card-tile'),'gallery tile missing');assert(previewCalls===1&&fullCalls===0,'gallery downloaded originals instead of previews');
    host.querySelector('.my-card-tile').click();await until(()=>host.querySelector('.composed-card-preview img')?.naturalWidth>0,'selected image missing');assert(fullCalls===1,'selected original request wrong');
    const src=host.querySelector('.composed-card-preview img').src;const original=await fetch(src).then(r=>r.blob());assert(await sha(original)===await sha(m.png),'selected saved PNG was regenerated');
    button('移除收藏').click();await until(()=>document.querySelector('.my-cards-dialog'),'remove dialog missing');await pause(100);assert(host.querySelector('.composed-card-preview img').src===src,'opening remove dialog recreated stored image');
    button('保留收藏').click();await pause(100);assert(removes===0,'cancel removed a collection');
    button('移除收藏').click();await until(()=>button('確認移除'),'remove confirm missing');button('確認移除').click();await until(()=>host.textContent.includes('目前還沒有收藏的卡片'),'remove did not refresh metadata');assert(removes===1,'remove count incorrect');
    const result={kind:'controller-gallery',listCalls,previewCalls,fullCalls,removes,samePng:true,stableImageOnDialog:true,overflow:host.scrollWidth>host.clientWidth};results.push(result);unmount();return result;
  }
  return { actions,gallery,results,cleanup:unmount };
})();
