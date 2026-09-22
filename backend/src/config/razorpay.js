const Razorpay = require('razorpay');

let razorpay = null;

const initRazorpay = () => {
  const keyId = process.env.RAZORPAY_KEY || process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    console.warn('Razorpay credentials not configured. Payment gateway disabled.');
    return null;
  }

  razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
  console.log('Razorpay initialized');
  return razorpay;
};

const getRazorpay = () => {
  if (!razorpay) return initRazorpay();
  return razorpay;
};

module.exports = { initRazorpay, getRazorpay };
