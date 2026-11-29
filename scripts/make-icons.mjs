import sharp from "sharp";
const mark = (inner) => `<g transform="translate(${(32 - 32 * inner) / 2} ${(32 - 32 * inner) / 2}) scale(${inner})">
<path d="M16 3.5c3.2 3.6 5 6.6 5 9.6a5 5 0 0 1-10 0c0-1.6.6-2.9 1.6-4.2.3 1.8 1.2 2.8 2.4 3.2-.6-2.9-.1-5.6 1-8.6z" fill="#E8B04B"/>
<path d="M4 20.5c4-1.5 8-1.2 12 1.3 4-2.5 8-2.8 12-1.3V27c-4-1.5-8-1.2-12 1.3C12 25.8 8 25.5 4 27z" fill="none" stroke="#E8B04B" stroke-width="1.8" stroke-linejoin="round"/>
<path d="M16 21.8v6.5" stroke="#E8B04B" stroke-width="1.8"/></g>`;
const svg = (inner, rounded) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<rect width="32" height="32" rx="${rounded ? 7 : 0}" fill="#0E0C0A"/>${mark(inner)}</svg>`);
const out = process.argv[2];
await sharp(svg(0.72, false), { density: 1200 }).resize(192, 192).png().toFile(`${out}/public/icons/icon-192.png`);
await sharp(svg(0.72, false), { density: 1200 }).resize(512, 512).png().toFile(`${out}/public/icons/icon-512.png`);
await sharp(svg(0.56, false), { density: 1200 }).resize(512, 512).png().toFile(`${out}/public/icons/maskable-512.png`);
await sharp(svg(0.7, false), { density: 1200 }).resize(180, 180).png().toFile(`${out}/src/app/apple-icon.png`);
await sharp(svg(0.8, true), { density: 1200 }).resize(48, 48).png().toFile(`${out}/src/app/icon.png`);
