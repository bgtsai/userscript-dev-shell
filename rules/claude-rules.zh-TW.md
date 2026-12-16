# 用除錯外殼開發 userscript 的約定

工具在 https://github.com/bgtsai/userscript-dev-shell 。把它 clone 到腳本 repo 的旁邊，用完整路徑呼叫裡面的 `dev.js`。指令與設定看它的 README.zh-TW.md。

1. **開工**：改任何 userscript 的第一步是 `node dev.js start <腳本>`。只改 `<repo>-dev` 資料夾裡的那一份，不直接改 main 分支上的正式版。
2. **先想齊標頭**：開始前先想好 `@match`、`@grant`、`@connect`、`@require`、`@run-at`。標頭一變我就要重裝外殼，要告訴我並附上連結。
3. **我說裝好了**：先在你自己的分頁打開控制頁（`https://example.com/userscript-dev-shell`，我的 repo 裡有 `userscript-dev-shell.json` 就照它寫的；顯示錯誤頁也沒關係）、送 `status`，再做別的。沒有回應代表外殼沒裝或沒打開，立刻告訴我。
4. **啟動**：一般模式由你送 `on`。嚴格模式，以及 Claude 自己的網站，一定由我從 Tampermonkey 選單按「開始除錯」。請我按，不要想辦法繞過。
5. **每次開測前**：核對頁面上的版本與指紋等於 `dev.js push` 印出來的，而且狀態是 `latest`。不能在網頁上執行 JavaScript 時，截圖看左下角的標籤：藍色代表有在跑，紅色代表沒有。
6. **測完**：一定到控制頁送 `off`，由我啟動的也一樣，並提醒我重新整理還開著的分頁。
7. **轉正**：全部測完、我也同意了，才執行 `dev.js finish`。
8. **工具印出 STOPPED**：先查原因。除非我同意丟掉 dev 上的內容，否則不要加 `--force`。
9. **會留下真實影響的動作**：測試會送出、刪除、付款、發訊息或大量下載時，先問我。
10. **請我動手之前**：先查那一步你能不能自己做。真的需要我做的，一次講完。

控制頁的指令（`name` 是正式版的 `@name`，`cmd` 是 `status`、`on` 或 `off`）：

```js
document.dispatchEvent(new CustomEvent('debug-shell-control', { detail: JSON.stringify({ name: '腳本名稱', cmd: 'status' }) }));
document.documentElement.dataset.debugShell // 回報；目標網頁只有在除錯中才有
```
