// Форма заявки жильца: список домов из API, счётчик символов и отправка POST.
// Если пользователь авторизован, автозаполняет имя, фамилию, email и телефон.
(function () {
  'use strict';

  const { apiGet, el, clear } = window.Pobeda;

  const form = document.getElementById('appeal-form');
  const resultBox = document.getElementById('appeal-result');
  const houseSelect = document.getElementById('appeal-house');
  const messageField = document.getElementById('appeal-message');
  const counter = document.getElementById('appeal-counter');
  const submitButton = document.getElementById('appeal-submit');

  const MAX_LENGTH = 4000;

  function showMessage(text, isError) {
    clear(resultBox);
    resultBox.appendChild(el('div', {
      class: `form-message${isError ? ' error' : ''}`,
      role: isError ? 'alert' : 'status',
      text,
    }));
    resultBox.scrollIntoView({ block: 'center' });
  }

  function showFieldErrors(fields) {
    clear(resultBox);
    const list = el('ul', {}, Object.entries(fields || {}).map(([, text]) => el('li', { text })));
    resultBox.appendChild(el('div', { class: 'form-message error' }, [
      el('strong', { text: 'Проверьте заполнение полей:' }),
      list,
    ]));
    resultBox.scrollIntoView({ block: 'center' });
  }

  async function loadHouses() {
    if (!houseSelect) return;
    try {
      const { data } = await apiGet('/houses');
      data.forEach((house) => {
        houseSelect.appendChild(el('option', { value: house.id, text: house.title }));
      });
    } catch {
      // Без списка домов форма всё равно работает: адрес можно вписать вручную.
    }
  }

  async function autofillFromSession() {
    try {
      const response = await fetch('/api/auth/me', {
        credentials: 'same-origin',
      });
      const body = await response.json().catch(() => null);
      
      if (response.ok && body?.data?.user) {
        const user = body.data.user;
        const firstNameField = document.getElementById('appeal-name');
        const lastNameField = document.getElementById('appeal-last-name');
        const emailField = document.getElementById('appeal-email');
        const phoneField = document.getElementById('appeal-phone');
        
        if (firstNameField && user.first_name) firstNameField.value = user.first_name;
        if (lastNameField && user.last_name) lastNameField.value = user.last_name;
        if (emailField && user.email) emailField.value = user.email;
        if (phoneField && user.phone) phoneField.value = user.phone;
      }
    } catch {
      // Нет сессии или ошибка — форма остаётся пустой
    }
  }

  async function submit(event) {
    event.preventDefault();

    const data = new FormData(form);
    const firstName = String(data.get('first_name') || '').trim();
    const lastName = String(data.get('last_name') || '').trim();
    const fullName = `${firstName} ${lastName}`.trim();
    
    const payload = {
      full_name: fullName,
      phone: String(data.get('phone') || '').trim(),
      house_id: data.get('house_id') ? Number(data.get('house_id')) : null,
      address_text: String(data.get('address_text') || '').trim(),
      scheduled_at: String(data.get('scheduled_at') || '').trim() || null,
      category: String(data.get('category') || ''),
      message: String(data.get('message') || '').trim(),
      consent: data.get('consent') === 'on',
      company: String(data.get('company') || ''), // ловушка для ботов, человек её не видит
    };

    submitButton.disabled = true;
    submitButton.textContent = 'Отправляем…';

    try {
      const response = await fetch('/api/appeals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => null);

      if (!response.ok) {
        const error = body && body.error;
        if (error && error.fields) showFieldErrors(error.fields);
        else showMessage(error ? error.message : 'Не удалось отправить заявку.', true);
        return;
      }

      form.reset();
      if (counter) counter.textContent = '0';
      const publicId = body && body.data ? body.data.public_id : null;
      showMessage(
        publicId
          ? `Заявка принята. Номер обращения: ${publicId}. Сохраните его, чтобы уточнить статус.`
          : 'Заявка принята.',
        false,
      );
    } catch {
      showMessage('Сервер недоступен. Попробуйте отправить заявку позже.', true);
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Отправить заявку';
    }
  }

  messageField?.addEventListener('input', () => {
    if (counter) counter.textContent = String(messageField.value.length);
  });

  form?.addEventListener('submit', submit);
  loadHouses();
  autofillFromSession();

  // Сообщение об ограничении длины — прямо в подсказке под полем.
  if (messageField) messageField.maxLength = MAX_LENGTH;
})();
