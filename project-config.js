'use strict';

const library = require('./meadowlane-library');

/**
 * Project settings for the Meadowlane Image practice project (UI version).
 * The Cloudinary team edits this file. Partners should not need to change it.
 * The assets and their folders come from meadowlane-library.js, shared with the other projects.
 */
module.exports = {
  customer: library.customer,
  library,

  productTag: library.tags.imageProduct,
  products: library.products,
  logo: library.logo,

  cardSize: 800,
  namedTransformation: 'meadowlane_product_card',
  responsiveWidths: [400, 800, 1200],
  badgeText: 'Fall Sale',

  // Which product each answer is for.
  targets: {
    card: 'OUT-1001',
    named: 'OUT-1002',
    optimized: 'OUT-1003',
    sizes: 'OUT-1004',
    sale: 'OUT-1001',
  },

  // The misspelled name used in the broken URL partners repair.
  brokenTransformation: 'meadowlane_product_cards',
  brokenKey: 'OUT-1003',

  // Files in the project folder.
  files: {
    answers: 'answers.txt',
    page: 'product.html',
    brokenUrl: 'broken-url.txt', // written by setup.js
  },
};
