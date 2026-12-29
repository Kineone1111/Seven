// The main screens in every other language, because longer words can run into something. These are the two tightest sizes
process.env.SPEAK = require('fs').readdirSync(require('path').join(__dirname, '..', 'lang')).map(f => f.slice(0, 2)).join();
process.env.FIT = process.env.FIT || 'small iPhone in Safari,iPhone SE in Safari';
require('./screens.test.js');
