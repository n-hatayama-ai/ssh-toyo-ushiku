// クリスマスの絵本：日本時間の2026年12月25日まで公開。26日0時から入口も絵本ページも自動で消える。
// 表示の確認は ?xmas=2026-12-25 のように日付を付ける（ローカルのプレビューだけで有効）
const XMAS = (() => {
  const jst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const q = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).get('xmas');
  const days = Math.round((Date.parse('2026-12-25') - Date.parse(q || jst)) / 864e5);
  return { days, open: days >= 0 && days <= 24 };
})();
