// src/*.jsx → sheet.html · admin.html
// HTML의 머리(글꼴 · 파비콘 · root)는 그대로 두고, <script> 안의 번들만 바꿔 끼웁니다.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const TARGETS = [
  { src: 'src/shop.jsx', comp: 'JoongangArtDigitalSheet', out: 'sheet.html' },
  { src: 'src/admin.jsx', comp: 'AdminConsole', out: 'admin.html' },
];
mkdirSync('.build', { recursive: true });
for (const t of TARGETS) {
  const code = readFileSync(t.src, 'utf8').replace(`export default function ${t.comp}`, `function ${t.comp}`)
    + `\nimport { createRoot } from 'react-dom/client';\ncreateRoot(document.getElementById('root')).render(<${t.comp} />);\n`;
  const entry = `.build/${t.out}.jsx`;
  writeFileSync(entry, code);
  const r = await build({
    entryPoints: [entry], bundle: true, minify: true, format: 'iife', target: 'es2019', jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' }, write: false,
  });
  const js = r.outputFiles[0].text;
  const html = readFileSync(t.out, 'utf8');
  const a = html.indexOf('<script>'); const b = html.lastIndexOf('</script>') + '</script>'.length;
  if (a < 0 || b < a) throw new Error(`${t.out}: <script> 자리를 찾지 못했습니다`);
  writeFileSync(t.out, html.slice(0, a) + '<script>' + js + '</script>' + html.slice(b));
  console.log(`${t.out}  ${(js.length / 1024).toFixed(0)}KB`);
}
