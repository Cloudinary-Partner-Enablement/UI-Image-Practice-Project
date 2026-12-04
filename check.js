#!/usr/bin/env node
'use strict';

/**
 * Meadowlane Image practice project (UI version): check script.
 *
 * Reads your Cloudinary account and your answers.txt, requests the delivery URLs you copied,
 * and reports whether each step was completed correctly. It never changes your account.
 *
 * Usage:
 *   export CLOUDINARY_URL="cloudinary://<api_key>:<api_secret>@<cloud_name>"
 *   npm install
 *   node check.js
 */

const fs = require('fs');
const path = require('path');
const { imageSize } = require('image-size');
const cloudinary = require('cloudinary').v2;
const config = require('./project-config');

if (!process.env.CLOUDINARY_URL) {
  console.error('CLOUDINARY_URL is not set. Copy it from the API Keys page of your demo account and try again.');
  process.exit(2);
}
cloudinary.config({ secure: true });
const cfg = cloudinary.config();

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const lower = (value) => String(value == null ? '' : value).trim().toLowerCase();
const MODERN_ACCEPT = 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8';

function errorMessage(err) {
  if (!err) return 'Unknown error';
  if (err.error && err.error.message) return err.error.message;
  if (err.message) return err.message;
  return String(err);
}

const results = [];

/** Runs one step. `fn` receives a `check(name, ok, detail)` function. */
async function runStep(id, title, fn, { retries = 0, wait = 5000 } = {}) {
  let checks = [];
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    checks = [];
    const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });
    try {
      await fn(check);
    } catch (err) {
      checks.push({ name: 'Step ran without errors', ok: false, detail: errorMessage(err) });
    }
    if (checks.every((c) => c.ok)) break;
    if (attempt < retries) await sleep(wait);
  }
  const passed = checks.length > 0 && checks.every((c) => c.ok);
  results.push({ id, title, passed, checks });

  console.log(`\nStep ${id}: ${title}  [${passed ? 'PASS' : 'FAIL'}]`);
  for (const c of checks) {
    console.log(`  ${c.ok ? '✓' : '✗'} ${c.name}${!c.ok && c.detail ? `\n      ${c.detail}` : ''}`);
  }
  return passed;
}

function readText(fileName) {
  const file = path.resolve(__dirname, fileName);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : null;
}

/** Reads answers.txt: lines like "label: value". Lines that start with # are ignored. */
function readAnswers() {
  const text = readText(config.files.answers);
  if (text === null) return null;
  const answers = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const match = line.match(/^\s*([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (match) answers[match[1].toLowerCase()] = match[2].trim();
  }
  return answers;
}

/** Runs a Search API expression and returns every matching asset. */
async function searchAll(expression) {
  const found = [];
  let cursor;
  do {
    let query = cloudinary.search.expression(expression).with_field('tags').max_results(100);
    if (cursor) query = query.next_cursor(cursor);
    const response = await query.execute();
    found.push(...response.resources);
    cursor = response.next_cursor;
  } while (cursor);
  return found;
}

/** True when an asset's public ID, display name, or file name contains the match text. */
function matches(resource, matchText) {
  const needle = lower(matchText);
  return [resource.public_id, resource.display_name, resource.filename, resource.asset_id]
    .some((value) => value && lower(value).includes(needle));
}

/** Requests a delivery URL and reads its status, format, size and error header. */
async function fetchImage(url, { modern = false } = {}) {
  const response = await fetch(url, {
    headers: modern ? { Accept: MODERN_ACCEPT } : {},
    redirect: 'follow',
    signal: AbortSignal.timeout(20000),
  });
  const bytes = Buffer.from(await response.arrayBuffer());
  const contentType = response.headers.get('content-type') || '';
  const out = {
    status: response.status,
    contentType,
    bytes: bytes.length,
    error: response.headers.get('x-cld-error') || '',
    width: null,
    height: null,
  };
  if (response.ok && contentType.startsWith('image/')) {
    try {
      const dimensions = imageSize(bytes);
      out.width = dimensions.width;
      out.height = dimensions.height;
    } catch (err) { /* size not readable */ }
  }
  return out;
}

const safeFetch = (url, options) => fetchImage(url, options).catch((err) => ({ status: 0, contentType: '', bytes: 0, error: errorMessage(err) }));
const isImage = (r) => r.status === 200 && r.contentType.startsWith('image/');
const statusDetail = (r) => (r.status !== 200 ? `The URL returned status ${r.status}. ${r.error}` : `It returned ${r.width} by ${r.height}.`);

/**
 * Splits a Cloudinary delivery URL into its transformation components and public ID.
 * "…/image/upload/c_fill,w_800/f_auto/v123/OUT-1001.jpg" gives components ["c_fill,w_800", "f_auto"],
 * tokens ["c_fill", "w_800", "f_auto"] and the public ID "OUT-1001".
 */
function parseDelivery(url) {
  let decoded;
  try { decoded = decodeURIComponent(String(url)); } catch (err) { decoded = String(url); }
  const match = decoded.match(/\/image\/upload\/(.+)$/);
  if (!match) return null;
  const segments = match[1].split('?')[0].split('/');
  const components = [];
  let i = 0;
  const looksLikeTransformation = (s) => /^[a-z]{1,3}_[^/]*/.test(s) || /^t_/.test(s);
  while (i < segments.length - 1 && looksLikeTransformation(segments[i]) && !/^v\d+$/.test(segments[i])) {
    components.push(segments[i]);
    i += 1;
  }
  if (/^v\d+$/.test(segments[i])) i += 1;
  const publicId = segments.slice(i).join('/').replace(/\.[a-z0-9]+$/i, '');
  const tokens = components.flatMap((c) => c.split(','));
  return { components, tokens, publicId, decoded };
}

/** Removes f_auto and q_auto from a URL so the same image can be requested without them. */
function withoutOptimization(url) {
  return String(url).replace(/(\/upload\/)(.+)$/, (all, head, rest) => {
    const segments = rest.split('/');
    const cleaned = [];
    segments.forEach((segment, index) => {
      if (index === segments.length - 1 || /^v\d+$/.test(segment)) { cleaned.push(segment); return; }
      const kept = segment.split(',').filter((t) => !/^(f_auto|q_auto)/.test(t));
      if (kept.length) cleaned.push(kept.join(','));
    });
    return head + cleaned.join('/');
  });
}

// ---------------------------------------------------------------------------
// The steps
// ---------------------------------------------------------------------------

async function main() {
  console.log(`${config.customer} Image practice project (UI version): checking cloud "${cfg.cloud_name}"`);

  const connected = await runStep('0', 'Connection to your demo account', async (check) => {
    await cloudinary.api.root_folders();
    check('Your credentials work', true);
  });
  if (!connected) {
    console.log('\nThe script cannot reach your account, so it stopped. Check CLOUDINARY_URL and try again.');
    finish();
    return;
  }

  const size = config.cardSize;
  const named = config.namedTransformation;
  const answers = readAnswers();
  const assets = {}; // product key -> asset found in the account
  let logoAsset = null;

  /** Checks one answer URL for a product: it exists in answers.txt and points at that product. */
  const answerUrl = (check, label, productKey) => {
    const url = answers ? answers[label] : '';
    check(`answers.txt has a URL for "${label}"`, url && /^https?:\/\//i.test(url),
      answers ? `Paste the URL after "${label}:" in ${config.files.answers}.` : `${config.files.answers} was not found in the project folder.`);
    if (!url || !/^https?:\/\//i.test(url)) return null;
    const parsed = parseDelivery(url);
    check(`${label}: the URL is a Cloudinary image delivery URL`, parsed, 'Copy the full URL from the Studio, starting with https://res.cloudinary.com/.');
    if (!parsed) return null;
    const asset = assets[productKey];
    check(`${label}: the URL is for ${productKey}`, asset ? lower(parsed.publicId) === lower(asset.public_id) : lower(parsed.publicId).includes(lower(productKey)),
      `The URL is for "${parsed.publicId}". Use the ${productKey} image.`);
    return { url, parsed };
  };

  // Step 1 is setup (npm install and credentials), so there is nothing to check for it.
  // Step 2: uploads -------------------------------------------------------------
  await runStep('2', 'Product photos and logo uploaded', async (check) => {
    for (const product of config.products) {
      const inFolder = await searchAll(`asset_folder="${product.folder}"`);
      const asset = inFolder.find((r) => matches(r, product.key));
      check(`${product.name} (${product.key}) is in ${product.folder}`, asset, `Run "npm run setup" again, or upload ${product.key} to ${product.folder}.`);
      if (!asset) continue;
      assets[product.key] = asset;
      check(`${product.key} carries the tag "${config.productTag}"`, (asset.tags || []).map(lower).includes(config.productTag),
        `Run "npm run setup" again, or add the tag ${config.productTag} to ${product.key}.`);
    }
    const inBrand = await searchAll(`asset_folder="${config.logo.folder}"`);
    logoAsset = inBrand.find((r) => matches(r, config.logo.key));
    check(`The Meadowlane logo is in ${config.logo.folder}`, logoAsset, `Run "npm run setup" again, or upload logo.png to ${config.logo.folder}.`);
  }, { retries: 2 });

  // Step 3: square card -------------------------------------------------------
  await runStep('3', 'Square card URL', async (check) => {
    const answer = answerUrl(check, 'card', config.targets.card);
    if (!answer) return;
    const { url, parsed } = answer;
    check('card: the URL uses a fill crop with automatic gravity',
      parsed.tokens.some((t) => t === 'c_fill' || t === 'c_lfill') && parsed.tokens.some((t) => t.startsWith('g_auto')),
      'Set the crop to Fill and the gravity to Auto so the product stays in view.');
    check(`card: the URL is ${size} by ${size} pixels`, parsed.tokens.includes(`w_${size}`) && parsed.tokens.includes(`h_${size}`),
      `Set the width and the height to ${size}.`);
    const image = await safeFetch(url);
    check(`card: the URL returns an ${size} by ${size} image`, isImage(image) && image.width === size && image.height === size, statusDetail(image));
  });

  // Step 4: named transformation ------------------------------------------------
  await runStep('4', 'Named transformation', async (check) => {
    let details = null;
    try {
      details = await cloudinary.api.transformation(named);
    } catch (err) {
      check(`A named transformation "${named}" exists`, false, 'Save the card look as a named transformation with this exact name.');
    }
    if (details) {
      check(`A named transformation "${named}" exists`, true);
      const info = JSON.stringify(details.info || details.transformation || []);
      check(`"${named}" fills ${size} by ${size}`, info.includes(String(size)) && /fill/.test(info), `Its definition is ${info}.`);
      check(`"${named}" does not include automatic format`, !/fetch_format|f_auto/.test(info),
        'Add automatic format and quality to the URL, not to the named transformation.');
    }
    const answer = answerUrl(check, 'named', config.targets.named);
    if (!answer) return;
    const { url, parsed } = answer;
    check(`named: the URL uses the name ${named}`, parsed.tokens.includes(`t_${named}`), `Use the named transformation ${named}.`);
    check('named: the URL does not repeat the crop settings', !parsed.tokens.some((t) => /^(c|w|h)_/.test(t)),
      'The name should replace the long list of settings.');
    const image = await safeFetch(url);
    check(`named: the URL returns an ${size} by ${size} image`, isImage(image) && image.width === size && image.height === size, statusDetail(image));
  });

  // Step 5: automatic format and quality ------------------------------------------
  await runStep('5', 'Automatic format and quality', async (check) => {
    const answer = answerUrl(check, 'optimized', config.targets.optimized);
    if (!answer) return;
    const { url, parsed } = answer;
    check('optimized: the URL adds f_auto and q_auto after the name',
      parsed.tokens.includes(`t_${named}`) && parsed.tokens.includes('f_auto') && parsed.tokens.some((t) => t.startsWith('q_auto'))
        && parsed.tokens.indexOf('f_auto') > parsed.tokens.indexOf(`t_${named}`),
      `Put f_auto and q_auto after t_${named}.`);
    const modern = await safeFetch(url, { modern: true });
    check('optimized: a modern browser receives a modern format', isImage(modern) && /avif|webp/.test(modern.contentType),
      modern.status !== 200 ? `The URL returned status ${modern.status}. ${modern.error}` : `It returned ${modern.contentType}.`);
    const plain = await safeFetch(withoutOptimization(url));
    check('optimized: the image is smaller than the same image without f_auto and q_auto', isImage(plain) && isImage(modern) && modern.bytes < plain.bytes,
      isImage(plain) ? `${modern.bytes} bytes compared with ${plain.bytes} bytes.` : 'The unoptimized version could not be requested.');
    check(`optimized: the image is still ${size} by ${size}`, isImage(modern) && modern.width === size && modern.height === size);
  });

  // Step 6: several sizes -----------------------------------------------------------
  await runStep('6', 'Several image sizes', async (check) => {
    let originalWidth = 0;
    try {
      const asset = assets[config.targets.sizes];
      originalWidth = (await cloudinary.api.resource(asset ? asset.public_id : config.targets.sizes)).width || 0;
    } catch (err) { /* keep strict */ }
    for (const wanted of config.responsiveWidths) {
      const label = `size-${wanted}`;
      const answer = answerUrl(check, label, config.targets.sizes);
      if (!answer) continue;
      const image = await safeFetch(answer.url);
      // A photo narrower than the wanted width is delivered at its own width by a limit crop, so accept that.
      const ok = isImage(image) && (image.width === wanted || (originalWidth && originalWidth < wanted && image.width === originalWidth));
      check(`${label}: the URL returns an image ${wanted} pixels wide`, ok,
        image.status !== 200 ? `The URL returned status ${image.status}. ${image.error}` : `It returned an image ${image.width} pixels wide.`);
    }
  });

  // Step 7: logo and badge ----------------------------------------------------------
  await runStep('7', 'Logo and Fall Sale badge', async (check) => {
    const answer = answerUrl(check, 'sale', config.targets.sale);
    if (!answer) return;
    const { url, parsed } = answer;
    // Pair each layer with the gravity of the component that applies it.
    const applied = [];
    let pending = null;
    for (const component of parsed.components) {
      const parts = component.split(',');
      const layer = parts.find((p) => p.startsWith('l_'));
      if (layer) pending = layer;
      if (parts.includes('fl_layer_apply')) {
        const gravity = parts.find((p) => p.startsWith('g_')) || '';
        if (pending) applied.push({ layer: pending, gravity });
        pending = null;
      }
    }
    const logoId = logoAsset ? logoAsset.public_id : config.logo.key;
    const logo = applied.find((a) => lower(a.layer.replace(/:/g, '/')) === lower(`l_${logoId}`));
    const badge = applied.find((a) => a.layer.startsWith('l_text:') && lower(a.layer).includes(lower(config.badgeText)));
    check('sale: the URL starts from the card look',
      parsed.tokens.includes(`t_${named}`) || (parsed.tokens.some((t) => t === 'c_fill') && parsed.tokens.includes(`w_${size}`) && parsed.tokens.includes(`h_${size}`)),
      `Start from the ${named} named transformation (or the ${size} by ${size} fill crop).`);
    check('sale: the logo is placed in the bottom-right corner', logo && logo.gravity === 'g_south_east',
      logo ? `The logo is placed with ${logo.gravity || 'no gravity'}.` : 'Add the Meadowlane logo as an image overlay.');
    check(`sale: a "${config.badgeText}" text badge is in the top-left corner`, badge && badge.gravity === 'g_north_west',
      badge ? `The badge is placed with ${badge.gravity || 'no gravity'}.` : 'Add a text overlay.');
    const image = await safeFetch(url);
    check(`sale: the URL returns an ${size} by ${size} image`, isImage(image) && image.width === size && image.height === size, statusDetail(image));
  });

  // Step 8: product gallery ---------------------------------------------------------
  await runStep('8', 'Product Gallery', async (check) => {
    const html = readText(config.files.page);
    check(`${config.files.page} exists`, html, `${config.files.page} was not found in the project folder.`);
    if (!html) return;
    check('The page loads the Product Gallery script', /product-gallery[a-z0-9.-]*\.cloudinary\.com\/[^"']*all\.js/i.test(html),
      'Paste the code you generated for the Product Gallery into the page.');
    check('The page creates the widget with cloudinary.galleryWidget', /cloudinary\.galleryWidget\s*\(/.test(html));
    check('The widget uses your cloud name', new RegExp(`cloudName\\s*:\\s*["']${cfg.cloud_name}["']`).test(html), `The cloud name should be "${cfg.cloud_name}".`);
    check(`The widget shows the tag "${config.productTag}"`, new RegExp(`tag\\s*:\\s*["']${config.productTag}["']`).test(html),
      `Use the tag ${config.productTag} as the source of the images.`);
    check('The widget uses thumbnails', /carouselStyle\s*:\s*["']thumbnails["']/.test(html), 'Set the carousel style to Thumbnails.');
    check('The page renders the widget', /\.render\s*\(\s*\)/.test(html), 'The code should end by calling render().');
    const tagged = await searchAll(`tags=${config.productTag}`);
    const taggedKeys = config.products.filter((p) => tagged.some((r) => matches(r, p.key))).map((p) => p.key);
    check(`The tag "${config.productTag}" finds the ${config.products.length} product photos`, taggedKeys.length === config.products.length,
      `It finds ${taggedKeys.length}: ${taggedKeys.join(', ') || 'nothing'}.`);
  }, { retries: 2 });

  // Step 9: troubleshooting -----------------------------------------------------------
  await runStep('9', 'Repair the broken URL', async (check) => {
    const broken = readText(config.files.brokenUrl);
    check(`${config.files.brokenUrl} exists`, broken, 'Run npm run setup to create it.');
    if (!broken) return;
    const before = await safeFetch(broken);
    const header = (before.error || '').trim();

    const cause = answers ? answers.cause : '';
    check('answers.txt has the error message after "cause:"', cause, 'Open the broken URL in your browser, read the X-Cld-Error response header, and paste its message.');
    if (cause && header) {
      check('The message in answers.txt matches the X-Cld-Error header', lower(cause).includes(lower(header).slice(0, 25)) || lower(header).includes(lower(cause)),
        'Copy the X-Cld-Error response header exactly.');
    } else if (cause && !header) {
      check('The broken URL still returns an X-Cld-Error header', false, 'The URL in broken-url.txt no longer shows an error. Run npm run setup to write a fresh broken-url.txt, then read its error.');
    }

    const fixed = answers ? answers.fixed : '';
    check('answers.txt has your repaired URL after "fixed:"', fixed && /^https?:\/\//i.test(fixed), 'Paste the repaired URL.');
    if (!fixed || !/^https?:\/\//i.test(fixed)) return;
    const parsed = parseDelivery(fixed);
    const brokenAsset = assets[config.brokenKey];
    check('The repaired URL still uses the card look and the same image',
      parsed && parsed.tokens.includes(`t_${named}`) && lower(parsed.publicId) === lower(brokenAsset ? brokenAsset.public_id : config.brokenKey),
      `It should use t_${named} on ${config.brokenKey}.`);
    const image = await safeFetch(fixed);
    check('The repaired URL returns an image', isImage(image), `The URL returned status ${image.status}. ${image.error}`);
  });

  finish();
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

function finish() {
  const graded = results.filter((r) => r.passed !== null);
  const passed = graded.filter((r) => r.passed).length;
  console.log('\n----------------------------------------');
  console.log(`Steps passed: ${passed} of ${graded.length} checked by this script`);
  const failed = graded.filter((r) => !r.passed).map((r) => r.id);
  if (failed.length) console.log(`Steps to revisit: ${failed.join(', ')}`);
  console.log('Step 1 is setup, so the script does not check it.');

  const output = {
    project: `${config.customer} Image practice project (UI version)`,
    cloud: cfg.cloud_name,
    checkedAt: new Date().toISOString(),
    stepsPassed: passed,
    stepsChecked: graded.length,
    steps: results,
  };
  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(output, null, 2));
  console.log('Your results were saved to results.json. Submit that file with your project files.');
  process.exitCode = failed.length ? 1 : 0;
}

main().catch((err) => {
  console.error(`The check script stopped unexpectedly: ${errorMessage(err)}`);
  process.exit(2);
});
