# 小熊汉字笔顺 · 复刻版（网页 + 微信小程序）

复刻自 Windows 软件《小熊汉字笔顺学习软件 v2.0》（Delphi 原生程序），重制为**纯网页版**与**微信小程序版**，功能对齐原版四大模块，可离线使用。

![主界面](screenshots/shot-main.png)

## 一、功能对照

| 原版功能 | 复刻实现 |
| --- | --- |
| 学汉字笔顺：输入汉字查笔顺，上一个/下一个 | ✅ 支持多字输入、逐字导航，收录 **9531 个汉字**（开源楷体矢量笔顺） |
| 拆分方式：跟随式 / 笔画式 / 描红 | ✅ 三种模式完整复刻 |
| 装饰边框：田字格 / 米字格 / 无，外实里虚，框颜色 | ✅ 另加「全实线 / 全虚线」线型 |
| 字颜色 / 描红色 / 字横竖间距 / 字号 / 每行个数 / 显示汉字轮廓 | ✅ 全部可调，实时重绘 |
| 查询类型：笔顺查询 / 动画演示 / 逐笔显示 | ✅ 动画沿笔画中线逐笔「书写」，逐笔显示每秒一笔，可暂停/重播 |
| 保存为图片：bmp / jpg / png，96 / 300 / 600 dpi | ✅ 纯前端编码 BMP，png 透明底、jpg/bmp 白底 |
| 批量导出（选定字或全部汉字） | ✅ 打包为 ZIP 下载（全部 9531 字亦可，带进度条） |
| 全屏模式 | ✅ 浏览器原生全屏 |
| 拼音字母：声母/韵母/整体认读，点击发音 | ✅ 63 个按键，内置真人音质 mp3（无音频时自动降级浏览器语音） |
| 汉字字帖：A4 整版、首字范、描红行、每字行数、页码、单/双面、字体微调、打印 | ✅ A4 排版引擎 + 预览翻页 + 高 dpi 导出 ZIP + 浏览器打印 |
| 字母/数字字帖 | ✅ 大写/小写/数字可选，同一排版引擎 |

## 二、网页版使用

**直接双击 `web/index.html` 即可**（无需服务器、无需联网）：

- 字库按 Unicode 分块（32 块）按需加载，查哪个字加载哪块，已加载的缓存于内存；
- 托管在 GitHub Pages 时，字库分块自动回退到 jsDelivr 镜像（8 秒超时逐源重试），国内慢网络也能正常加载；本地/离线仍优先相对路径；
- 默认示例「少年强则国强」，回车或点「查笔顺」查询；
- 字帖页修改任意参数即时重排；「打印」按钮走浏览器打印（A4 无边距）；
- URL 参数可直达视图，便于分享：`index.html#tab=zitie`、`#tab=bishun&q=你好&mode=anim&split=trace`。

也可用任意静态服务器托管（供小程序取数）：

```powershell
cd web
python -m http.server 8686
```

## 三、微信小程序版

见 [miniprogram/README.md](miniprogram/README.md)。要点：

- 微信开发者工具导入 `miniprogram/` 目录（测试号即可），详情勾选「不校验合法域名」；
- 内置 282 个常用字离线字库 + 63 个拼音音频，开箱即用；
- 完整 9531 字通过 `utils/config.js` 的 `baseURL` 从静态服务按需加载（本地 `python -m http.server 8686` 或部署 `web/data/chars/` 到任意 HTTPS 托管），加载后写入本地文件缓存；
- 渲染核心 `utils/core.js` 与网页版**同一份代码**（Canvas 2D，不依赖 DOM/Path2D）。

## 四、目录结构

```
bear-hanzi/
├─ web/                    网页版（双击 index.html 离线可用）
│  ├─ index.html / style.css / app.js
│  ├─ core.js              平台无关渲染核心（小程序共用）
│  ├─ audio/*.mp3          63 个拼音发音
│  └─ data/
│     ├─ index.js          字→分块索引（9531 字）
│     ├─ chunk-00..31.js   网页版按需字库
│     └─ chars/*.json      单字 JSON（小程序/服务器模式）
├─ miniprogram/            微信小程序版
├─ screenshots/            运行截图
├─ build-data.js / build-chunks.js / build-subset.js   字库构建脚本
├─ gen_audio.py            拼音音频生成脚本（百度公开 TTS）
├─ smoke-test.js           渲染核心 Node 冒烟测试
├─ licenses/               Arphic 数据授权原文 + 上游 README + 授权说明
└─ LICENSE                 代码 MIT 许可
```

本地另有 `chm2/`、`help.chm`（原版帮助解包，仅供参考）、`src-data/`（上游数据包）、
`dist/`（打包产物），均已列入 `.gitignore`，**不随仓库发布**（原因见第七节）。

## 五、数据与授权

- 笔画矢量与笔顺中线：**makemeahanzi / hanzi-writer-data**（Arphic Public License，楷体风格），源自文鼎公共授权字体，可自由使用与再分发；授权原文见 [licenses/ARPHICPL.TXT](licenses/ARPHICPL.TXT)。
- 项目自身代码：MIT 许可（[LICENSE](LICENSE)）。
- 拼音音频：由百度公开 TTS 接口合成（教学读音同音字：声母读呼读音 b→玻…，韵母读本音）。
- 原软件为 Delphi + UPX 打包的 Windows 程序，其内嵌字库未提取；复刻采用上述开源字库，字形风格与原版一致（楷体），覆盖范围更广。
- 本复刻仅供学习交流，原软件版权归原作者。

## 六、已知差异

- 原版「批量导出到文件夹」在网页中以 ZIP 下载代替（浏览器安全模型所致）；小程序中以逐页保存到相册代替打印/批量导出。
- 字帖「字体」选项：网页/小程序均提供「标准楷体(矢量)」+ 系统字体（楷体/宋体/黑体/仿宋）；系统字体效果取决于设备已安装字体。
- 拼音发音优先内置 mp3；网页端 mp3 缺失时降级为浏览器 Web Speech（需系统中文语音）。

## 七、发布到 GitHub

仓库内容即本目录（`.gitignore` 已排除下列本地资料）：

| 排除项 | 原因 |
| --- | --- |
| `chm2/`、`help.chm` | 原版软件的帮助文档与图片，**版权归原作者**，不宜公开再分发，仅本地参考 |
| `src-data/` | 上游 hanzi-writer-data 数据包（12.9MB），可随时重新下载，无需入库 |
| `dist/` | zip 打包产物，与仓库内容重复 |

发布命令（在本目录执行）：

```powershell
git init
git add .
git commit -m "小熊汉字笔顺复刻版：网页 + 微信小程序"
git remote add origin https://github.com/<你的用户名>/bear-hanzi.git
git push -u origin main
```

> 提示：commit 会带上你的 git 邮箱。若不想公开真实邮箱，先在 GitHub
> Settings → Emails 启用 「Keep my email addresses private」，再
> `git config user.email "<用户名>@users.noreply.github.com"`。

**用 GitHub Pages 托管网页版（顺带解决小程序真机字库）**：

1. 仓库 Settings → Pages → Source 选 `main` 分支根目录，保存；
2. 网页版地址即 `https://<用户名>.github.io/bear-hanzi/web/`（纯静态，直接可用）；
3. 小程序真机使用完整字库：把 `miniprogram/utils/config.js` 的 `baseURL` 改为
   `https://<用户名>.github.io/bear-hanzi/web`，并在小程序后台把该域名加入
   request 合法域名（GitHub Pages 自带 HTTPS，无需自己搭服务器）。

**数据/音频再生**（仓库已含全部成品数据，一般不需要）：

```powershell
# 字库：下载上游数据包 → 解包 → 构建
python -c "import urllib.request; urllib.request.urlretrieve('https://registry.npmmirror.com/hanzi-writer-data/-/hanzi-writer-data-2.0.1.tgz', 'src-data/hwd.tgz')"
tar -xzf src-data/hwd.tgz -C src-data/hwd
node build-data.js; node build-chunks.js; node build-subset.js
# 拼音音频（百度公开 TTS，需联网）
python gen_audio.py
```
