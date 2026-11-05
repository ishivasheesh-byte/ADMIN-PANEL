const cloudinary = require('cloudinary').v2;
const multer = require('multer');
const { AppError } = require('../middleware/errorHandler');

let cloudinaryConfigured = false;

function initCloudinary() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    console.log('Cloudinary not configured. Production KYC file uploads are disabled; local development uses private filesystem storage.');
    return;
  }
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
  });
  cloudinaryConfigured = true;
  console.log('Cloudinary configured');
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError('Only JPEG, PNG, WebP, and PDF files are allowed.', 400));
    }
  },
});

async function uploadToCloudinary(file, folder = 'torkk/kyc') {
  if (!cloudinaryConfigured) {
    return null;
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: file.mimetype === 'application/pdf' ? 'raw' : 'image' },
      (error, result) => {
        if (error) return reject(error);
        resolve(result.secure_url);
      }
    );
    stream.end(file.buffer);
  });
}

async function uploadPrivateKycToCloudinary(file, folder) {
  if (!cloudinaryConfigured) {
    if (process.env.NODE_ENV === 'production') {
      throw new AppError('Private KYC document storage is not configured.', 503);
    }
    return null;
  }
  const resourceType = file.mimetype === 'application/pdf' ? 'raw' : 'image';
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: resourceType, type: 'authenticated', access_mode: 'authenticated' },
      (error, result) => {
        if (error) return reject(error);
        resolve({
          publicId: result.public_id,
          resourceType: result.resource_type,
          format: result.format,
          type: 'authenticated',
        });
      }
    );
    stream.end(file.buffer);
  });
}

module.exports = { initCloudinary, upload, uploadToCloudinary, uploadPrivateKycToCloudinary };
