[Switch to English](README.md)

# userscript-dev-shell

讓 Claude 修改、測試你的 Tampermonkey 腳本，不用每一版都由你按一次安裝確認。

你只要安裝一次小小的**除錯外殼**。它平常什麼都不做；啟動後，每次開網頁都執行 `dev` 分支上的最新版，正式版自動讓位。使用你腳本的其他人不會收到半成品。

> [!CAUTION]
> **安裝任何東西之前先讀這段。**
>
> 除錯啟動中，推到 `dev` 分支的程式會直接在**你已登入的網站**執行，**而且不會提示**。能推送腳本 repo 的人，就能在你的瀏覽器執行程式。
>
> 這個風險本來就有：Tampermonkey 平常也會在背景更新一般的腳本，同樣不會提示，除錯只是讓它立刻生效。兩者真正的防線都是**誰能推送**：
>
> - GitHub 帳號開啟兩步驟驗證。
> - 權杖與應用程式只給需要的 repo。
> - 留意還有誰能推送那個 repo。

這是參考版，請當成起點自行修改，不保證會跟著更新。自動測試是在 Chromium 裡用模擬的 Tampermonkey 功能跑的。開始除錯、執行、結束除錯，以及正式版讓位，也在 Chrome 用真實的 Tampermonkey 試過；其他瀏覽器還沒試過。

## 需要什麼

- Chrome 與 [Tampermonkey](https://www.tampermonkey.net/)
- 能執行指令、推送 GitHub 的 Claude，例如 Claude Code
- Claude in Chrome，讓 Claude 能開網頁、看結果
- Claude 工作的環境要有 Node.js 與 git

## 設定

1. 把下一節的規則交給你的 Claude。規則會叫它 clone 這個 repo、直接使用裡面的工具，你不用自己留一份。
2. 可選：在腳本的 repo 加一個設定檔（見下面）。

Claude 會執行這個 repo 的程式，也會把它放進你的外殼。不想受這裡日後的修改影響，就 fork 一份，把規則裡的網址換成你的。

## 跟你的 Claude 約定規則

這個工具要 Claude 照固定流程做才有用：改對的那一份、核對實際在跑的是哪一版、測完關掉除錯。Claude 自己不會知道這些。

把 [rules/claude-rules.zh-TW.md](rules/claude-rules.zh-TW.md) 整份複製，放到下面**其中一個**地方：

| 放哪裡 | 適合 |
|---|---|
| Claude Project 的指示 | 腳本的工作都放在同一個 Project |
| 腳本 repo 根目錄的 `CLAUDE.md` | 你用 Claude Code |
| 對話的第一則訊息 | 先試一次看看 |

## 平常怎麼用

| 時機 | 指令 | 做什麼 |
|---|---|---|
| 第一步 | `node dev.js start <腳本>` | 把腳本從 `main` 複製到 `dev`，並在旁邊產生外殼 |
| 每次改完 | `node dev.js push <腳本> "說明"` | 推到 `dev`。外殼有變時會印出安裝連結 |
| 全部測完 | `node dev.js finish <腳本> "說明"` | 讓 `main` 的檔案跟 `dev` 一模一樣 |
| 隨時 | `node dev.js status <腳本>` | 兩邊是否相同 |

`<腳本>` 是腳本在它自己 repo 裡的路徑。要改的那一份在隔壁的 `<repo>-dev` 資料夾。外殼是 `dev` 分支上、腳本旁邊的 `.debug.user.js`，不會出現在 `main`。公開的 repo 別人看得到它，但沒有理由要裝。

外殼在第一次，以及腳本標頭有變時，需要由你安裝。外殼與正式版都一直開著就好。

正式版要有一小段程式才會讓位。`dev.js` 會印出填好名稱的版本，沒有的話 `finish` 會拒絕。`finish` 也會檢查 `@updateURL`、`@downloadURL` 是否指向 `main` 的同一個檔案。

除錯中，網頁左下角會顯示版本與程式的指紋。紅色代表沒有正常執行，並寫出原因。最後一次啟動的 12 小時後會自動結束。

### 用示範腳本試試看

把 [demo/hello.user.js](demo/hello.user.js) 複製到你的某個腳本 repo，換掉標頭裡的兩個網址，推到 `main`，再請 Claude 改方塊裡的文字。

## 兩種模式

| | 一般 | 嚴格 |
|---|---|---|
| 啟動 | Claude 從控制頁啟動 | 只有你能從 Tampermonkey 選單啟動 |
| 結束 | Claude 或你 | Claude 或你 |

**控制頁**是一個你平常不會用到的網址。外殼只在那裡接受指令，所以別的網站沒辦法啟動除錯。那個網址顯示錯誤頁也沒關係。

Claude 自己的網站（`claude.ai`、`claude.com`、`anthropic.com`、`claudeusercontent.com`）**固定是嚴格模式，沒有設定可以關掉**，否則 Claude 就能在你的 Claude 帳號裡執行自己寫的程式。其他敏感網站，例如網路銀行、信箱，請加進 `strictSites`。

除錯結束時，還開著的分頁標籤會改成「已除錯完畢」，不會自動重新整理，打到一半的內容不會不見。你自己重新整理後就會換回正式版。

## 設定檔

每一項都有預設值。要改的話，在腳本 repo 的根目錄放一個 `userscript-dev-shell.json`，例如：

```json
{ "strictSites": ["mail.example"], "language": "zh-TW" }
```

| 設定 | 意思 |
|---|---|
| `controlPage` | 控制頁的網址，`https://` 開頭，不含 `?` 或 `#`。預設 `https://example.com/userscript-dev-shell` |
| `mode` | `normal` 一般；`strict` 讓所有網站都用嚴格模式 |
| `strictSites` | 另外要嚴格的網站，例如 `["bank.example"]`，子網域也算。公開的 repo 大家都看得到這份清單，不想寫出網站名稱就用 `"mode": "strict"` |
| `language` | 外殼名稱、選單與標籤的語言：`en`（預設）或 `zh-TW` |
| `mainBranch`、`devBranch` | 腳本 repo 的分支名稱 |

改設定後，每支腳本都要再 `push` 一次、重裝外殼。**重裝之前，已安裝的外殼仍照舊設定執行，包括舊的嚴格清單。**

## 限制

- 不支援 `@grant none` 的腳本。
- 外殼有自己的 `GM_getValue` 儲存空間，設定值跟正式版分開。`GM_info` 是外殼的資料。
- 有些網站禁止 `eval`，這時改用插入頁面指令碼的方式執行，只有在網頁自己的程式開始之前才安全。執行得比較晚的腳本（`document-idle`）在這種網站會被拒絕，Claude 自己的網站除外。
- `dev` 分支由工具建立，只放腳本。你原本就有的 `dev` 分支不會被動到，請用 `devBranch` 換個名稱。

## 測試

```sh
npm install
npx playwright install chromium
npm test
npm run mutants   # 故意改壞外殼，確認測試抓得到
```

## 授權

[MIT](LICENSE)
