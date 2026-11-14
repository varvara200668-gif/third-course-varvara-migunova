const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');

const app = express();
const db = new Database(path.join(__dirname, 'data.db'));

app.use(express.json());

db.prepare(`
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    done INTEGER NOT NULL DEFAULT 0
  )
`).run();

function formatTask(task) {
  return { ...task, done: Boolean(task.done) };
}

app.get('/api/tasks', (req, res) => {
  let sql = 'SELECT * FROM tasks WHERE 1 = 1';
  const params = [];

  if (req.query.done !== undefined) {
    if (req.query.done !== 'true' && req.query.done !== 'false') {
      return res.status(400).json({ error: 'done must be true or false' });
    }

    sql += ' AND done = ?';
    params.push(req.query.done === 'true' ? 1 : 0);
  }

  if (req.query.q !== undefined) {
    if (typeof req.query.q !== 'string') {
      return res.status(400).json({ error: 'q must be text' });
    }

    sql += ' AND title LIKE ?';
    params.push('%' + req.query.q + '%');
  }

  sql += ' ORDER BY id';

  const tasks = db.prepare(sql).all(...params);
  res.json(tasks.map(formatTask));
});

app.get('/api/tasks/:id', (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Invalid id' });
  }

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);

  if (!task) {
    return res.status(404).json({ error: 'Task not found' });
  }

  res.json(formatTask(task));
});

app.post('/api/tasks', (req, res) => {
  const { title, description = '', done = false } = req.body || {};

  if (typeof title !== 'string' || !title.trim() ||
      typeof description !== 'string' || typeof done !== 'boolean') {
    return res.status(400).json({ error: 'Invalid task data' });
  }

  const result = db.prepare(
    'INSERT INTO tasks (title, description, done) VALUES (?, ?, ?)'
  ).run(title.trim(), description.trim(), done ? 1 : 0);

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?')
    .get(result.lastInsertRowid);

  res.status(201).json(formatTask(task));
});

app.patch('/api/tasks/:id', (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Invalid id' });
  }

  const current = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);

  if (!current) {
    return res.status(404).json({ error: 'Task not found' });
  }

  const body = req.body || {};
  const title = body.title === undefined ? current.title : body.title;
  const description = body.description === undefined
    ? current.description : body.description;
  const done = body.done === undefined ? Boolean(current.done) : body.done;

  if (typeof title !== 'string' || !title.trim() ||
      typeof description !== 'string' || typeof done !== 'boolean') {
    return res.status(400).json({ error: 'Invalid task data' });
  }

  db.prepare(
    'UPDATE tasks SET title = ?, description = ?, done = ? WHERE id = ?'
  ).run(title.trim(), description.trim(), done ? 1 : 0, id);

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  res.json(formatTask(task));
});

app.delete('/api/tasks/:id', (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Invalid id' });
  }

  const result = db.prepare('DELETE FROM tasks WHERE id = ?').run(id);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Task not found' });
  }

  res.status(204).end();
});

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON' });
  }

  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(3000, () => {
  console.log('Server: http://localhost:3000');
});