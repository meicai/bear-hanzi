/* ============================================================
 * 页面 2：拼音字母（声母 23 / 韵母 24 / 整体认读 16）
 * 点击播放内置音频 /assets/audio/<key>.mp3（ü→v）
 * ============================================================ */
'use strict';
var GROUPS = [
  { name: '声母', items: ['b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'zh', 'ch', 'sh', 'r', 'z', 'c', 's', 'y', 'w'] },
  { name: '韵母', items: ['a', 'o', 'e', 'i', 'u', 'ü', 'ai', 'ei', 'ui', 'ao', 'ou', 'iu', 'ie', 'üe', 'er', 'an', 'en', 'in', 'un', 'ün', 'ang', 'eng', 'ing', 'ong'] },
  { name: '整体认读', items: ['zhi', 'chi', 'shi', 'ri', 'zi', 'ci', 'si', 'yi', 'wu', 'yu', 'ye', 'yue', 'yuan', 'yin', 'yun', 'ying'] }
];

function audioKey(p) { return p.replace(/ü/g, 'v'); }

Page({
  data: { groups: [], playing: '' },

  onLoad: function () {
    this.audio = null;
    this.setData({
      groups: GROUPS.map(function (g) {
        return {
          name: g.name,
          items: g.items.map(function (p) { return { label: p, key: audioKey(p) }; })
        };
      })
    });
  },

  onHide: function () {
    this.destroyAudio();
    this.setData({ playing: '' });
  },

  onUnload: function () { this.destroyAudio(); },

  destroyAudio: function () {
    if (!this.audio) return;
    try { this.audio.stop(); } catch (e) { /* 忽略 */ }
    try { this.audio.destroy(); } catch (e2) { /* 忽略 */ }
    this.audio = null;
  },

  onTap: function (e) {
    var key = e.currentTarget.dataset.key;
    var self = this;
    this.destroyAudio();
    var a = wx.createInnerAudioContext();
    this.audio = a;
    a.src = '/assets/audio/' + key + '.mp3';
    this.setData({ playing: key });
    var finish = function () {
      if (self.data.playing === key) self.setData({ playing: '' });
    };
    a.onEnded(finish);
    a.onStop(finish);
    a.onError(function (err) {
      console.error('pinyin audio error', key, err);
      finish();
      wx.showToast({ title: '音频播放失败：' + key, icon: 'none' });
    });
    a.play();
  }
});