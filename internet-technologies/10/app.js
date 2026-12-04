const express = require('express');
const path = require('node:path');
const { isPositiveInteger } = require('./validation');

function createApp(db) {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

  db.exec('PRAGMA foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      done INTEGER NOT NULL DEFAULT 0
    )
  `);

  function toTask(row) {
    return { ...row, done: Boolean(row.done) };
  }

  function positiveNumber(value, defaultValue, max) {
    if (value === undefined) return defaultValue;
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;

    const number = Number(value);
    if (!Number.isSafeInteger(number) || number > max) return null;
    return number;
  }

  app.get('/api/tasks', (req, res) => {
    const page = positiveNumber(req.query.page, 1, 1000000);
    const limit = positiveNumber(req.query.limit, 5, 50);
    const search = req.query.search ?? '';
    const done = req.query.done ?? '';
    const sort = req.query.sort ?? 'id';
    const order = req.query.order ?? 'asc';

    const columns = { id: 'id', title: 'title', done: 'done' };

    if (page === null || limit === null ||
        typeof search !== 'string' || search.length > 100 ||
        !['', 'true', 'false'].includes(done) ||
        typeof sort !== 'string' || !Object.hasOwn(columns, sort) ||
        !['asc', 'desc'].includes(order)) {
      return res.status(400).json({ error: 'Некорректные параметры запроса' });
    }

    const conditions = [];
    const values = [];

    if (search.trim()) {
      conditions.push('title LIKE ?');
      values.push('%' + search.trim() + '%');
    }

    if (done !== '') {
      conditions.push('done = ?');
      values.push(done === 'true' ? 1 : 0);
    }

    const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';

    const total = db.prepare('SELECT COUNT(*) AS total FROM tasks' + where)
      .get(...values).total;

    const offset = (page - 1) * limit;
    const additionalSort = sort === 'id' ? '' : ', id ASC';

    const sql = 'SELECT * FROM tasks' + where +
      ' ORDER BY ' + columns[sort] + ' ' + order.toUpperCase() + additionalSort +
      ' LIMIT ? OFFSET ?';

    const rows = db.prepare(sql).all(...values, limit, offset);

    res.json({
      items: rows.map(toTask),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  });

  app.get('/api/tasks/:id', (req, res) => {
    const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Задача не найдена' });
    res.json(toTask(row));
  });

  app.post('/api/tasks', (req, res) => {
    const { title, description = '' } = req.body || {};

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Введите название' });
    }

    if (typeof description !== 'string') {
      return res.status(400).json({ error: 'Описание должно быть строкой' });
    }

    const result = db.prepare(
      'INSERT INTO tasks (title, description) VALUES (?, ?)'
    ).run(title.trim(), description.trim());

    const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(toTask(row));
  });

  app.patch('/api/tasks/:id', (req, res) => {
    const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Задача не найдена' });

    const body = req.body || {};
    const title = body.title === undefined ? row.title : body.title;
    const description = body.description === undefined ? row.description : body.description;
    const done = body.done === undefined ? Boolean(row.done) : body.done;

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Введите название' });
    }

    if (typeof description !== 'string' || typeof done !== 'boolean') {
      return res.status(400).json({ error: 'Проверьте описание и признак выполнения' });
    }

    db.prepare('UPDATE tasks SET title = ?, description = ?, done = ? WHERE id = ?')
      .run(title.trim(), description.trim(), Number(done), row.id);

    const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(row.id);
    res.json(toTask(updated));
  });

  app.delete('/api/tasks/:id', (req, res) => {
    const result = db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Задача не найдена' });
    }

    res.status(204).end();
  });

  db.exec(`
    CREATE TABLE IF NOT EXISTS inventories (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      quantity INTEGER NOT NULL CHECK(quantity >= 0)
    );
    CREATE TABLE IF NOT EXISTS transfers (
      id INTEGER PRIMARY KEY,
      from_id INTEGER NOT NULL REFERENCES inventories(id),
      to_id INTEGER NOT NULL REFERENCES inventories(id),
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CHECK(from_id <> to_id)
    );
  `);

  db.prepare('INSERT OR IGNORE INTO inventories (id, name, quantity) VALUES (?, ?, ?)')
    .run(1, 'Склад A', 10);
  db.prepare('INSERT OR IGNORE INTO inventories (id, name, quantity) VALUES (?, ?, ?)')
    .run(2, 'Склад B', 5);

  function transferTx(fromId, toId, quantity) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const source = db.prepare(
        'UPDATE inventories SET quantity = quantity - ? WHERE id = ? AND quantity >= ?'
      ).run(quantity, fromId, quantity);

      if (source.changes !== 1) throw new Error('SOURCE_UNAVAILABLE');

      const destination = db.prepare(
        'UPDATE inventories SET quantity = quantity + ? WHERE id = ?'
      ).run(quantity, toId);

      if (destination.changes !== 1) throw new Error('DESTINATION_NOT_FOUND');

      const log = db.prepare(
        'INSERT INTO transfers (from_id, to_id, quantity) VALUES (?, ?, ?)'
      ).run(fromId, toId, quantity);

      db.exec('COMMIT');
      return { id: Number(log.lastInsertRowid), fromId, toId, quantity };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  app.get('/api/inventories', (req, res) => {
    res.json(db.prepare('SELECT id, name, quantity FROM inventories ORDER BY id').all());
  });

  app.get('/api/transfers', (req, res) => {
    res.json(db.prepare(
      'SELECT id, from_id, to_id, quantity, created_at FROM transfers ORDER BY id DESC LIMIT 50'
    ).all());
  });

  app.post('/api/transfers', (req, res) => {
    const { fromId, toId, quantity } = req.body ?? {};

    if (!isPositiveInteger(fromId) || !isPositiveInteger(toId) ||
        !isPositiveInteger(quantity) || fromId === toId) {
      return res.status(400).json({ error: 'Некорректные параметры' });
    }

    try {
      res.status(201).json(transferTx(fromId, toId, quantity));
    } catch (error) {
      if (error.message === 'SOURCE_UNAVAILABLE') {
        return res.status(409).json({ error: 'Источник не найден или недостаточный остаток' });
      }
      if (error.message === 'DESTINATION_NOT_FOUND') {
        return res.status(404).json({ error: 'Получатель не найден' });
      }
      console.error(error);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });

  app.use((error, req, res, next) => {
    if (error.status === 400) {
      return res.status(400).json({ error: 'Некорректный JSON' });
    }

    console.error(error);
    res.status(500).json({ error: 'Ошибка сервера' });
  });

  return app;
}

module.exports = { createApp };
