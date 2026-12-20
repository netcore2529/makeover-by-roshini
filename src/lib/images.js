// ---------------------------------------------------------------------------
// images.js  -  safe image uploads.
//
// We never trust the file name or the "type" the browser claims. Instead the
// sharp library actually opens the file; if it is not a real JPG/PNG/WEBP it
// is rejected. Accepted images are re-saved as optimised .webp files with
// random names (and photo metadata such as GPS location is removed).
// ---------------------------------------------------------------------------
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const sharp = require('sharp');
const config = require('../config');

const ALLOWED_FORMATS = ['jpeg', 'png', 'webp'];
const MAX_FILE_MB = 8;

/** multer keeps the upload in memory until we have validated it. */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 20 },
  fileFilter(req, file, cb) {
    const okType = /^image\/(jpeg|png|webp)$/.test(file.mimetype);
    const okExt = /\.(jpe?g|png|webp)$/i.test(file.originalname);
    if (!okType || !okExt) return cb(new Error('Only JPG, JPEG, PNG and WEBP images are allowed.'));
    cb(null, true);
  },
});

/**
 * Validates + optimises an uploaded image buffer.
 * Returns { filename, thumb } (names inside the uploads folder).
 */
async function processImage(buffer, { maxWidth = 1800, thumbWidth = 640, thumb = true } = {}) {
  let meta;
  try {
    meta = await sharp(buffer, { failOn: 'error' }).metadata();
  } catch {
    throw new Error('That file is not a valid image.');
  }
  if (!ALLOWED_FORMATS.includes(meta.format)) throw new Error('Only JPG, JPEG, PNG and WEBP images are allowed.');
  if ((meta.width || 0) * (meta.height || 0) > 60_000_000) throw new Error('Image dimensions are too large.');

  const id = crypto.randomBytes(12).toString('hex');
  const filename = `${id}.webp`;
  await sharp(buffer).rotate().resize({ width: maxWidth, withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(config.uploadDir, filename));

  let thumbName = filename;
  if (thumb) {
    thumbName = `${id}-thumb.webp`;
    await sharp(buffer).rotate().resize({ width: thumbWidth, withoutEnlargement: true }).webp({ quality: 78 }).toFile(path.join(config.uploadDir, thumbName));
  }
  return { filename, thumb: thumbName };
}

/** Deletes an uploaded file. Only touches files inside the uploads folder. */
function removeUpload(nameOrUrl) {
  if (!nameOrUrl) return;
  const name = path.basename(String(nameOrUrl));
  if (!/^[a-f0-9]{24}(-thumb)?\.webp$/.test(name)) return; // ignore built-in images like /img/logo.png
  fs.rm(path.join(config.uploadDir, name), { force: true }, () => {});
}

const urlFor = (filename) => `/uploads/${filename}`;

module.exports = { upload, processImage, removeUpload, urlFor, MAX_FILE_MB };
