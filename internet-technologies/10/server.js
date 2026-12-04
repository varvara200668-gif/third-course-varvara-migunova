const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createApp } = require('./app');

const db = new DatabaseSync(path.join(__dirname, 'data.db'));
createApp(db).listen(3000, () => console.log('Откройте http://localhost:3000'));
