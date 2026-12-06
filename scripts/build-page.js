// Builds app/index.html from src/page.html (the same page published as the web artifact):
// swaps CDN libraries and web fonts for local copies and adds the desktop shim.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'app');
const vend = path.join(out, 'vendor');
fs.mkdirSync(vend, { recursive: true });

const cp = (from, to) => fs.copyFileSync(path.join(root, from), path.join(vend, to));
cp('node_modules/xlsx/dist/xlsx.full.min.js', 'xlsx.full.min.js');
cp('node_modules/pdfjs-dist/build/pdf.min.js', 'pdf.min.js');
cp('node_modules/pdfjs-dist/build/pdf.worker.min.js', 'pdf.worker.min.js');
let css = '';
for (const w of [300, 400, 500, 600, 700]) {
  const f = `hanken-grotesk-latin-${w}-normal.woff2`;
  cp(`node_modules/@fontsource/hanken-grotesk/files/${f}`, f);
  css += `@font-face{font-family:"Hanken Grotesk";font-style:normal;font-display:swap;font-weight:${w};src:url(${f}) format("woff2")}\n`;
}
fs.writeFileSync(path.join(vend, 'fonts.css'), css);
fs.copyFileSync(path.join(root, 'src/desktop-shim.js'), path.join(out, 'desktop-shim.js'));
fs.copyFileSync(path.join(root, 'build/icon.png'), path.join(out, 'icon.png'));

let s = fs.readFileSync(path.join(root, 'src/page.html'), 'utf8').replace(/\r\n/g, '\n');
const swap = (a, b) => { if (!s.includes(a)) throw new Error('page.html changed; not found: ' + a); s = s.split(a).join(b); };
swap('<link rel="preconnect" href="https://fonts.googleapis.com">\n', '');
s = s.replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, '<link rel="stylesheet" href="vendor/fonts.css">');
swap('<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>', '<script src="desktop-shim.js"></script>\n<script src="vendor/xlsx.full.min.js"></script>');
swap("const B='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/'", "const B='vendor/'");
s = s.split('Everything stays in this browser.').join('Everything stays on this computer.');
if (/https:\/\/(cdnjs|fonts\.googleapis)/.test(s)) throw new Error('A remote URL is still in the page.');

const head = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; worker-src 'self' blob:; connect-src 'self' blob: data:">
<style>[hidden]{display:none!important}img{max-width:100%}</style>
</head><body>
`;
fs.writeFileSync(path.join(out, 'index.html'), head + s + '\n</body></html>\n');
console.log('Built app/index.html');
