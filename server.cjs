// Root server.cjs alias for cPanel Node.js Application Startup File
const fs = require('fs');
const path = require('path');

const distServer = path.join(__dirname, 'dist', 'server.cjs');

if (fs.existsSync(distServer)) {
  if (!process.env.NODE_ENV) {
    process.env.NODE_ENV = 'production';
  }
  module.exports = require(distServer);
} else {
  import('./app.js').catch((err) => {
    console.error('[AgriManage cPanel] Failed to start fallback app.js:', err);
    process.exit(1);
  });
}
