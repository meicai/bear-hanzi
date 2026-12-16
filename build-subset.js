// Build offline demo subset for the WeChat mini-program (~150 common chars).
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'web', 'data');
const chars = [...'一二三四五六七八九十百千万上下左右大小多少人口手足耳目日月水火山石田土风雨云电星雪花草树木鸟鱼虫马牛羊猫狗鸡鸭鹅兔瓜豆米麦茶饭菜肉蛋奶糖爸妈哥姐弟妹我你他她它们的好是了在不和有这那天地人心少年强则国学习写字笔画顺序春夏秋冬东南西北前后里外开关门窗户床桌椅书纸笔砚红黄蓝绿白黑青紫金银铜铁刀剑弓矛盾兵文武诗书画歌词曲音乐歌舞跑跳走飞游泳爬站坐卧睡醒吃喝穿脱洗刷扫擦推拉提抬抱扔打拍抓握捏折剪贴缝编织绳线布帛丝绸棉麻毛皮革塑料玻璃陶瓷砖瓦泥沙水土岩石山峰岭谷川江河湖海洋波浪涛潮汐溪流泉瀑布岛屿岸滩崖洞窟窿缝隙孔隙窍穴窝巢笼栏圈舍棚屋宇殿堂楼阁亭台榭廊桥路街道巷胡同城乡村镇国家天下世界宇宙洪荒阴阳乾坤'];
const uniq = [...new Set(chars)];
// load all chunks
const data = {};
for (let i = 0; i < 32; i++) {
  const f = path.join(OUT, `chunk-${String(i).padStart(2, '0')}.js`);
  const src = fs.readFileSync(f, 'utf8');
  const json = src.slice(src.indexOf(',') + 1, src.lastIndexOf(')'));
  Object.assign(data, JSON.parse(json));
}
const subset = {};
const missing = [];
for (const ch of uniq) { if (data[ch]) subset[ch] = data[ch]; else missing.push(ch); }
const js = '/* 离线演示字库（常用字subset），完整字库走网络加载 */\nmodule.exports = ' + JSON.stringify(subset) + ';';
const dst = path.join(__dirname, 'miniprogram', 'utils');
fs.mkdirSync(dst, { recursive: true });
fs.writeFileSync(path.join(dst, 'data-subset.js'), js);
console.log('subset chars:', Object.keys(subset).length, 'missing:', missing.join(''), 'bytes:', js.length);