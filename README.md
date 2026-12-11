# 黄骅尖子顶（打娘娘）跨端手机 App

河北沧州黄骅地道传统扑克玩法，支持 **3 / 4 / 5 / 6 人局自选**、**好友建房联机（缺人补智能 AI）**、**经典墨绿牌桌与红五/启炸特效音效**，内置 **高清 iPhone / 安卓桌面图标**、**公网一键部署配置** 以及 **Capacitor iOS / Android 原生打包工程**。

---

## 一、部署到公网（让苹果 + 安卓好友用 4G/5G 随时联机）

项目已包含 `Dockerfile`、`render.yaml` 以及不含依赖的轻量压缩包 `jianziding-cloud-deploy.zip`。

### 方式 A：Zeabur 一键上线（中文界面、香港/东京节点，国内访问顺畅）
1. 打开 [https://zeabur.com](https://zeabur.com) 用 GitHub 或邮箱登录，新建项目（地区建议选香港或东京）。
2. 选择 **部署新服务 → 上传代码（或连接 GitHub 仓库）**，直接上传 `jianziding-cloud-deploy.zip`（或推送本仓库到 GitHub）。
3. Zeabur 会自动识别 `Dockerfile` 并完成构建运行。
4. 在服务页面点 **Networking → Generate Domain**，获得你的专属公网网址（如 `https://jianziding.zeabur.app`）。

### 方式 B：Render 免费部署
1. 把本文件夹传到 GitHub 新建仓库。
2. 打开 [https://render.com](https://render.com) → **New → Blueprint** → 选择刚建的仓库。
3. Render 会自动读取 `render.yaml` 免费上线并分配 `https://xxx.onrender.com`。

### 公网网址上线后，手机如何安装？
- **iPhone（苹果手机）**：用自带 **Safari** 打开公网网址 → 点底部 **分享按钮** → **添加到主屏幕** → 桌面立刻出现高清红五图标，全屏运行如原生 App。
- **安卓手机**：用浏览器打开公网网址 → 点菜单 **安装应用 / 添加到主屏幕** 即可；如果需要微信转发的 `.apk` 安装包，看下面第二节。

---

## 二、生成直连公网的安卓 `.apk` 安装包

拿到上面的公网网址（如 `https://jianziding.zeabur.app`）后，有两种方式导出直接连该公网服务器的 `.apk`：

### 方式 1：GitHub 云端自动打包（电脑零安装，推荐）
1. 项目已内置 `.github/workflows/build-android-apk.yml`。
2. 在你的 GitHub 仓库顶部点 **Actions → Build Android APK (黄骅尖子顶) → Run workflow**。
3. 在 `server_url` 输入框填入你的公网网址（例如 `https://jianziding.zeabur.app`）并点击运行。
4. 约 3 分钟后在页面底部 **Artifacts** 下载 `huanghua-jianziding-android-apk`，解压出 `.apk` 发微信给安卓朋友点一下即可安装畅玩！

### 方式 2：本机编译导出
```bash
export PATH="$PWD/.local-node/bin:$PATH"
VITE_DEFAULT_SERVER_URL=https://你的公网域名 npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
# 生成的安装包位于 android/app/build/outputs/apk/debug/app-debug.apk
```

---

## 三、在家同 Wi-Fi 快速体验（无需部署）

```bash
cd /Users/istsign/.gemini/antigravity/scratch/jianziding
./start.sh
```

启动后终端会打印本机和手机同 Wi-Fi 访问地址，打开建房并点「面对面扫码进房」即可同桌开黑。
