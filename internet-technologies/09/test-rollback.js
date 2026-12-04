const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(path.join(__dirname, 'data.db'));
db.exec('PRAGMA foreign_keys = ON');

function getState() {
  return {
    inventories: db.prepare('SELECT * FROM inventories ORDER BY id').all(),
    transfers: db.prepare('SELECT * FROM transfers ORDER BY id').all()
  };
}

const before = getState();
console.log('До транзакции:', JSON.stringify(before, null, 2));
const source = before.inventories.find(item => item.quantity >= 2);
if (!source) {
  console.log('Для теста нужен склад с остатком не менее 2');
  db.close();
  process.exit(1);
}
let updated = false;
db.exec('BEGIN IMMEDIATE');
try {
  const result = db.prepare(
    'UPDATE inventories SET quantity = quantity - ? WHERE id = ? AND quantity >= ?'
  ).run(2, source.id, 2);
  if (result.changes !== 1) throw new Error('Первый UPDATE не выполнен');
  updated = true;
  console.log('Первый UPDATE выполнен:', JSON.stringify(getState(), null, 2));
  throw new Error('Имитация сбоя после первого UPDATE');
} catch (error) {
  db.exec('ROLLBACK');
  console.log('Ошибка:', error.message);
}
const after = getState();
console.log('После ROLLBACK:', JSON.stringify(after, null, 2));
if (updated && JSON.stringify(before) === JSON.stringify(after)) {
  console.log('Проверка пройдена: остатки и история не изменились');
} else {
  console.log('Проверка не пройдена');
  process.exitCode = 1;
}
db.close();
