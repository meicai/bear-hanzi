/* 完整字库静态服务地址：指向 bear-hanzi/web/ 目录。
 * 本地开发：在 web/ 目录运行  python -m http.server 8686
 * 真机/发布（二选一，均需 HTTPS 并在小程序后台配置 request 合法域名）：
 *   1) GitHub Pages：https://meicai.github.io/bear-hanzi/web
 *   2) jsDelivr 镜像（国内网络通常更快）：
 *      https://cdn.jsdelivr.net/gh/meicai/bear-hanzi@main/web
 * 开发工具可勾选「不校验合法域名」。 */
'use strict';
module.exports = {
  baseURL: 'http://127.0.0.1:8686'
};