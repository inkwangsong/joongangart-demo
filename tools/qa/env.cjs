// 점검 스크립트 공통 설정 — 저장소 위치 · 브라우저 · 결과 폴더
// 결과(스크린샷 · 측정값)는 tools/qa/out/ 에 쌓이고 git에는 올리지 않습니다.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(__dirname, 'out');
for (const d of ['', 'reshoot', 'shots_ux', 'pshots']) fs.mkdirSync(path.join(OUT, d), { recursive: true });
process.chdir(OUT);
let EXE;
if (process.env.CHROME_PATH) EXE = process.env.CHROME_PATH;
else { try { EXE = cp.execSync('ls /opt/pw-browsers/chromium_headless_shell-*/*/chrome-headless-shell 2>/dev/null | head -1').toString().trim() || undefined; } catch (e) { EXE = undefined; } }
module.exports = { ROOT, OUT, EXE, pw: require('playwright'), fonts: require('./fonts.cjs') };
