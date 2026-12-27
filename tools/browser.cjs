// DS-REQ-001/003/004. Intercept browser test requests against the public manifest. No server or owner folders.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..', 'dist');
const app = 'http://127.0.0.1:39621/DiVeslate/';

function read(name) {
  const file = path.join(root, name);
  if (
    !file.startsWith(root + path.sep) ||
    fs.realpathSync(file) !== file ||
    fs.statSync(file).nlink !== 1
  )
    throw Error('Unexpected file');
  return fs.readFileSync(file);
}
function launch() {
  const executablePath = process.env.CHROME_BIN;
  return chromium.launch({
    headless: true,
    chromiumSandbox: true,
    ...(executablePath ? { executablePath } : {}),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
}
/** New isolated browser context. Only packaged files are allowed, including for late dynamic requests. */
async function publicContext(browser, options = {}, onRequest = () => {}) {
  const manifest = JSON.parse(read('manifest.json'));
  if (manifest.format !== 'diveslate-public-v1') throw Error('Build the public site first.');
  const context = await browser.newContext({
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    ...options,
  });
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    url.hash = '';
    url.search = '';
    if (!url.href.startsWith(app)) return route.abort('blockedbyclient');
    const name =
      decodeURIComponent(url.href.slice(app.length)) + (url.pathname.endsWith('/') ? 'index.html' : '');
    onRequest(name);
    if (!Object.hasOwn(manifest.files, name)) return route.fulfill({ status: 404, body: '' });
    const body = read(name);
    if (createHash('sha256').update(body).digest('hex') !== manifest.files[name])
      throw Error('Modified packaged file');
    const type =
      {
        '.js': 'text/javascript',
        '.html': 'text/html',
        '.css': 'text/css',
        '.woff2': 'font/woff2',
        '.webp': 'image/webp',
        '.svg': 'image/svg+xml',
        '.glb': 'model/gltf-binary',
      }[path.extname(name)] || 'application/octet-stream';
    await route.fulfill({ body, contentType: /^text\//.test(type) ? type + '; charset=utf-8' : type });
  });
  return context;
}
module.exports = { app, launch, publicContext };
