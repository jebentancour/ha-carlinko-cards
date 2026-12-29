// Serve dist/ to a Playwright page, so the bundle can load its artwork.
const { existsSync, readFileSync } = require('node:fs');
const { basename } = require('node:path');

const origin = 'https://cards.test/';
const bundleUrl = origin + 'ha-carlinko-cards.js';

async function openDistPage(page) {
  await page.route(origin + '**', route => {
    const name = basename(new URL(route.request().url()).pathname);
    if (!name) return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    if (!existsSync('dist/' + name)) return route.fulfill({ status: 404 });
    return route.fulfill({ body: readFileSync('dist/' + name), contentType: name.endsWith('.js') ? 'text/javascript' : 'image/webp' });
  });
  await page.goto(origin);
}

module.exports = { bundleUrl, openDistPage };
