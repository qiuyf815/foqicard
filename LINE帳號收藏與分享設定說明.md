# LINE 帳號收藏與完整祈福卡分享

## 目前狀態

本次已依「LINE 帳號收藏＋分享完整卡片」方案實作並正式發布，最後 HTTP 防快取標頭補強版本為 `20b7097096b0f4cb72bd9697791bc9409325ca81`。OA／LIFF 網址不變，正式網站 https://foqicard-xjkqkclb.manus.space/portal 。已核對健康端點、正式版本與匿名私人資料拒絕，原生 LINE App 的登入、好友選擇及圖片接收仍需使用者手機驗收，不能把程式 mock 測試當成已完成實機測試。

251 項測試、TypeScript 與正式建置通過，包含真正 Express/tRPC 傳輸層的私人標頭及混合 batch；三張新表及索引已安全新增，沒有假 LINE 收藏或改寫原申請紀錄。375px 假 controller 已驗證同 PNG／月份／款式、分享取消與撤銷重試、空列表和移除確認。使用者已在 2026-11-16 07:45 確認啟用 shareTargetPicker，不須重複啟用；仍請確認 openid／Published 保持正確。

## 您需要配合的 LINE Developers 設定

登入 [LINE Developers Console](https://developers.line.biz/console/)，選擇現有 LINE Login Channel「佛光普照客服祈福卡片」，進入 **LIFF** 分頁，選取既有應用程式。

| 設定 | 正確內容／操作 |
| --- | --- |
| Channel ID | `2012620813` |
| LIFF ID | `2012620813-SVJWKIRl`（最後一字為小寫英文字母 l） |
| LIFF URL | https://liff.line.me/2012620813-SVJWKIRl |
| Size | 維持 **Full** |
| Endpoint URL | 維持 `https://foqicard-xjkqkclb.manus.space/portal` |
| Scopes | 保留 **openid**；本功能不需要另加 profile 或 chat_message.write |
| shareTargetPicker | 在 LIFF 頁面啟用；需由您親自閱讀並同意 LINE 顯示的使用條款 |
| Channel status | 確認是 **Published**，否則一般居士可能無法開啟 |
| OA「申請祈福卡」按鈕 | 原 LIFF URL 不變，不用重新建立 LIFF 或更換網址 |

**不用把 Channel Secret、Access Token、個人登入資料傳給我們。** 也不需要讓居士填電話、Email 或另外設定帳號密碼。

## 原本程式與新的帳號收藏差別

原本 `liffBootstrap` 只負責初始化 LINE SDK。成功回條的 `sessionStorage` 暫存，只能讓同一瀏覽器分頁刷新後保留姓名、月份及隨機選中的款式；原申請資料表並沒有建立 LINE 帳號收藏歸屬。單純把卡片寫入 localStorage，無法安全確認帳號，也不能可靠地跨手機同步。

新流程為：

**居士主動按收藏／開啟我的卡片 → LIFF 提供短效 ID token → 經 HTTPS 專用 header 送至網站伺服器 → 伺服器向 LINE 官方驗證 issuer、Channel audience 與到期時間 → 從驗證後的 sub 產生 SHA-256 帳號鍵 → 只讀寫該帳號的私人收藏。**

網站不把原始 ID token 放入 localStorage、網址、資料庫或應用程式日誌。資料庫保存的是帳號識別鍵的摘要，不保存 LINE 暱稱、電話、Email 或好友名單。換手機後只要使用同一 LINE 帳號，便會對應到相同的收藏歸屬。

## 居士如何使用

### 加入我的卡片

1. 從 LINE OA「申請祈福卡」按鈕進入，完成申請。
2. 在完整 PNG 圖片下方按 **加入我的卡片**。
3. 閱讀保存說明，按 **同意並加入收藏**。
4. 由上方 **我的卡片** 入口查看，或再次下載、長按保存、分享。

收藏保存的是當時合成的完整 PNG 原始內容，包括姓名、生日卡農曆月份與已選款式；不重新抽選，也不再次送出申請。同一帳號、同一申請及同一圖片不重複收藏；圖片內容不同會拒絕覆寫既有收藏。

收藏自加入日起有效 **3 個日曆月**，以台灣時間計算並處理月底與閏年。到期後停止讀取，服務於該帳號操作時清理過期資料；不是無人操作也保證即時執行的每日排程。移除收藏需確認，**不撤回原祈福卡申請，也不刪除好友先前保存的圖片**。

### 分享給好友

1. 在成功回條或已收藏卡片下方按 **分享給好友**。
2. 閱讀「好友可看見姓名、保存或再轉傳」說明。
3. 按 **選擇好友並分享**，在 LINE 中親自選擇收件者並確認。

分享內容是**完整卡片圖片**，不是只傳申請網址。網站使用最多有效 **24 小時**的圖片能力連結，讓 LINE 取得完整 PNG 與縮圖；不公開整個收藏資料夾，也不永久公開姓名圖片。未收藏的卡片可直接分享，只建立臨時副本，不會強制加入收藏。

取消或失敗不顯示分享成功，會撤銷本次連結、清理未收藏的臨時副本；若網路或登入失效導致撤銷未確認，會清楚顯示 **重新撤銷分享連結**，而不是假稱已刪除。連結到期或撤銷，不能撤回好友／LINE 已取得或另存的副本。

不支援好友選擇器、不是 LINE 內開啟、或尚未完成設定時，仍可用既有下載按鈕保存完整 PNG，再自行傳給好友。

## 新增資料範圍

| 新資料表 | 用途 |
| --- | --- |
| prayer_user_cards | 帳號私人收藏：必要卡面資料、原始 PNG、縮圖、摘要、同意版本及時間、到期日 |
| prayer_user_card_share_temporary | 未收藏卡片分享的短效臨時副本 |
| prayer_user_card_shares | 分享能力票據摘要、來源、同意紀錄與到期日 |

三張表與原申請、管理員 session 和 Manus 使用者資料分開；沒有用匿名申請編號直接讀回其他人的卡片。圖片由需帳號權限的 HTTP 端點提供，好友分享則只接受有效的短效能力票據。收藏 PNG 上限 5 MiB，保留原始位元組；JPEG 縮圖最長邊 600px，不替代完整卡片。

## 新版發布後的手機驗收

- 先以您自己的 LINE 帳號測試收藏，再用同一帳號另一台手機確認能查看。
- 換另一個 LINE 帳號後重新從 OA 按鈕開啟（不沿用前帳號舊分頁），確認看不到前一帳號的私人收藏。
- 生日、故亡與懺悔卡確認收藏後款式不變；生日卡月份不改成再次開啟當天的月份。
- 分享時先選您控制的測試聊天對象；確認真正收到完整圖片，再測試取消。
- 長按、下載、再次分享及移除收藏分別測試；個人資料請遮蔽後再提供截圖。

測試好友分享需要您親自在手機選擇收件者；我們未代選好友、未代發訊息，也未刪除原申請紀錄。

## 官方依據與可重複使用技能

- [LIFF 開發與 shareTargetPicker 設定](https://developers.line.biz/en/docs/liff/developing-liff-apps/)
- [LIFF API 參考](https://developers.line.biz/en/reference/liff/)
- [LINE ID token 官方驗證](https://developers.line.biz/en/docs/line-login/verify-id-token/)

本次流程另整理為 `line-liff-card-collection-share` 技能，包含初始化、私人所有權、保存期限、短效分享、mock 測試及安全發布的步驟。技能交付後可加入 My Skills；本機建立成功不代表已自動安裝到您的 My Skills。
