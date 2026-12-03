import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');
const assetsDir = path.join(distDir, 'assets');
const swPath = path.join(distDir, 'sw.js');

if (fs.existsSync(swPath) && fs.existsSync(assetsDir)) {
  const assetFiles = fs
    .readdirSync(assetsDir)
    .filter((file) => /\.(js|css|png|jpg|svg|woff2)$/i.test(file))
    .map((file) => `./assets/${file}`);

  const swContent = fs.readFileSync(swPath, 'utf-8');
  const marker = '/* __PRECACHE_CHUNKS__ */';
  if (swContent.includes(marker)) {
    const updated = swContent.replace(
      marker,
      assetFiles.map((f) => `  '${f}'`).join(',\n')
    );
    fs.writeFileSync(swPath, updated, 'utf-8');
    console.log(`Updated dist/sw.js precache with ${assetFiles.length} built chunks/assets`);
  }
}
