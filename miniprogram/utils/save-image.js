/* ============================================================
 * 画布 → 临时图片 → 保存到相册
 * 授权拒绝时引导去设置，或降级 wx.previewImage（长按保存）。
 * canvas 为 type="2d" 节点实例；按实际像素尺寸导出。
 * ============================================================ */
'use strict';

function canvasToTemp(canvas, pageThis) {
  return new Promise(function (resolve, reject) {
    wx.canvasToTempFilePath({
      canvas: canvas,
      x: 0,
      y: 0,
      width: canvas.width,
      height: canvas.height,
      destWidth: canvas.width,
      destHeight: canvas.height,
      fileType: 'png',
      success: function (res) { resolve(res.tempFilePath); },
      fail: reject
    }, pageThis);
  });
}

function saveToAlbum(filePath) {
  return new Promise(function (resolve, reject) {
    wx.saveImageToPhotosAlbum({
      filePath: filePath,
      success: resolve,
      fail: reject
    });
  });
}

function isAuthDeny(err) {
  var msg = (err && err.errMsg) || '';
  return /auth deny|authorize|denied/i.test(msg);
}

function saveCanvasImage(canvas, pageThis) {
  var tempPath = '';
  return canvasToTemp(canvas, pageThis).then(function (path) {
    tempPath = path;
    return saveToAlbum(path).then(function () {
      wx.showToast({ title: '已保存到相册', icon: 'success' });
    }, function (err) {
      if (isAuthDeny(err)) {
        wx.showModal({
          title: '需要相册权限',
          content: '未授权保存到相册。可前往设置开启权限，或直接预览图片后长按保存。',
          confirmText: '去设置',
          cancelText: '预览图片',
          success: function (r) {
            if (r.confirm) wx.openSetting({});
            else wx.previewImage({ urls: [tempPath] });
          }
        });
      } else {
        wx.previewImage({ urls: [tempPath] });
        wx.showToast({ title: '已打开预览，可长按保存', icon: 'none' });
      }
    });
  }).catch(function (err) {
    console.error('saveCanvasImage fail', err);
    wx.showToast({ title: '导出图片失败', icon: 'none' });
  });
}

module.exports = { saveCanvasImage: saveCanvasImage };