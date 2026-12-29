// Exercise the bundled masks with Chromium's Path2D and WebP decoder.
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright');
const { bundleUrl, openDistPage } = require('./dist-page.cjs');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' });
  try {
    const page = await browser.newPage();
    await openDistPage(page);
    const bundle = readFileSync('dist/ha-carlinko-cards.js', 'utf8');
    const prelude = bundle.split('\n// Card registrations\n')[0].replace('import.meta.url', JSON.stringify(bundleUrl));
    await page.addScriptTag({ content: prelude + '\nwindow.registry = vehiclePacks;\n}' });
    await page.evaluate(async () => {
      const config = { vehicle_model: 'jaecoo_j5_ev' };
      const frames = Object.entries(registry.get(config, 'side').images);
      frames.push(['top', registry.get(config, 'condition').day]);
      for (const [scene, { src, mask }] of frames) {
        const top = scene === 'top';
        const image = new Image();
        image.src = src;
        await image.decode();
        const { width, height } = image;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);
        const original = ctx.getImageData(0, 0, width, height).data;
        // Coordinates are in the trace's reference frame, independent of WebP resolution.
        const protectedPoints = top
          ? [[210,251],[212,503],[15,400],[85,43],[101,510],[68,551],[350,826],[210,800]]
          : [[20,60],[135,249],[485,254],[340,123],[62,186],[566,170],[370,306],[140,202]];
        const panels = top
          ? [[210,120],[212,22],[41,490],[384,490],[212,380],[110,550],[315,550],
             [212,764],[212,830],[26,299],[398,299]]
          : [[385,208],[125,168],[249,229],[490,187],[568,208],[320,scene.startsWith('car') ? 93 : 99]];
        for (const colour of ['white','silver','black','#103771','#c61920']) {
          const hex = colour.startsWith('#') ? colour : registry.colour(
            { ...config, vehicle_colour: colour }, top ? 'condition' : 'side');
          const painted = registry.paint(image, mask, hex, scene.endsWith('night'));
          const data = painted.getContext('2d').getImageData(0, 0, width, height).data;
          for (let i = 3; i < data.length; i += 4) {
            if (original[i] !== data[i]) throw Error(scene + ' changed transparency');
          }
          function difference([x,y]) {
            const i = 4 * (Math.round(y * height / mask.height) * width + Math.round(x * width / mask.width));
            return [0,1,2].reduce((sum,j) => sum + Math.abs(original[i+j] - data[i+j]), 0);
          }
          for (const point of protectedPoints) {
            if (difference(point)) throw Error(scene + ' ' + colour + ' painted protected detail ' + point);
          }
          // White can match the source. Dark blue gives strong contrast on all panels.
          if (colour === '#103771') {
            for (const point of panels) {
              if (difference(point) < 70) throw Error(scene + ' missed panel ' + point);
            }
          }
        }
      }
    });
    console.log('J5 paint checks passed for five colours across five masks');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
