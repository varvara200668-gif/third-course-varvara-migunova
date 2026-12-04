const tasksList = document.querySelector('#tasks');
const message = document.querySelector('#message');
const totalText = document.querySelector('#total');
const pageInfo = document.querySelector('#page-info');
const prev = document.querySelector('#prev');
const next = document.querySelector('#next');

const filters = {
  search: '',
  done: '',
  sort: 'id',
  order: 'asc',
  page: 1,
  limit: 5
};

let pagination = { page: 1, pages: 0, total: 0 };
let requestNumber = 0;

async function request(url, options) {
  const response = await fetch(url, options);
  if (response.status === 204) return null;

  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Ошибка запроса');
  return data;
}

function tasksUrl() {
  const params = new URLSearchParams({
    search: filters.search,
    sort: filters.sort,
    order: filters.order,
    page: String(filters.page),
    limit: String(filters.limit)
  });

  if (filters.done !== '') params.set('done', filters.done);
  return '/api/tasks?' + params.toString();
}

function render(tasks) {
  tasksList.replaceChildren();
  totalText.textContent = 'Найдено задач: ' + pagination.total;
  pageInfo.textContent = 'Страница ' + pagination.page + ' из ' + pagination.pages;

  prev.disabled = filters.page <= 1 || pagination.pages === 0;
  next.disabled = filters.page >= pagination.pages;

  if (tasks.length === 0) {
    const item = document.createElement('li');
    item.textContent = 'Задачи не найдены';
    tasksList.append(item);
    return;
  }

  for (const task of tasks) {
    const item = document.createElement('li');
    if (task.done) item.classList.add('completed');

    const details = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'task-title';
    title.textContent = task.id + '. ' + task.title;
    details.append(title);

    if (task.description) {
      const description = document.createElement('p');
      description.className = 'task-description';
      description.textContent = task.description;
      details.append(description);
    }

    const buttons = document.createElement('div');
    buttons.className = 'task-buttons';

    const doneButton = document.createElement('button');
    doneButton.textContent = task.done ? 'Вернуть' : 'Выполнить';

    doneButton.addEventListener('click', async () => {
      try {
        await request('/api/tasks/' + task.id, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ done: !task.done })
        });
        await loadTasks();
      } catch (error) {
        message.textContent = error.message;
      }
    });

    const deleteButton = document.createElement('button');
    deleteButton.textContent = 'Удалить';

    deleteButton.addEventListener('click', async () => {
      if (!confirm('Удалить задачу?')) return;

      try {
        await request('/api/tasks/' + task.id, { method: 'DELETE' });
        await loadTasks();
      } catch (error) {
        message.textContent = error.message;
      }
    });

    buttons.append(doneButton, deleteButton);
    item.append(details, buttons);
    tasksList.append(item);
  }
}

async function loadTasks() {
  const currentRequest = ++requestNumber;
  message.textContent = 'Загрузка...';

  try {
    const data = await request(tasksUrl());
    if (currentRequest !== requestNumber) return;

    pagination = data.pagination;

    if (pagination.pages > 0 && filters.page > pagination.pages) {
      filters.page = pagination.pages;
      await loadTasks();
      return;
    }

    if (pagination.pages === 0 && filters.page !== 1) {
      filters.page = 1;
      await loadTasks();
      return;
    }

    message.textContent = '';
    render(data.items);
  } catch (error) {
    if (currentRequest === requestNumber) {
      message.textContent = error.message;
      tasksList.replaceChildren();
      totalText.textContent = '';
      pageInfo.textContent = '';
      prev.disabled = true;
      next.disabled = true;
    }
  }
}

for (const id of ['search', 'done-filter', 'sort', 'order', 'limit']) {
  const element = document.getElementById(id);

  element.addEventListener(id === 'search' ? 'input' : 'change', () => {
    const key = id === 'done-filter' ? 'done' : id;

    filters[key] = id === 'limit' ? Number(element.value) : element.value;
    filters.page = 1;
    loadTasks();
  });
}

prev.addEventListener('click', () => {
  if (filters.page <= 1) return;
  filters.page--;
  loadTasks();
});

next.addEventListener('click', () => {
  if (filters.page >= pagination.pages) return;
  filters.page++;
  loadTasks();
});

document.querySelector('#add-form').addEventListener('submit', async (event) => {
  event.preventDefault();

  const title = document.querySelector('#title').value.trim();
  const description = document.querySelector('#description').value.trim();

  if (!title) {
    message.textContent = 'Введите название';
    return;
  }

  try {
    await request('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description })
    });

    event.target.reset();
    await loadTasks();
  } catch (error) {
    message.textContent = error.message;
  }
});

loadTasks();

let inventories = [];
let transfers = [];
const transferForm = document.querySelector('#transfer-form');
const transferButton = transferForm.querySelector('button');
const transferMessage = document.querySelector('#transfer-message');

function renderInventories() {
  const list = document.querySelector('#inventory-list');
  const from = document.querySelector('#from-id');
  const to = document.querySelector('#to-id');
  const oldFrom = from.value;
  const oldTo = to.value;
  list.replaceChildren();
  from.replaceChildren();
  to.replaceChildren();
  let total = 0;

  for (const inventory of inventories) {
    const li = document.createElement('li');
    li.textContent = inventory.name + ': ' + inventory.quantity;
    list.append(li);
    total += inventory.quantity;

    const option = document.createElement('option');
    option.value = inventory.id;
    option.textContent = inventory.name;
    from.append(option);
    to.append(option.cloneNode(true));
  }
  if (oldFrom) from.value = oldFrom;
  if (oldTo) to.value = oldTo;
  else if (inventories.length > 1) to.selectedIndex = 1;

  document.querySelector('#inventory-total').textContent = 'Общий остаток: ' + total;
  const history = document.querySelector('#transfer-list');
  history.replaceChildren();
  if (transfers.length === 0) {
    const li = document.createElement('li');
    li.textContent = 'История пуста';
    history.append(li);
  }
  for (const transfer of transfers) {
    const li = document.createElement('li');
    const source = inventories.find(item => item.id === transfer.from_id);
    const destination = inventories.find(item => item.id === transfer.to_id);
    li.textContent = source.name + ' → ' + destination.name + ': ' +
      transfer.quantity + ' | ' + transfer.created_at;
    history.append(li);
  }
}

async function refreshInventories() {
  const rows = await request('/api/inventories');
  const history = await request('/api/transfers');
  inventories = rows;
  transfers = history;
  renderInventories();
}

async function sendTransfer(fromId, toId, quantity) {
  return request('/api/transfers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fromId, toId, quantity })
  });
}

transferForm.addEventListener('submit', async event => {
  event.preventDefault();
  const fromId = Number(document.querySelector('#from-id').value);
  const toId = Number(document.querySelector('#to-id').value);
  const quantity = Number(document.querySelector('#quantity').value);
  transferButton.disabled = true;
  transferMessage.textContent = 'Выполнение операции...';
  let resultMessage;
  try {
    await sendTransfer(fromId, toId, quantity);
    resultMessage = 'Перенос выполнен';
    document.querySelector('#quantity').value = '';
  } catch (error) {
    resultMessage = 'Ошибка: ' + error.message;
  }
  try {
    await refreshInventories();
    transferMessage.textContent = resultMessage;
    transferButton.disabled = false;
  } catch (error) {
    transferMessage.textContent = resultMessage + '. Не удалось обновить данные. Обновите страницу.';
  }
});

refreshInventories().then(() => {
  transferButton.disabled = false;
}).catch(error => {
  transferMessage.textContent = 'Ошибка: ' + error.message;
});
