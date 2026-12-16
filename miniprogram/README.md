# 小熊汉字笔顺学习软件 v2.0 · 微信小程序版

纸墨风格的汉字笔顺学习小程序：笔顺查询/动画演示、拼音发音、汉字字帖、字母数字字帖。
渲染核心与网页版完全一致（`utils/core.js` 原样复制自 `web/core.js`，平台无关 Canvas 2D）。

## 导入步骤

1. 打开 **微信开发者工具** → 导入项目 → 选择本 `miniprogram` 目录。
2. AppID 使用测试号（`project.config.json` 已配置 `appid: "touristappid"`，也可直接选「测试号」）。
3. 编译模式为小程序（`compileType: "miniprogram"`），基础库 `latest`。
4. 右上角 **详情 → 本地设置**：勾选 **「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」**（本地字库服务是 http://127.0.0.1，必须勾选）。
5. 编译运行即可。离线字库与拼音音频已内置，**不启动任何服务也能使用全部四个页面的基础功能**。

## 完整字库（9531 字）网络加载

内置离线字库为 282 个常用字（`utils/data-subset.js`）。输入其他汉字时按需网络加载：

- **本地开发**：在仓库的 `bear-hanzi/web/` 目录运行：

  ```
  python -m http.server 8686
  ```

  小程序通过 `utils/config.js` 的 `baseURL: 'http://127.0.0.1:8686'` 请求
  `/data/chars/<字>.json`（开发者工具模拟器可直接访问本机回环地址）。

- **真机预览/发布**：真机无法访问开发机的 127.0.0.1。请把 `web/data/chars/`
  部署到任意 **HTTPS** 静态托管（对象存储/静态网站均可），然后修改
  `utils/config.js` 的 `baseURL`，并在小程序后台配置 request 合法域名。

- 加载成功的字会写入本地持久缓存（`USER_DATA_PATH/hzcache/`），下次离线可用；
  网络失败的字归入缺失清单：笔顺页提示「字库暂未收录」，字帖页自动用系统楷体兜底显示。

## 四个页面

| Tab | 功能 |
| --- | --- |
| 笔顺 | 输入汉字查笔顺拆分表（跟随式/笔画式/描红 × 田字格/米字格/无）；动画演示（沿中线逐笔写出，每笔 360~1300ms，笔间停 240ms）与逐笔显示（每秒一整笔）；播放/暂停/重播；多字上一个/下一个；预设色板（字色/描红色/框色）；专注模式全屏；保存图片到相册 |
| 拼音 | 声母 23 / 韵母 24 / 整体认读 16，共 63 个内置发音（`assets/audio/`，ü→v 命名），点击播放、播放中高亮 |
| 字帖 | 输入汉字生成 A4 字帖（794×1123 逻辑尺寸）：每字行数/描红行数、首字范、页码、单面/双面、田字格/米字格/无、字号 48/60/72/96；矢量楷体字形，缺字系统字体兜底；翻页预览、保存当前页到相册 |
| 字母数字 | 大写 A-Z / 小写 a-z / 数字 0-9 勾选组合，其余字帖控件同上；系统楷体（KaiTi）渲染 |

## 目录结构

```
miniprogram/
├── project.config.json / sitemap.json
├── app.js / app.json / app.wxss        # 入口、tabBar、纸墨风全局样式
├── utils/
│   ├── core.js          # 渲染核心（与 web/core.js 逐字节一致）
│   ├── data-subset.js   # 离线字库 282 字 {s:[SVG路径], m:[中线点集]}
│   ├── data.js          # ensureChars：subset→内存→文件缓存→网络，并发去重
│   ├── config.js        # baseURL
│   ├── copybook-page.js # 字帖页面工厂（zitie/engnum 共用）
│   └── save-image.js    # 画布导出→相册（授权拒绝降级预览）
├── pages/bishun|pinyin|zitie|engnum/   # 各页 js/json/wxml/wxss
└── assets/audio/*.mp3                  # 63 个拼音发音
```

## 已知限制（相对网页版）

- **批量导出/打印**：小程序无文件系统批量下载与打印 API，以「逐页保存到相册」代替；
  保存后可在系统相册/打印服务中打印。导出分辨率为画布实际像素（屏宽×dpr）。
- **颜色选择**：用预设色板按钮代替原生取色器；字帖页格线固定橄榄色、描红固定浅灰。
- **字体选择与 X/Y 微调**：字帖页简化为固定楷体（矢量字形优先，缺字系统字体），未提供字体下拉与偏移滑杆。
- **全屏**：以「专注模式」（隐藏控制区、画布撑满屏幕）代替浏览器 Fullscreen API。
- 真机使用完整字库需 HTTPS 托管（见上文）；开发者工具中 http://127.0.0.1 需勾选「不校验合法域名」。

## 验证记录

- 全部 11 个 .js 通过 `node --check` 语法校验。
- Node 临时脚本验证（39 项断言全部通过）：core 可 require；subset 282 字 s/m 对齐；
  layoutSheet 尺寸/格子数公式；renderSheet/renderAnimFrame 三种拆分模式（mock ctx）；
  layoutCopybook 分页/首字范/描红行/空行、双面页码、缺字 fillText 兜底、字母数字 font 模式；
  data.js 的 subset 命中、网络格式转换、持久缓存写入与冷启动读取、404 归入 missing、并发去重。
- 主包体积 ≈ 0.85 MB（< 2 MB）：subset 627 KB + 音频 204 KB（63 个，无缺失）+ 代码。