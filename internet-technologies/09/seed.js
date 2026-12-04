const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const db = new DatabaseSync(path.join(__dirname, 'data.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    done INTEGER NOT NULL DEFAULT 0
  )
`);

const titles = [
  'Сделать домашнее задание', 'Прочитать главу', 'Купить продукты',
  'Подготовить отчёт', 'Отправить отчёт', 'Проверить почту',
  'Позвонить другу', 'Убрать комнату', 'Вымыть посуду',
  'Сходить в библиотеку', 'Повторить SQL', 'Выучить термины',
  'Сделать презентацию', 'Сдать лабораторную', 'Проверить расписание',
  'Подготовить конспект', 'Купить тетрадь', 'Посмотреть лекцию',
  'Написать план', 'Проверить задачи', 'Отправить письмо',
  'Сделать упражнение', 'Повторить JavaScript', 'Подготовить проект'
];

const find = db.prepare('SELECT id FROM tasks WHERE title = ?');
const add = db.prepare('INSERT INTO tasks (title, description, done) VALUES (?, ?, ?)');

let added = 0;

for (let i = 0; i < titles.length; i++) {
  if (!find.get(titles[i])) {
    add.run(titles[i], 'Пример задачи для ЛР8', i % 2);
    added++;
  }
}

console.log('Добавлено задач:', added);
console.log('Всего задач:', db.prepare('SELECT COUNT(*) AS total FROM tasks').get().total);

db.close();