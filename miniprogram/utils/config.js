/* 完整字库静态服务地址：指向 bear-hanzi/web/ 目录。
 * 本地开发：在 web/ 目录运行  python -m http.server 8686
 * 真机/发布：把 web/data/chars 部署到任意 HTTPS 静态托管后修改 baseURL，
 * 并在小程序后台配置 request 合法域名（开发工具可勾选「不校验合法域名」）。 */
'use strict';
module.exports = {
  baseURL: 'http://127.0.0.1:8686'
};