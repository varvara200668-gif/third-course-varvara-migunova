const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { DatabaseSync } = require('node:sqlite');
const { createApp } = require('../app');

async function setup(t) {
  const db = new DatabaseSync(':memory:');
  const app = createApp(db);
  const server = app.listen(0, '127.0.0.1');

  t.after(async () => {
    try {
      await new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
      });
    } finally {
      db.close();
    }
  });

  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;

  const add = db.prepare('INSERT INTO tasks (title, description, done) VALUES (?, ?, ?)');
  for (let i = 1; i <= 12; i++) {
    add.run('Задача ' + String(i).padStart(2, '0'), 'Описание ' + i, i % 2);
  }

  return { db, base };
}

function send(base, url, method, data) {
  return fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
}

function taskCount(db) {
  return db.prepare('SELECT COUNT(*) AS total FROM tasks').get().total;
}

function inventoryState(db) {
  return {
    inventories: db.prepare('SELECT * FROM inventories ORDER BY id').all(),
    transfers: db.prepare('SELECT * FROM transfers ORDER BY id').all()
  };
}

test('GET списка задач', async t => {
  const { db, base } = await setup(t);
  const response = await fetch(base + '/api/tasks');
  assert.equal(response.status, 200);
  const data = await response.json();
  const expected = db.prepare('SELECT * FROM tasks ORDER BY id LIMIT 5').all()
    .map(row => ({ ...row, done: Boolean(row.done) }));
  assert.deepEqual(data.items, expected);
  assert.equal(data.pagination.total, 12);
});

test('GET несуществующей задачи — 404', async t => {
  const { base } = await setup(t);
  const response = await fetch(base + '/api/tasks/999');
  assert.equal(response.status, 404);
  assert.ok((await response.json()).error);
});

test('POST создаёт задачу — 201', async t => {
  const { db, base } = await setup(t);
  const response = await send(base, '/api/tasks', 'POST', {
    title: 'Новая задача', description: 'Проверка'
  });
  assert.equal(response.status, 201);
  const data = await response.json();
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(data.id);
  assert.deepEqual({ ...row }, { id: data.id, title: 'Новая задача', description: 'Проверка', done: 0 });
  assert.deepEqual(data, { ...row, done: false });
  assert.equal(taskCount(db), 13);
});

test('Невалидный POST — 400', async t => {
  const { db, base } = await setup(t);
  const response = await send(base, '/api/tasks', 'POST', { title: '   ' });
  assert.equal(response.status, 400);
  assert.ok((await response.json()).error);
  assert.equal(taskCount(db), 12);
});

test('PATCH изменяет задачу', async t => {
  const { db, base } = await setup(t);
  const response = await send(base, '/api/tasks/2', 'PATCH', { done: true });
  assert.equal(response.status, 200);
  const data = await response.json();
  const row = db.prepare('SELECT * FROM tasks WHERE id = 2').get();
  assert.deepEqual({ ...row }, { id: 2, title: 'Задача 02', description: 'Описание 2', done: 1 });
  assert.deepEqual(data, { ...row, done: true });
});

test('DELETE удаляет задачу — 204', async t => {
  const { db, base } = await setup(t);
  const response = await fetch(base + '/api/tasks/1', { method: 'DELETE' });
  assert.equal(response.status, 204);
  assert.equal(await response.text(), '');
  assert.equal(db.prepare('SELECT * FROM tasks WHERE id = 1').get(), undefined);
  assert.equal(taskCount(db), 11);
});

test('Фильтрация по названию и статусу', async t => {
  const { base } = await setup(t);
  const params = new URLSearchParams({ search: 'Задача 0', done: 'false' });
  const response = await fetch(base + '/api/tasks?' + params);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.items.map(item => item.id), [2, 4, 6, 8]);
  assert.ok(data.items.every(item => !item.done && item.title.includes('Задача 0')));
  assert.equal(data.pagination.total, 4);
});

test('Сортировка по ID и названию', async t => {
  const { db, base } = await setup(t);
  db.prepare('UPDATE tasks SET title = ? WHERE id = ?').run('Я задача', 1);
  db.prepare('UPDATE tasks SET title = ? WHERE id = ?').run('А задача', 12);
  for (const [sort, order, ids] of [
    ['id', 'asc', [1, 2, 3]],
    ['id', 'desc', [12, 11, 10]],
    ['title', 'asc', [12, 2, 3]],
    ['title', 'desc', [1, 11, 10]]
  ]) {
    const response = await fetch(base + '/api/tasks?sort=' + sort + '&order=' + order + '&limit=3');
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).items.map(item => item.id), ids);
  }
});

test('Пагинация: total, pages и разные ID', async t => {
  const { base } = await setup(t);
  const first = await fetch(base + '/api/tasks?done=false&page=1&limit=3');
  const second = await fetch(base + '/api/tasks?done=false&page=2&limit=3');
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  const a = await first.json();
  const b = await second.json();
  assert.deepEqual(a.pagination, { page: 1, limit: 3, total: 6, pages: 2 });
  assert.deepEqual(b.pagination, { page: 2, limit: 3, total: 6, pages: 2 });
  assert.deepEqual(a.items.map(item => item.id), [2, 4, 6]);
  assert.deepEqual(b.items.map(item => item.id), [8, 10, 12]);
  assert.ok([...a.items, ...b.items].every(item => item.done === false));
});

test('Некорректные query-параметры — 400', async t => {
  const { base } = await setup(t);
  for (const query of ['page=0', 'sort=unknown', 'limit=99999', 'done=maybe']) {
    const response = await fetch(base + '/api/tasks?' + query);
    assert.equal(response.status, 400);
    assert.ok((await response.json()).error);
  }
});

test('Успешная транзакция — остатки и журнал', async t => {
  const { db, base } = await setup(t);
  const response = await send(base, '/api/transfers', 'POST', { fromId: 1, toId: 2, quantity: 3 });
  assert.equal(response.status, 201);
  const data = await response.json();
  const state = inventoryState(db);
  assert.deepEqual(state.inventories.map(row => row.quantity), [7, 8]);
  assert.equal(state.inventories.reduce((sum, row) => sum + row.quantity, 0), 15);
  assert.equal(state.transfers.length, 1);
  const log = state.transfers[0];
  assert.deepEqual(data, { id: log.id, fromId: 1, toId: 2, quantity: 3 });
  assert.deepEqual([log.from_id, log.to_id, log.quantity], [1, 2, 3]);
  const inventories = await fetch(base + '/api/inventories');
  const transfers = await fetch(base + '/api/transfers');
  assert.equal(inventories.status, 200);
  assert.equal(transfers.status, 200);
  assert.deepEqual(await inventories.json(), state.inventories.map(row => ({ ...row })));
  assert.deepEqual(await transfers.json(), state.transfers.map(row => ({ ...row })));
});

test('ROLLBACK при несуществующем получателе — 404', async t => {
  const { db, base } = await setup(t);
  const before = inventoryState(db);
  const response = await send(base, '/api/transfers', 'POST', { fromId: 1, toId: 999, quantity: 2 });
  assert.equal(response.status, 404);
  assert.ok((await response.json()).error);
  assert.deepEqual(inventoryState(db), before);
  assert.deepEqual(before.inventories.map(row => row.quantity), [10, 5]);
  assert.equal(before.transfers.length, 0);
});

test('Недостаточный остаток — 409', async t => {
  const { db, base } = await setup(t);
  const before = inventoryState(db);
  const response = await send(base, '/api/transfers', 'POST', { fromId: 1, toId: 2, quantity: 99 });
  assert.equal(response.status, 409);
  assert.ok((await response.json()).error);
  assert.deepEqual(inventoryState(db), before);
});

test('Некорректные параметры переноса — 400', async t => {
  const { db, base } = await setup(t);
  const before = inventoryState(db);
  for (const data of [
    { fromId: 1, toId: 2, quantity: 0 },
    { fromId: 1, toId: 2, quantity: -2 },
    { fromId: 1, toId: 2, quantity: '3' },
    { fromId: 1, toId: 1, quantity: 2 }
  ]) {
    const response = await send(base, '/api/transfers', 'POST', data);
    assert.equal(response.status, 400);
    assert.ok((await response.json()).error);
  }
  assert.deepEqual(inventoryState(db), before);
});
