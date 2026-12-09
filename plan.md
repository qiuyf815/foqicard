#  佛光普照祈福卡申請系統｜實作計畫

## 兩款姓名楷體放大與 LINE 下載／PDF 修正（2026-11-17）

依居士反映，金榜題名與事業加持卡原姓名以3508px座標72px起排，在2048px卡片及手機縮圖過小。只放大這兩款直排姓名到留白欄內可容納的較大楷書字級（短姓名目標120px），長姓名自適應，不覆蓋「懺悔弟子／虔誠頂禮」；採可合法網頁內嵌的繁體標準楷書、保留授權，不能直接散布Windows未授權DFKai-SB字檔，亦不只宣告字型名稱讓手機實際回退宋體。其他五卡、底圖、姓名欄位置及随机款式不改；已收藏PNG為原始檔，不自動重繪或覆寫，新的姓名排版用於新生成圖片。

原下載只有Blob的a[download]、列印只呼叫window.print，在部分LINE WebView可能無反應；這是現有程式的相容性缺口，不能宣稱已在LINE手機重現。改為共用CardFileActions與檔案輸出module：同一完整PNG，PDF由瀏覽器把原PNG嵌入真正A5橫式PDF、等比例完整卡面、不再只依賴print。PNG/PDF先準備好，點擊時檢查原生files分享與user-activation，在支援的手機打開系統檔案儲存／分享選單；普通瀏覽器保留下載連結，LINE不支援時顯示可長按原圖、PDF檔案與明确備援提示，不靜默假稱已存到相簿。取消不算成功，失敗可重試，檔案與Blob URL留在分頁並隨卡片變更／離開釋放，不上傳姓名圖、不存token、不新增公開能力網址或讀寫申請／收藏資料。收藏頁共用原檔案輸出，不能藉下載重抽或重新申請。

本次先完成Preview與針對性的程式／假回條測試，不把模擬當成原生LINE成功證明。使用者於2026-11-17 07:35明確授權「驗證通過後同步發布」，完成楷體真實載入與檔案輸出驗證後，保存新版本並發布至原正式網址。Auto Publish維持關閉，不修改OA選單或分享訊息、不覆寫既有收藏。

已採官方CNS11643 TW-Kai正楷、OFL1.1合法內嵌，非Windows專有DFKai-SB；字型以154個256字符的WOFF2分片覆蓋原39206BMP，衍生字型名稱PrayerCardKai、hash檔名与unicode-range按姓名載入，授權原文在public/fonts/prayer-kai.LICENSE.txt。375px實際瀏覽器「王小明」只載入3片共393544 bytes，status=loaded，兩款120px／2048×1448 PNG與真正PDF均成功，原姓名欄內目視確認無遮擋、原卡圖文未改。267項單元測試、型別與build成功；手機尺寸控制器驗證PNG同原Blob、可見長按與PDF備援、取消不誤報、失敗第二次重試成功。沒有用LINE帳號登入／送件／寫庫／傳好友，原生LINE儲存與列印選單仍待居士手機確認。官方發布成功後再更新部署紀錄。

07:46官方正式發布`15646a63f93345bd1773ad33d0e9bda6c320ce26`成功，網址https://foqicard-xjkqkclb.manus.space，與OA／LIFF原址皆不變。07:48正式public、health200，前台可用，新bundle200包含PDF按鈕／原圖儲存備援、字型授權檔200；正式document.fonts.load確實載入3個PrayerCardKai分片face，沒有只宣告font-family造成宋體回退。此證據只是正式網頁與瀏覽器載入，不代表LINE App原生相簿選單已實機驗收；沒有新增或刪除私人紀錄、不重繪已收藏PNG。本段取代本次尚待發布的狀態，後續只保存成功紀錄不重複部署相同程式。

## LINE 帳號收藏與完整圖片分享發布授權（2026-11-16 08:06）

使用者明確選擇「發布收藏與分享新版」，取代本次僅保留 Preview 的限制。發布已通過 247 項測試／型別／建置及私人新表遷移的版本，不修改 OA／LIFF／Endpoint、不代選好友或發訊息、不改刪原申請資料。官方成功後唯讀核對正式端點及存取保護；原生 LINE 收藏、換手機與好友收到完整圖片須使用者驗收，不能以 mock 視為已通過。

08:12首次發布 `5b88493aa8d92ba7947b15be72a31d3b1c7fe904` 成功，public、實際live同版，首頁／收藏頁／health及新bundle為200；首次一次500已不再重現，未確認根因，不假稱修改程式修復。正式匿名私人列表／PNG拒絕401，無效分享404（代理有負快取，只是拒絕結果、不含圖片）。同一發布驗證發現tRPC覆蓋預先Vary，改在`server/_core/privateCardResponseMeta.ts`的responseMeta保護私人JSON／混合batch，真正HTTP測試確認；另補既有刪除token的canonical base64url驗證。最終251項測試、型別、建置通過，等待同功能安全補強的最後部署，原申請與私人資料沒有測試寫入／刪除。

08:33官方最後補強版 `20b7097096b0f4cb72bd9697791bc9409325ca81` 發布成功；08:35正式health 200、live回報同版、私人列表401且實際private/no-store與身分header Vary保留。轉發短時500復查恢復、console只有正常啟動，未確認根因，不更改託管或反覆發布處理。此成功紀錄取代本功能開發階段尚未發布的敘述，正式與LIFF網址不變；原生LINE收藏、跨手機、真正好友收圖未測需使用者驗收，未發訊息、未改刪原申請。本次完整251項檢查及設定／技能文件均已完成。

## LIFF 基礎新版正式發布（2026-11-16 06:52）

使用者2026-11-15 22:47明確授權發布LIFF新版。2026-11-16核對正式端仍為完整PNG舊版且沒有該次發布工作後，補完同一已授權版本`f8209af82d239126c30eee120e1462a90e0a3dda`，官方最終回報`status=published`、網址 [https://foqicard-xjkqkclb.manus.space](https://foqicard-xjkqkclb.manus.space) 。此版只含已通過197项測試的SDK啟動接入，不包含當日新提出且尚未確認方式的「我的卡片／分享給好友」。原生LINE操作及Published Channel仍待使用者確認，不假稱已在LINE App實測，未送出或刪除任何申請、不改OA選單。本段成功記錄取代下方初始化開發階段「尚未發布」敘述。

發布後已唯讀核對public可見性、正式首頁與health 200、主bundle 200且含公開LIFF ID、HTML no-referrer及無Umami/Plausible注入；普通瀏覽器首頁正常，不被SDK閘門擋住。未實際LINE登入或送件，新功能尚未實作；此成功紀錄保存不再次發布相同程式。

## 我的卡片與分享給好友（2026-11-16 帳號方案已實作）

2026-11-16 06:59使用者明確要求開始「LINE帳號收藏＋分享完整卡片」，並建立可重複使用技能，取代本段待選狀態。新增`shared/userCards.ts` metadata/輸入契約、`shared/line.ts`公開Channel/LIFF常數、`server/lineIdentity.ts` ID token官方POST驗證、`server/userCardsDb.ts`私密收藏/分享票據、`server/routers/myCards.ts`及私人圖片HTTP路由；前端新增專用LINE header API bridge、`MyCardsPage.tsx`及完整PNG上的收藏/分享操作。僅收藏動作使用SDK getIDToken，原始token只經HTTPS header送伺服器，不放URL/localStorage/DB；伺服器檢查issuer/audience/expiry後以Channel+sub的SHA256鍵作歸屬，不讀LINE暱稱/Email/好友名單，管理員cookie或前端LINE ID不授權私人卡片。token digest驗證快取有期限與上限，不保存原始token。

私人收藏保存完整PNG（不是只存Blob URL或重抽配方），只收卡面必要metadata（卡別、姓名、原申請日期/農曆、編號、選定模板）；不憑匿名申請編號讀取/改寫原祈福申請資料。managed MySQL新增獨立收藏及分享token表，PNG/600px JPEG縮圖以私有binary欄位儲存（最大5MiB並使用sharp解碼驗證、縮圖小於1MiB）；不放入可永久公開的manus-storage namespace。列表只查metadata，圖片經每次owner驗證的HTTP端點取回成瀏覽器Blob；本地分頁仍可用暫存回條，但不是雲端帳號驗證。收藏以owner+applicationNo防重複，原PNG同編號不同內容拒絕，不覆蓋已收藏卡。有效期從加入收藏起3個日曆月，到期停止存取並於該帳號操作時清理過期收藏；未保證無人操作時即刻物理清理，個資文案明確區分有效期與實際清理。居士可單筆移除收藏並確認，不刪原申請或朋友既存副本。

好友分享先檢查登入與isApiAvailable('shareTargetPicker')，僅使用isInClient的原生LINE好友picker；無登入/未啟用/不支援不假稱送出，可提示下載後手動分享。分享不強迫先收藏：分享未收藏PNG產生最多24小時私有臨時副本與隨機32-byte bearer票據，收藏卡分享只建立票據；原圖與縮圖透過短效HTTPS能力網址供LINE取圖，token只存digest，後端檢查票據与圖片到期，nosniff/no-store/no-referrer，不使用302暴露底層檔案。好友收到PNG後仍能保存/轉傳，票據過期或撤銷不能撤回已送出的圖片。取消picker／失敗撤销該次票據並清理未收藏臨時副本，不誤顯示成功；只在使用者主動操作後分享，單次請求可選好友，重複操作須防併發。server輸入只接受bounded真PNG及固定metadata，originalContentUrl與previewImageUrl不是blob/data URL。

主機只新增表與索引，migration不改/刪users、原申請、admin sessions。先mock測試與建置，檢查新增DDL只為本功能後執行managed DB additive migration，測試不寫入LINE假身份或刪除正式紀錄；UI測試用client mock與假controller而不是Preview認證後門。原七卡、農曆月份、抽選固定、長按/同圖下載/列印、日期限制及後台Excel不改。需使用者在現有LINE Login Channel的LIFF頁啟用shareTargetPicker並親自閱讀同意條款，openid保留、不新增profile/chat_message.write/好友強制加入、不需要提供Channel Secret。新功能只保存Preview、另同意才發佈；原生LINE功能須用戶手機驗收。可重用skill `line-liff-card-collection-share`保存参数化流程、server ownership/短效圖片分享/遷移安全/官方設定與mock檢查，初始化已完成，完成後校驗並交付SKILL.md，不宣稱自動裝入My Skills。

2026-11-16 07:45 使用者回報已啟用 shareTargetPicker。程式通過 247 項測試及正式建置；3 個新表遷移已成功且各 0 筆、SQL/journal/0004 snapshot 一致，保存收藏／分享同意版本與接受時點。HTTP 匿名列表／私人 PNG 為401、無效分享票據404；375px 假 controller 驗證同圖收藏、固定 HB01-01／十月、取消分享、撤銷失敗重試、空列表不重繪、已存 PNG 不重建和移除確認，全無溢出。沒有實際 LINE 登入、好友選擇、發訊息或假帳號寫 DB；新功能尚未發布。正式新版已發出另行發布選擇，待使用者答覆。SDK 啟動與帳號服務共用 shared/line 公開設定，台灣月底與UTC跨日有效期限另有測試；private metadata 設no-store與驗證header Vary，原PNG不被分享取消刪除。技能、三個references與設定說明已完成，驗證通過後單一SKILL.md交付。

使用者要求居士生成卡片後可收錄至「我的卡片」，並可分享給好友。已詢問是跟著LINE帳號跨裝置收藏或只保存在同手機，分享完整含姓名的PNG或申請入口連結；答案未到前不擅自擴大個資保存、不先實作錯誤的分享內容。建議方案為帳號收藏與完整卡片分享，需使用伺服器驗證後的LINE帳號識別碼作歸屬，不讀暱稱／電話／Email，保存先沿用3個月；若選同手機方案則須清楚提示更換手機或清除瀏覽資料可能無法取回。保留七卡既有固定抽選、日期與完整PNG，收藏不得變成重新申請或重抽。

分享由居士按鈕主動開啟收件者選擇與確認，不自動發送、不讀／保存好友清單，取消不可顯示已分享。完整圖片分享須明示好友可看到姓名且能另存或轉傳；原有分頁Blob URL不可當成跨裝置圖片連結。LINE好友選擇器須在LINE Login Channel的LIFF頁啟用shareTargetPicker並同意平台條款，使用者07:45已回報開啟，但執行結果尚待實機確認。openid可取得ID token但本機解碼不能當伺服器驗證；須按官方verify-ID-token流程確認歸屬，不能憑前端自報LINE ID讀他人卡。

官方依據：[https://developers.line.biz/en/reference/liff/](https://developers.line.biz/en/reference/liff/) 的shareTargetPicker（登入、主控台開關、成功／取消）；[https://developers.line.biz/en/docs/liff/developing-liff-apps/](https://developers.line.biz/en/docs/liff/developing-liff-apps/) 的Using the share target picker（開關與條款）；[https://developers.line.biz/en/docs/line-login/verify-id-token/](https://developers.line.biz/en/docs/line-login/verify-id-token/) 的伺服器驗證與openid/profile欄位。2026-11-16只補完昨晚已授權且仍未發布的LIFF版本f8209af；新收藏／分享功能另行確認與實作，不沿用舊版本發布授權直接上線。

## LINE LIFF 初始化接入（2026-11-15 22:17）

使用者已建立 LINE Login Channel 下的 LIFF，公開 ID `2012620813-SVJWKIRl`，網址 [https://liff.line.me/2012620813-SVJWKIRl](https://liff.line.me/2012620813-SVJWKIRl) ，Endpoint 為 [https://foqicard-xjkqkclb.manus.space/portal](https://foqicard-xjkqkclb.manus.space/portal) ，Size Full、只選 openid、加好友及其他選項關閉。22:17 使用者確認 OA「申請祈福卡」按鈕已設定為此正確 LIFF 網址；頻道 Published 狀態尚未獨立確認。此次補上官方 `@line/liff` SDK，以單頁啟動前初始化，完成前不啟動 SPA 路由／URL 操作。限定正式 origin 的 `/portal` 及子路徑，偵測 LINE 使用環境或 LIFF 回跳參數，外部瀏覽器不用 LINE 登入也能使用原本網頁；Preview 與 `/admin` 不初始化 LIFF。外部 LIFF 回跳採非個資分頁 marker 跨重新載入保留初始化路徑。SDK 失敗需有清楚重試與一般網頁備援，不能靜默假稱 LIFF 已連線；同一次頁面初始化共用 Promise，避免重複呼叫。

`liff.init({liffId,withLoginOnExternalBrowser:false})` 不讀 profile、ID token、access token，不代發訊息、不改申請資料或管理員驗證，也不將 LINE 身分存入資料庫。回跳完成前保持 LIFF 參數原樣，失敗與逾時不記錄原始 SDK exception／完整 URL，備援去掉回跳憑證。為避免 LIFF primary redirect 短效 token 送入分析，停用平台頁面分析注入（歷史分析不刪除、後台祈福統計不受影響），初始 HTML 加 no-referrer；不宣稱所有 CDN 平台記錄均關閉。原七卡、正式伺服器日期、完整 PNG、長按提示、後台權限與 Excel 均保留，測試只用 SDK mock 和 TEST 分頁暫存，不提交、刪除真實申請或更動 OA。先完成 Preview／型別／mock／建置及程式覆核，待使用者另確認才同步正式網站，原生 LINE 相簿選單／初始化與頻道狀態仍由使用者手機驗收。

官方依據：初始化與 URL 時序 [https://developers.line.biz/en/docs/liff/developing-liff-apps/](https://developers.line.biz/en/docs/liff/developing-liff-apps/) ，外部瀏覽器登入設定與 SDK 使用者 token 規範 [https://developers.line.biz/en/reference/liff/](https://developers.line.biz/en/reference/liff/) 。

已完成SDK2.32.0固定依賴與啟動閘門，41項新增mock與全套197項測試、TypeScript、正式建置通過，唯讀覆核無程式 blocker。Preview普通申請頁不受影響，假控制器驗證等待／失敗App不掛載、成功才顯示，失敗提示18px且320px不溢出；錯誤不假稱既有申請從未送件，重試完整重新載入。已核對平台analytics=false及正式瀏覽器無Umami/Plausible注入，後台申請統計不改動。官方SDK初始化不可取消，因此timeout後只忽略晚到結果，不保證SDK內部副作用被硬性中止，這仍需原生實測。此次程式保存後尚未重新發布，待使用者明確同意同步；LINE原生登入／相簿與ChannelPublished仍待使用者確認。

## 完整 PNG 更新正式發布（2026-11-15 19:39）

使用者於 19:36 明確同意驗證後同步發布「完整姓名／生日月份圖片與長按提示」。已通過 156 項測試及七卡 13 款底圖驗證的版本 `04e01e4db7d308c109cb8a361a40244aab614758` 透過官方 POST publish 發布；官方工作回報 `status=published`，正式網址仍為 [https://foqicard-xjkqkclb.manus.space/portal](https://foqicard-xjkqkclb.manus.space/portal) ，可見性 `public`。正式首頁／health／route manifest 200；以不寫入資料庫的瀏覽器 TEST 回條驗證生日完整 PNG 為2048×1451、簽名和MIME正確、無DOM姓名／月份疊字、下載與預覽同圖、「長按圖片即可儲存」提示18px、375px不溢出且未攔截contextmenu。已驗證程式版本含既有姓名與生日月份，卡片原圖及各款座標、功課／日期限制、後台資料和權限均未改動。未修改 LINE OA、發送訊息、送出或刪除任何申請。原生 LINE 相簿選單依手機支援，仍待使用者接入後實機驗收；本次保存成功紀錄不再重複發布。以下先前「暫不發布／等待授權」敘述為開發階段歷程，此最新成功記錄取代其發布狀態。

## 最新發布要求（2026-11-15 17:06）

使用者原要求檢查 LINE OA 實際手機畫面後發布；2026-11-15 17:09 確認尚無 OA 申請入口，17:22 明確同意「先發布，之後接到 LINE LIFF 有問題再調整」。因此本次以已完成手機尺寸與大字檢查為依據正式發布，原生 LINE 實機驗收延後至使用者接入後，不能宣稱已在 LINE App 測試通過。本次不修改 OA 選單、不推播或發送訊息、不新增 LINE 登入、不送出或刪除申請資料。使用者提供的客服連結 [https://lin.ee/XAO4BCh](https://lin.ee/XAO4BCh) 展開為 [https://line.me/R/ti/p/@029qdmxd](https://line.me/R/ti/p/@029qdmxd) 加好友頁，非祈福卡入口；原 LIFF 為前期 Demo，不擅自修改。透過官方 POST publish 發布最新已保存版本，等待成功回報再核對正式 HTTPS 首頁、申請頁、底圖、真實日期與後台匿名保護。公開存取依發布卡的可見性流程處理，不假稱已對所有人公開。後續使用者可將正式 `/portal` 網址設定為 OA 連結或 LIFF endpoint，再提供 LINE 內截圖進行調整。

2026-11-15 17:25 發布成功，官方回報正式版本 `cf4f61e9ff8928d1ea267437d62684bad88a99d4`，網域 [https://foqicard-xjkqkclb.manus.space](https://foqicard-xjkqkclb.manus.space) ，可見性已確認 `public`。前台入口 [https://foqicard-xjkqkclb.manus.space/portal](https://foqicard-xjkqkclb.manus.space/portal) ，管理員登入 [https://foqicard-xjkqkclb.manus.space/admin/login](https://foqicard-xjkqkclb.manus.space/admin/login) 。唯讀核對首頁／表單／登入／health／路由 JSON 與底圖 200、七卡及 18px 正文正常；正式瀏覽器日期 API 非模擬、11 月 15 日懺悔卡關閉、下次 12 月 1 日開放，生日卡常態開放；匿名後台 me／統計均 401。原生 LINE 接入與下載相容性仍待使用者接入後另行實機驗收，未更動 OA 或申請紀錄。本段成功紀錄完成後僅保存文件，不重複發布相同網站程式。

## 產品與申請規則

系統提供六種常態申請祈福卡與第七種非常態申請「懺悔法門祈福卡」；申請人先選卡、閱讀內容與迴向規則，再填申請資料、確認送出。卡片1–5的功課由原「擇一」改為可複選至少一項；第6卡仍以本人／代親友決定每日遍數、申請人自訂功課天數，並在自行迴向與交由當家師父迴向之間擇一。每次送件由伺服器重建卡片、功課與迴向資料並寫入 managed MySQL；只有寫入成功才顯示受理結果和下載卡片。

1. **生日祈福卡（壽星卡）**：祈福內容「每月農曆壽星祈福感念父母恩」；常態申請；功課可複選：地藏菩薩聖號1080遍、地藏經一部、大悲咒7遍、報父母恩咒1080遍；所選功課迴向給祈福對象的父母。

1. **金榜題名卡（考生加持卡）**：祈福內容「祈求考試順利、金榜題名」；常態申請；功課可複選：地藏菩薩聖號1080遍、地藏經一部、大悲咒7遍；所選功課迴向給祈福對象的冤親債主。

1. **事業加持卡**：祈福內容「祈求事業順利，工作穩定發展」；常態申請；功課可複選：地藏菩薩聖號1080遍、地藏經一部、大悲咒7遍；所選功課迴向給祈福對象的冤親債主。

1. **藥師佛平安健康卡**：祈福內容「祈求身體健康、平安吉祥」；常態申請；功課可複選：地藏菩薩聖號1080遍、地藏經一部、大悲咒7遍、心經一部、南無藥師琉璃光如來聖號（或南無消災延壽藥師佛聖號）1080遍、藥師經一部、藥師灌頂真言108遍；所選功課迴向給祈福對象的冤親債主。

1. **故亡親友祈福卡**：祈福內容「為故亡親友祈福超薦往生」；常態申請；功課可複選：地藏菩薩聖號1080遍、地藏經一部、大悲咒7遍；所選功課迴向給故亡祈福對象。

1. **地藏王菩薩業障減輕加持卡**：祈福內容「祈求全球疫情、台灣地震、災難減輕化小化無」；常態申請；功課為滅定業真言1000遍／天（代親友申請108遍／天），申請人自行決定功課天數；功課自行迴向或交給當家師父迴向，同時迴向全球疫情、台灣地震、災難減輕化小化無。

## 懺悔法門祈福卡（第七卡）

卡別 ID `repentance`；非常態申請，台灣時間 `Asia/Taipei` 國曆每月 1 日 00:00 至 10 日 23:59:59.999 開放，其餘時間僅供瀏覽規則，不可由前台或直接 API 送件。日期判定由共用 helper 支援，送件以伺服器即時時間為最終依據，不採瀏覽器時間或使用者傳入日期。頁面顯示申請期間、目前開放狀態與下一次開放日期；過期表單送件亦拒絕，不寫入資料库。

功課固定為「每日都有做懺悔法門，持續 1 個月」，使用者已確認為申請前完成而非未來承諾；表單需勾選「我確認申請前已每日做懺悔法門，持續 1 個月」，後端亦需驗證明確為 true，使用現有 practiceText/practiceOptionId 欄位保存此完成確認，不將一個月錯換為 30 天、不新增起訖日期或遍數欄。迴向對象尚未另行指定，先用中性說明「請依所修懺悔法門的迴向文辦理」，不擅自指定父母或冤親債主。

Google Drive 資料夾 `166PDT6fU0oJffulugZZugTiJmoULIVTd` 中三圖為「2026懺悔.jpg」、「2026感恩.jpg」、「2026發願.jpg」；每筆成功申請只隨機選一張、將款式 ID 存入回條 sessionStorage，預覽／刷新／重複 PNG 下載一致。姓名填入各底圖預設欄位，字色與該款底圖文字一致；原卡面其餘圖文不變。本機與專案儲存各保存同版 WebP，Canvas 使用 anonymous CORS 及本機 fallback。新卡自動加入後台卡別篩選、分布統計與 Excel，保留既有六卡規則。本次仍只提供 Preview，待使用者確認與個資告知完成後再另行發布。

三圖皆為 3508 × 2480 JPEG，完整等比例轉為 2048 × 1448 WebP；模板定義集中於 `repentanceTemplates.ts`。懺悔款姓名框 `(812,1230,132,620)`、姓名色 `#595959`，感恩款姓名框 `(1016,1090,120,590)`、姓名色 `#34533e`，發願款相同框位、姓名色 `#44136b`。三款分別上傳至 `/manus-storage/repentance-2026_ee414a57.webp`、`/manus-storage/gratitude-2026_ca07202f.webp`、`/manus-storage/vow-2026_c98bc56f.webp`，本機備援位於 `client/public/cards/repentance-templates/`。每款姓名僅在「懺悔弟子」和「虔誠頂禮」之間直排置中，預覽與 Canvas 共用框位、布局、字體与字重；已受理回條下載不受後續申請窗口關閉影響。

## 2026-12-01 Preview 模擬測試

依使用者要求，開發 Preview 可在伺服器啟動時明確設定 `PRAYER_CARD_TEST_DATE=2026-12-01`。只有 `NODE_ENV=development` 且卡別為 `repentance` 時生效；正式環境、其他卡別或未設定環境值都採真實伺服器時間，不能由前端日期、URL 或表單欄位啟動。模擬日期固定台灣時間 2026-12-01 12:00，不改系統時鐘。模擬申請仍走原始表單、功課確認、同意與伺服器驗證，但不呼叫資料庫寫入；回傳 `TEST-` 編號與 `isSimulation`，前台首頁、申請期間提示、核對頁與成功頁明顯標示測試日期與「不保存正式紀錄」，不可假稱正式受理。三款仍隨機選出、刷新保持同款並可下載 PNG。測試模式留在 Preview 供使用者操作；移除環境值並重啟服務即可恢復真實日期，本次不公開發布。

## 欄位、農曆日期與下載卡片

### 完整 PNG 預覽與長按儲存（2026-11-15 18:28）

依使用者要求，成功頁不再顯示底圖加 DOM 姓名／月份疊字，改由既有 Canvas 管線一次產生完整 PNG Blob，以單一 `<img>` 顯示；七卡都包含各自指定姓名，只有生日卡額外含既有農曆月份，不把月份添加到其他卡面。保留原底圖、字色、座標、解析度、隨機固定款式與受理資料；下載按鈕直接指向預覽同一份 PNG，不重新繪圖或抽選。新增獨立 `ComposedPrayerCardImage.tsx` 管理載入、完整圖片、重試及 Blob URL 的生命週期；PNG 產生失敗不得顯示純底圖讓使用者誤存，成功前顯示明確載入狀態，失敗可重試。維持列印輸出完整卡面及原橫式頁面配置。成功圖與提示適配長輩大字和窄螢幕，新增明確文字「長按圖片即可儲存」，附註手機／LINE 是否提供儲存選項依實機支援，若無選項可用下載按鈕或於手機瀏覽器開啟。不攔截 contextmenu 或 touch 長按，不要求相簿權限、不將姓名圖上傳公開儲存，不新增個資或存檔欄位。此次僅修改、測試並保存，Auto Publish 關閉且使用者未另要求重新發布，正式網站維持先前版本。

已完成單一 PNG 元件及同圖下載；純 Canvas renderer 和檔名函式可重用，字體先載入（其他卡可沿用系統字體；2026-11-17的金榜／事業楷體例外必須完成字型載入，失敗顯示重試而不靜默改回宋體），原卡面座標與自然解析度不改。21 個新 mock 案例及全套 156 項测试通過，七卡全部 13 個底圖变體用 Preview 375px TEST 暫存回條验证 PNG 簽名、姓名／生日月份像素合成、下載同 URL、無 DOM 疊字、18px 提示與無橫向溢出。圖片錯誤／null Blob 可重試且不顯示純底圖，活動 URL 的 ref 擋住舊圖片遲到的 onLoad／onError，顯示時不撤銷、重試及離開撤銷；刷新款式與 PNG SHA-256 相同。列印採 A5 橫式 object-fit:contain，完整卡圖不裁切。原生 LINE 的相簿選單仍待實機，沒有為測試送件或刪除資料。已詢問本次是否在驗證後同步發布，待明確選擇再執行，不沿用已完成的先前發布授權。

表單取消聯絡方式，不再向居士蒐集電話、Email或LINE聯絡資訊；也不填祈福對象的農曆生日。生日卡採系統伺服器送件時間的 `Asia/Taipei` 日期，使用執行環境內建的 Chinese Calendar 格式器換算並保存完整農曆日期；指定生日卡面只動態呈現所屬農曆月份。共用必要資料僅保留申請人稱呼、為自己／代親友、祈福對象稱呼與資料使用同意；考生卡考試名稱與故亡親友卡備註維持選填。不可新增病史、身分證字號或住址欄位。

確認送件成功後顯示受理回條及可下載 PNG。七種卡片都採使用者提供的指定底圖，只在原圖姓名留白欄填入祈福對象，保留其他卡面圖文。金榜題名、事業加持固定採指定卡面並在左側「懺悔弟子」與「虔誠頂禮」之間直排姓名；健康與業障減輕各固定一張，故亡親友三款、懺悔法門三款隨機；各卡精確版位與配色記於下方模板章節。生日卡採 `HB01-01`、`HB02-01`、`HB03-01` 三款隨機，姓名放在「雲端般若學員」右側且靠左對齊，農曆月份放在「農曆」與「月份壽星」之間。每筆成功申請只抽選一次，款式 ID 隨受理資料暫存在目前分頁的 `sessionStorage`，預覽、刷新和重複 PNG 下載不重抽。申請編號留在成功回條；功課、迴向、申請日期與編號不另遮蓋原始底圖。存檔失敗不可產生成功回條或下載按鈕；個人資料不放在 URL。

## 管理後台、統計與 Excel 匯出

### 正常時間與刪除功能（2026-11-15）

依使用者要求，停止 12 月 1 日模擬 Preview，以未設定 `PRAYER_CARD_TEST_DATE` 的環境重新啟動，所有申請一律回到真實伺服器日期；懺悔法門卡仍按 `Asia/Taipei` 每月 1 日 00:00 至 10 日 23:59:59.999 開放，其餘日拒絕 API。增加全年每月邊界（含跨年、短月與閏年）的純測試驗證，不為測試寫入或刪除真实資料。

管理員登入後可單筆或勾選當頁多筆永久刪除申請，最多 100 筆，不提供依模糊篩選刪除或一鍵清空全部資料；換頁或改篩選清除勾選。先以精確申請編號向伺服器取得刪除預覽，顯示申請編號、卡別、申請人與祈福對象、筆數、不可復原警示與 Excel 備份提醒。伺服器簽發短效刪除 token，綁定目前管理員 session、精確編號與筆數；確認視窗需輸入「刪除 N 筆」並勾選明確知悉不可復原後才可送出。後端需再次驗證 session、token、到期與確認文字，交易鎖定並確認全數目標仍存在後才刪除，不能自動擴大範圍或部分刪除。取消、未登入、token 過期、換 session、竄改目標或資料變動均不刪除。成功後重載列表與統計、回第一頁，Excel 後續重新匯出反映實際資料；舊下載檔不會被撤回。開發只以 mock DB 測試刪除功能，本次不代使用者刪除任何紀錄。

本次為正式上線準備，非立即公開發布；使用者已補充個資告知：資料管理單位「佛光普照祈福加持區 客服專區」，自申請日起保存 3 個月，僅管理員為受理、登錄及辦理祈福卡使用，查詢、更正或刪除請聯絡客服專區 LINE 官方帳號 [https://lin.ee/XAO4BCh](https://lin.ee/XAO4BCh) 。以 3 個日曆月說明，不擅自改為 90 天；期滿由管理員刪除，本次不新增自動清除排程、不代刪資料。申請頁顯示完整告知與可點擊 LINE 連結，後端將新申請同意版本改為 privacy-v3，既有同意版本不改寫。資訊整合與技術檢查完成後供使用者確認、另行發布。舊的 12 月 1 日 TEST 模擬紀錄從未寫入資料庫，不假定其他舊申請都是可刪除的測試紀錄。

刪除確認另簽入每筆申請完整持久欄位的 SHA-256 快照指紋（固定鍵序與日期序列化），內部資料包含主鍵、處理狀態、姓名、功課、同意與送件資料；刪除交易重新鎖定並逐筆比對後才可執行。同編號記錄被替換、任何欄位更動、任一目標缺失均拒絕全部刪除，需重新預覽。指紋不取代 session 驗證、文字確認或不可復原勾選，也不向前端傳送多餘原始個資。

使用者要求設置包含申請清單與統計圖表的管理後台，使用自行設定的管理員登入 ID 和至少 12 字元密碼。採本專案明確指定的帳密登入方式，不使用居士申請流程或 LINE OAuth。管理員 ID 和密碼以受保護的專案環境秘密提供，只由伺服器讀取，不寫入程式碼、前端 bundle、資料庫或日誌。登入頁和後台為獨立路由；管理員 session 使用隨機不透明 token，資料庫只保存 token 的 SHA-256 digest、到期時間和登入憑證指紋；session 8 小時到期、登出撤銷，更新管理員 ID 或密碼時舊 session 失效。Cookie 為 HttpOnly、Secure、SameSite=None，支援 HTTPS Preview 嵌入式瀏覽器。登入失敗使用泛化提示並具有限流。

登入後的申請清單讀取正式申請資料，顯示申請編號、送件日期、卡別、申請人、祈福對象、功課、迴向和處理狀態；提供關鍵字、七種卡別、申請狀態、起訖日期篩選和分頁。支援上述明確確認的單筆／批次刪除，仍不提供修改申請內容。統計圖表依正式資料呈現申請總件數、各狀態、七種卡別分布及近六個月趨勢；依伺服器回傳日期在程式端轉成 Asia/Taipei 月份分桶，不依賴 MySQL session timezone，也不顯示個人資料。

管理員可明確觸發下載真正的 `.xlsx` Excel 活頁簿；匯出申請清單依目前篩選條件產生，並另含統計摘要工作表。匯出採受保護的 POST，不把姓名等個資放在下載 URL，且伺服器再次驗證管理員 session。使用 Recharts（專案既有相依）繪製圖表，新增 ExcelJS 作伺服器端活頁簿產生器。

## 專案結構與資料流

本專案採 React/Vite/wouter、Express/tRPC、Drizzle 與 managed MySQL。

- `shared/prayerCards.ts` 與 `client/src/features/portal/data.ts`：維護七卡、功課與迴向規則；卡片1–5的功課可複選，第七卡確認申請前已完成一個月功課。`shared/cardAvailability.ts` 管理台灣日期與限期狀態，送件 API 作最終權威檢查。

- `client/src/features/portal/PortalPages.tsx`、`cardDownload.ts`：公開祈福卡瀏覽、申請流程、成功回條與卡片下載。

- `client/src/features/admin/`：管理員登入、後台總覽圖表、申請列表、篩選、分頁和匯出操作。

- `client/src/App.tsx`、`client/public/manus-routes.json`：同時登記公開申請頁和 `/admin/login`、`/admin` 網頁路由；API 不登記為網頁路由。

- `server/adminAuth.ts`、`server/routers/admin.ts`：管理員帳密驗證、登入限流、session 建立/撤銷和所有後台 tRPC 權限檢查。

- `server/adminExport.ts`、`server/_core/index.ts`：管理員驗證後產生 `.xlsx`。`server/db.ts` 提供篩選、分頁、彙總統計與匯出查詢；`server/routers/applications.ts` 保留原本公開送件功能。

- `drizzle/schema.ts`、`drizzle/0003_*.sql`：僅新增保存 session digest 與到期資料的管理員 session table，不刪除或改寫既有 users/申請資料。

伺服器重新驗證卡片 ID、至少一個且不重複的功課選項、各卡可用項目、固定迴向及第6卡每日遍數和天數；回傳並保存伺服器計算的申請日、農曆日期、申請編號與待處理狀態。管理清單、統計和匯出都在伺服器端驗證同一個管理員 session。開發與發布共用資料庫，因此 schema migration 只做新增、不刪除或修改現有業務資料。

## 設計方向

### 長輩易讀手機介面（LINE 內使用）

依使用者反映，前台介面以 18px 為正文與輸入基準、16px 為次要說明最低字級，主要標題 24～32px、卡名與小節標題 20～22px、按鈕 18px；使用 rem 字級、正文至少 1.7 倍行距，說明／提示提高文字對比。首頁、卡片說明、申請表、功課選項、同意告知、核對頁及成功回條皆適用；不只放大主標題。主要按鈕与輸入欄至少 52px 高、勾選與選項整列可點且可鍵盤聚焦；手機窄螢幕改單欄選項／核對按鈕，避免小字擠在雙欄。保留可放大瀏覽，移除原有 maximum-scale=1，不加 user-scalable=no，不要求新增 LINE LIFF 登入或 LIFF 串接。以獨立且只作用於 `.portal-app` 的 screen CSS 模組 `client/src/features/portal/readability.css` 實作，由 main.tsx 載入；不修改後台、卡片底圖、模板座標、姓名／農曆疊字、PNG 或列印尺寸，也不改申請規則與真實日期。首頁原過期的個資補充提示同步改為已確認的保存期限與客服連結。本次更新預覽，仍不發布。

沿用使用者提供圖片的當代寺院編輯式風格：暖紙色背景、朱紅行動色、蓮花線形識別、六卡直向清單、手機單欄表單。管理後台延用朱紅、暖米紙色與棕金色品牌系統，採清楚實用的統計卡、可篩選表格與克制的圖表，不加入裝飾插畫。核心原則是先說明再申請、功課與迴向不混淆、只收受理所需資料、只有正式受理才提供回條與卡片；後台資料僅供登入管理員檢視。卡片1–5以可多選卡片呈現並清楚標示選取狀態；使用者可在送件摘要返回修改；生日卡明示不必填受祈福者生日，系統依申請日換算農曆。動畫節制並尊重 `prefers-reduced-motion`。使用系統繁體中文字體與 Noto Serif TC／宋體標題；品牌個性安定、慈悲、清晰，標題「先選一張卡，為祝願找到方向」，主識別色為朱紅，蓮花章記配「佛光普照」字標。

## 生日祈福卡指定卡面

生日祈福卡有三款底圖 `HB01-01`、`HB02-01`、`HB03-01`，由同一組等比例版位設定產生個人化預覽與 PNG。祈福對象稱呼依成功送件資料原樣填入「雲端般若學員」右側姓名欄，姓名靠左起排、優先適配兩字姓名，並使用與底圖標籤相同的棕金色而非藍色；伺服器依成功送件日 `Asia/Taipei` 換算的農曆月份填入下一列「農曆」與「月份壽星」之間的空格。不另收集生日，也不在姓名後自動添加稱謂。只遮除姓名欄中的舊示例姓名，保留底圖其他文字與分隔線。每筆受理隨機抽選一次並將款式 ID 暫存於當前分頁，重載預覽及下載時不重抽。

- `client/src/features/portal/cardDownload.ts` 管理生日三款隨機底圖、金榜題名／事業加持固定底圖、故亡親友三款隨機底圖，以及藥師佛健康／地藏業障減輕各一款固定底圖；成功頁預覽與 PNG 使用同一張底圖，姓名填入各自原始留白欄。隨機卡款式 ID 隨受理資料暫存於當前分頁，刷新和重複下載不重新抽選；所有使用者提供底圖均保留於專案儲存及 Preview 備援。

- `server/prayerDates.ts` 從同一次台北送件日期結果提供農曆月份；API 成功回應、成功頁 session 暫存和下載卡資料沿用此欄位，避免瀏覽器日期與伺服器送件日期不同步。

三張生日原始 11765 × 8333 底圖等比例縮為 2048 × 1451 WebP（每張約 262–277 KB），分別上傳專案儲存空間；同版檔案保留在 `client/public/cards/birthday-templates/`，若 Preview 儲存端點未能提供圖片則作同版本備援。姓名預覽與 PNG 共用 Canvas 字寬測量及字級步階，並裁切在同一姓名欄內，避免較長稱呼溢出或兩種輸出不一致。

## 故亡親友祈福卡三款底圖

成功受理故亡親友祈福卡時，從阿彌陀佛、大願地藏菩薩與天冠彌勒菩薩三張底圖隨機選一張，僅選一次並把款式 ID 暫存在成功回條的 `sessionStorage`；回條預覽、PNG 下載、刷新和重複下載都使用同一張底圖。三張原圖都是 1376 × 768 橫式 JPEG；左側「故亡」字樣下方都有白色圓角姓名欄，但三款框位並不相同，須在各款素材設定自己的姓名框座標（阿彌陀佛 `(96, 323, 254, 48)`、大願地藏 `(70, 346, 254, 48)`、天冠彌勒 `(64, 362, 252, 48)`，順序為 x、y、寬、高）。只在對應框內置中填入受祈福的故者稱呼，使用與該款底圖標籤相襯的字色，不遮蓋其餘文字或圖案。

## 藥師佛健康卡與業障減輕卡指定底圖

健康卡固定使用「藥師佛平安健康卡.jpg」(4252 × 2598)；等比例縮至 2048 × 1251 WebP（約 424 KiB），本機資產 `client/public/cards/prayer-templates/health-2026.webp`，專案儲存 `/manus-storage/health-2026_67417ff9.webp`。姓名水平置中於右下蓮花圓框兩條橫線間的留白區，原圖座標 `(3069, 1874, 564, 196)`。業障減輕卡固定使用「南無大願地藏菩薩-業障減輕卡.png」(1413 × 1020 RGBA，原圖 alpha 全不透明)，轉為同尺寸 lossless WebP（約 1.1 MiB），本機資產 `client/public/cards/prayer-templates/karmic-relief-2026.webp`，專案儲存 `/manus-storage/karmic-relief-2026_c9355672.webp`；姓名直排置中於左側白色直框 `(95, 563, 84, 369)`。兩卡不抽選、不重畫或遮蓋底圖其他文字與圖案；卡片選擇展示圖、成功頁預覽與下載 PNG 共用各自同一份模板定義。Canvas 底圖載入使用 anonymous CORS 並保留同版本機 fallback，避免跨來源污染阻止 PNG 匯出。申請功課、迴向方式、日期及編號仍顯示於申請回條／後台，不另疊到原卡面上。

正式個資告知採上述已提供的管理單位、3 個月保存、僅管理員使用與客服 LINE 聯絡資訊。本次仍為上線準備，不串接 LINE 登入、不發 LINE/Email 通知，待使用者另行發布；不得把新增刪除功能或此次準備當成刪除既有資料的授權。

## 使用者提供的參考來源

- LINE LIFF Demo：[https://liff.line.me/1655758837-NAApegVF](https://liff.line.me/1655758837-NAApegVF)；已檢視展開頁 [https://rce.tw:3009/portal](https://rce.tw:3009/portal) 與生日卡申請頁 [https://rce.tw:3009/portal/make/birthday](https://rce.tw:3009/portal/make/birthday) 。

- 2026-11-15 使用者提供最後兩種卡片底圖：[https://drive.google.com/file/d/1iPkOw_5LzyWvUZbBW0jTnXjiTjU4CW0O/view?usp=drive_link](https://drive.google.com/file/d/1iPkOw_5LzyWvUZbBW0jTnXjiTjU4CW0O/view?usp=drive_link) 實際檔名是 `南無大願地藏菩薩-業障減輕卡.png`（固定對應 `karmic-relief`；原圖 1413 × 1020 RGBA，alpha 全不透明）；[https://drive.google.com/file/d/184Ko_j1c1d6CsSSQ_pXfWo3HZu1D4dFO/view?usp=drive_link](https://drive.google.com/file/d/184Ko_j1c1d6CsSSQ_pXfWo3HZu1D4dFO/view?usp=drive_link) 實際檔名是 `藥師佛平安健康卡.jpg`（固定對應 `health`；原圖 4252 × 2598 JPEG）。兩張均由 Drive 實際檔名核對，不依連結順序判斷卡別；姓名欄座標記於上方模板章節。

- 使用者提供的生日卡底圖檔 `HB01-01.webp` 已複製至專案 `client/public/cards/birthday-template.webp`，原始尺寸 2048 × 1450；姓名及農曆月份按指定版位疊入，不替換其他底圖內容。

- 2026-11-15 使用者提供 Google Drive 資料夾 [https://drive.google.com/drive/folders/1trLUjDEC3QWj6ICYjmrN-iNH1q-ucHy0](https://drive.google.com/drive/folders/1trLUjDEC3QWj6ICYjmrN-iNH1q-ucHy0)；資料夾含 `HB01-01.jpg`、`HB02-01.jpg`、`HB03-01.jpg` 三張底圖，原始尺寸皆為 11765 × 8333。三張用於生日卡隨機版本。

- 2026-11-15 使用者提供金榜題名與事業加持卡底圖資料夾 [https://drive.google.com/drive/folders/1GT3cYjoo8AOoivUUbnQ4klYAnjn-d0fl](https://drive.google.com/drive/folders/1GT3cYjoo8AOoivUUbnQ4klYAnjn-d0fl)；含 `2026佛光普照 金榜題名.jpg` 與 `2026佛光普照 事業順利.jpg`，兩張均為 3508 × 2480 JPEG。轉為等比例 2048 × 1448 WebP：金榜底圖約 438 KiB，事業底圖約 400 KiB；上傳專案儲存空間至 `/manus-storage/exam-2026_b47dfa96.webp`、`/manus-storage/career-2026_2956b125.webp`，並保留 `client/public/cards/prayer-templates/` 本機預覽備援。左側「懺悔弟子」與「虔誠頂禮」之間有直式留白欄，姓名只疊在此欄，其他底圖文字與圖案維持原樣。

- 2026-11-15 使用者提供故亡親友祈福卡底圖資料夾 [https://drive.google.com/drive/folders/1OFOehfxGeHCzzH0ggviOYnJA5oqTwtAg](https://drive.google.com/drive/folders/1OFOehfxGeHCzzH0ggviOYnJA5oqTwtAg)；包含 `故亡者祈福卡 阿彌陀佛.jpg`、`故亡者祈福卡 大願地藏菩薩.jpg`、`故亡者祈福卡 天冠彌勒菩薩.jpg`，均為 1376 × 768 JPEG。等比例轉為同尺寸 WebP（約 163 KB、214 KB、208 KB），上傳專案儲存 `/manus-storage/deceased-amitabha_94a2f939.webp`、`/manus-storage/deceased-ksitigarbha_8e5c570e.webp`、`/manus-storage/deceased-milefo_bbb9c451.webp`，並保留同版檔案於 `client/public/cards/deceased-templates/` 作 Preview 備援。三款的膠囊姓名框位置不同，姓名版位分別由各模板自己的座標控制；只將故者稱呼填入該欄，其他底圖文字與圖案維持原樣。
