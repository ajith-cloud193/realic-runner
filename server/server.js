const path = require('node:path');
const os = require('node:os');
const createApp = require('./app');

const PORT = Number(process.env.PORT) || 3000;
const app = createApp({ dbFile: process.env.DB_FILE || path.join(__dirname, 'data.db') });

app.listen(PORT, () => {
  console.log(`Relic Runner running at http://localhost:${PORT}`);
  Object.values(os.networkInterfaces()).flat()
    .filter(n => n.family === 'IPv4' && !n.internal)
    .forEach(n => console.log(`On your phone (same Wi-Fi): http://${n.address}:${PORT}`));
});
