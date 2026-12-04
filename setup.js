#!/usr/bin/env node
'use strict';

// Step 1 helper. It does two things:
//  1. Uploads the eight Meadowlane product photos and the logo to your demo account, into the
//     right folders, with the public IDs and the tag the project needs. Anything that is already
//     there (for example from the DAM or Video project) is left alone and is not uploaded twice.
//  2. Writes the broken URL you will repair in step 9.
// It is safe to run again. It never deletes anything.
//
// Photos: the script looks for each photo in the "photos" folder first (save a photo there with
// the file name from the guide, for example OUT-1001.jpg). If it is not there, the script
// downloads it from the link in meadowlane-library.js.

const fs = require('fs');
const path = require('path');
const cloudinary = require('cloudinary').v2;
const config = require('./project-config');

if (!process.env.CLOUDINARY_URL) {
  console.error('CLOUDINARY_URL is not set. Copy it from the API Keys page of your demo account and try again.');
  process.exit(2);
}
cloudinary.config({ secure: true });
const cloud = cloudinary.config().cloud_name;

const lower = (s) => String(s || '').toLowerCase();

/** Finds an asset of this key in this folder, even if its public ID has a suffix. */
async function findInFolder(folder, key) {
  const found = [];
  let next;
  do {
    let search = cloudinary.search.expression(`asset_folder="${folder}"`).max_results(100).with_field('tags');
    if (next) search = search.next_cursor(next);
    const res = await search.execute();
    found.push(...(res.resources || []));
    next = res.next_cursor;
  } while (next);
  const k = lower(key);
  return found.find((r) => [r.public_id, r.display_name, r.filename].some((v) => lower(v).includes(k)));
}

/** Returns the local path of a photo, downloading it first when it is not in the photos folder. */
async function getFile(item) {
  const dir = path.join(__dirname, 'photos');
  const local = path.join(dir, item.file);
  if (fs.existsSync(local)) return local;
  if (!item.source) throw new Error(`No local copy of ${item.file} and no download link.`);
  const res = await fetch(item.source, { headers: { 'User-Agent': 'Mozilla/5.0 (meadowlane-practice-project)' } });
  if (!res.ok) throw new Error(`Download failed with status ${res.status}. Save the photo as photos/${item.file} (see the guide) and run setup again.`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(local, Buffer.from(await res.arrayBuffer()));
  return local;
}

async function ensureAsset(item, folder, tags) {
  const existing = await findInFolder(folder, item.key);
  if (existing) {
    const missing = tags.filter((t) => !(existing.tags || []).map(lower).includes(lower(t)));
    if (missing.length) {
      for (const t of missing) await cloudinary.uploader.add_tag(t, [existing.public_id]);
      return `${item.key}: already in ${folder}, added the tag ${missing.join(', ')}`;
    }
    return `${item.key}: already in ${folder}, nothing to do`;
  }
  const file = item === config.logo ? path.join(__dirname, 'assets', item.file) : await getFile(item);
  await cloudinary.uploader.upload(file, {
    public_id: item.key,
    asset_folder: folder,
    resource_type: 'image',
    overwrite: false,
    tags,
  });
  return `${item.key}: uploaded to ${folder}`;
}

(async () => {
  let failed = 0;
  console.log(`Setting up the Meadowlane library in ${cloud}...`);
  for (const product of config.products) {
    try {
      console.log('  ' + (await ensureAsset(product, product.folder, [config.productTag])));
    } catch (err) {
      failed += 1;
      console.log(`  ${product.key}: FAILED (${err.message || (err.error && err.error.message) || err})`);
    }
  }
  try {
    console.log('  ' + (await ensureAsset(config.logo, config.logo.folder, [])));
  } catch (err) {
    failed += 1;
    console.log(`  logo: FAILED (${err.message || (err.error && err.error.message) || err})`);
  }

  const broken = `https://res.cloudinary.com/${cloud}/image/upload/t_${config.brokenTransformation}/${config.brokenKey}`;
  fs.writeFileSync(path.join(__dirname, config.files.brokenUrl), `${broken}\n`);
  console.log(`Saved the broken URL for step 9 in ${config.files.brokenUrl}`);

  if (failed) {
    console.log(`\n${failed} item(s) did not upload. Fix the problem above and run "npm run setup" again: items already uploaded are skipped.`);
    process.exit(1);
  }
  console.log('Setup is done. Your Media Library is ready for step 2.');
})();
