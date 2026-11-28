1. Запуск

npm install

npm run seed

node server.js


2. Структура проекта

```text
08/![page2.png](..%2F..%2F..%2F..%2FOneDrive%2F%C8%E7%EE%E1%F0%E0%E6%E5%ED%E8%FF%2F%D1%ED%E8%EC%EA%E8%20%FD%EA%F0%E0%ED%E0%2Fpage2.png)
├── server.js
├── seed.js
├── package.json
├── package-lock.json
├── .gitignore
├── README.md
└── public/
    ├── index.html
    ├── style.css
    └── app.js
```

data.db создаётся автоматически.

3. Параметры API

| Параметр | Значения |
|---|---|
| search | Текст до 100 символов |
| done | true, false |
| sort | id, title, done |
| order | asc, desc |
| page | От 1 до 1000000 |
| limit | От 1 до 50 |

4. Пример JSON-ответа


{
  "items": [
    {"id": 1, "title": "Отчёт", "description": "", "done": false}
  ],
  "pagination": {
    "page": 1,
    "limit": 5,
    "total": 20,
    "pages": 4
  }
}

5. SQL-запросы

Поиск и фильтрация:

SELECT * FROM tasks WHERE title LIKE ? AND done = ?;


Сортировка:

SELECT * FROM tasks ORDER BY title ASC;

Пагинация:

SELECT * FROM tasks LIMIT 5 OFFSET 5;


6. Защита от SQL-инъекций

Поля сортировки выбираются только из списка id, title, done. Для значений используются параметризованные запросы с ?.

7. Проверки

| Проверка | Ожидаемый результат |
|---|---|
| Страницы 1 и 2 | Разные задачи |
| Поиск + фильтр | Только подходящие задачи |
| Сортировка по ID и названию | Правильный порядок |
| Несуществующее название | Пустой список |
| ?sort=nonexistent | Ошибка 400 |
| Удаление с последней страницы | Переход на существующую страницу |
| Перезапуск сервера | Данные сохраняются |

total показывает число всех подходящих задач, а не только текущей страницы.

8. Скриншоты

![PAGE](screenshots/page.png)
![PAGE1](screenshots/page1.png)
![PAGE2](screenshots/page2.png)
![SEARCH](screenshots/search.png)
![ERROR](screenshots/error400.png)

9. Серверная фильтрация

array.filter() обрабатывает уже загруженные данные в браузере.

Серверная фильтрация выполняется в SQLite и отправляет браузеру только нужные записи.
