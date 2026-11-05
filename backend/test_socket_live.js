require('dotenv').config();
const { io } = require('socket.io-client');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

async function testSocketIO() {
  console.log('=== TESTING SOCKET.IO REAL-TIME CONNECTION ===');

  const token = jwt.sign(
    { id: 'cmtt45i5h0053jgsiqehqdjjb', email: 'admin@test.invalid', role: 'super_admin', jti: crypto.randomUUID() },
    process.env.JWT_SECRET,
    { issuer: 'torkk-admin', audience: 'torkk-admin-api', expiresIn: '1h' }
  );

  const socket = io('http://localhost:5000', {
    auth: { token },
    transports: ['websocket'],
    timeout: 5000,
  });

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error('Socket.IO connection timed out'));
    }, 6000);

    socket.on('connect', () => {
      console.log('Socket connected successfully! Socket ID:', socket.id);
    });

    socket.on('connected', (payload) => {
      console.log('Server welcomed client:', payload.message, 'Admin:', payload.admin?.name);
      
      // Request driver locations
      socket.emit('drivers:locations', (response) => {
        console.log('Ack from drivers:locations:', response?.success, 'Drivers count:', response?.data?.length);
        clearTimeout(timer);
        socket.disconnect();
        resolve(true);
      });
    });

    socket.on('connect_error', (err) => {
      clearTimeout(timer);
      console.error('Socket connection error:', err.message);
      socket.disconnect();
      reject(err);
    });
  });
}

testSocketIO()
  .then(() => {
    console.log('Socket.IO Test PASSED!');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Socket.IO Test FAILED:', err.message);
    process.exit(1);
  });
