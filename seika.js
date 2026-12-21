// 探究成果発表会2027の特設ページ：公開期間と章の解禁を日付（日本時間）で決める。
// 表示の確認は ?d=2027-02-10 のように日付を付ける（ローカルのプレビューだけで有効）。
// ?d=all で全章を解禁した状態を見られる（同じくローカルだけ）。
const SEIKA = (() => {
  const EVENT = '2027-02-27';          // 発表会の当日
  const OPEN = '2027-01-27';           // 公開開始（1か月前）
  const BANNER = '2026-12-26';         // トップの入口バナーを出し始める日（クリスマスの入口が消えた翌日、1/26までは予告版へ）
  const CLOSE = '2027-03-31';          // この日まで表示（翌日から入口を外す）※2/28以降の扱いは未定
  const UNLOCK = { ch1: '2027-01-27', ch2: '2027-02-03', ch3: '2027-02-10', guide: '2027-02-17', reveal: EVENT };
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const q = local ? new URLSearchParams(location.search).get('d') : null;
  const all = q === 'all';
  const today = (q && !all) ? q : new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const days = Math.round((Date.parse(EVENT) - Date.parse(today)) / 864e5);
  const open = all || (today >= OPEN && today <= CLOSE);
  const unlocked = k => all || today >= UNLOCK[k];
  const banner = all || (today >= BANNER && today <= CLOSE);
  return { EVENT, OPEN, BANNER, CLOSE, banner, UNLOCK, today, days, open, unlocked, preview: !!q };
})();
