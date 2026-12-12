// 掌心成树 · 门店配置模板。只改引号里的内容，保存后刷新浏览器。
// 建议使用纯文本编辑器。不要填写密钥、顾客信息或内部网址。
export default {
  merchant: '',                 // 留空显示“冬日橱窗”。建议 2 至 10 个字
  greeting: '愿你心中有暖，眼里有光。\n愿每一次相逢，都有惊喜。', // 用 \n 换行
  primaryColor: '#F3D296',      // 六位十六进制，建议用浅色
  activityUrl: '',              // 待核对的公开 HTTPS 活动链接
  confirmedActivityUrl: '',     // 商家核对并同意展示后，再把完全相同的链接复制到这里
  endsAt: '',                   // 留空不设截止时间，或填 YYYY-MM-DDTHH:mm:ss+08:00，必须带时区
};
