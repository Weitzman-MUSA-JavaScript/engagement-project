// Account interface: sign in / sign up, inbox, "My classes" with
// countdowns, the list of people who joined a host's class (with email and
// text links), and calendar files with reminders.

import { icon } from './icons.js';
import { DEMO_USER, friendlyError } from './auth.js';
import { countdown, me, startOf } from './me.js';
import { esc, relativeTime, whenText } from './ui.js';

function dialog(id) {
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('dialog');
    el.id = id;
    el.className = 'small-dialog';
    document.body.appendChild(el);
  }
  return el;
}

// Calendar file with reminders one day and one hour before.
function icsFor(c) {
  const start = startOf(c);
  const end = new Date(start.getTime() + 3 * 3600e3);
  const f = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}0000`;
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const text = (s) => String(s || '').replace(/[,;\\]/g, (m) => `\\${m}`).replace(/\n/g, ' ');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Library of People//EN', 'BEGIN:VEVENT',
    `UID:${c.id}@library-of-people`, `DTSTAMP:${now}`, `DTSTART:${f(start)}`, `DTEND:${f(end)}`,
    `SUMMARY:${text(c.title)}`, 'LOCATION:Old Polacca Day School grounds',
    `DESCRIPTION:${text(`Outdoor class${c.host ? ` with ${c.host}` : ''}. ${c.description || ''}`)}`,
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', `DESCRIPTION:Tomorrow: ${text(c.title)}`, 'END:VALARM',
    'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:In one hour: ${text(c.title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

function downloadIcs(c) {
  const url = URL.createObjectURL(new Blob([icsFor(c)], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${c.title.replace(/[^\w]+/g, '-').toLowerCase()}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function initAccount(app, auth) {
  const { store } = app;
  const area = document.getElementById('account-area');
  const strip = document.getElementById('mine');
  let pending = null; // resolves a requireAuth() call

  // ---------- Sign in / sign up ----------
  const acct = dialog('account-dialog');
  function openAccount(reason = '', tab = 'signin') {
    acct.innerHTML = `
      <form method="dialog" class="dialog-body account-form" novalidate>
        <div class="dialog-head"><h2>${tab === 'signin' ? 'Sign in' : 'Create account'}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
        ${reason ? `<p class="lead">${esc(reason)}</p>` : ''}
        ${tab === 'signin' && auth.mode === 'local'
          ? `
          <button type="button" class="demo-login" id="demo-login">
            <span class="avatar" aria-hidden="true">${esc(DEMO_USER.name.charAt(0))}</span>
            <span><strong>Continue as ${esc(DEMO_USER.name)}</strong><br><span class="muted">Demo account</span></span>
          </button>
          <p class="or">or sign in</p>`
          : ''}
        ${tab === 'signup'
          ? `
          <label class="field">Name<input name="name" autocomplete="name" required></label>`
          : ''}
        <label class="field">Email<input name="email" type="email" autocomplete="email" required value="${tab === 'signin' && auth.mode === 'local' ? DEMO_USER.email : ''}"></label>
        <label class="field">Password<input name="password" type="password" autocomplete="${tab === 'signin' ? 'current-password' : 'new-password'}" minlength="6" required value="${tab === 'signin' && auth.mode === 'local' ? 'demo1234' : ''}"></label>
        ${tab === 'signup'
          ? `
          <label class="field">Phone <span class="muted">(optional)</span><input name="phone" type="tel" autocomplete="tel"></label>
          <fieldset class="chip-group"><legend>Remind me by</legend>
            <label class="check"><input type="checkbox" name="notifyEmail" checked> Email</label>
            <label class="check"><input type="checkbox" name="notifySms"> Text</label>
          </fieldset>
          <p class="hint">Only hosts of classes you join see your email and phone.</p>`
          : ''}
        <p class="field-error" role="alert"></p>
        <button type="submit" class="btn btn-primary wide">${tab === 'signin' ? 'Sign in' : 'Create account'}</button>
        <p class="switch">${tab === 'signin' ? 'New here? <button type="button" class="link-btn" data-tab="signup">Create an account</button>' : 'Have an account? <button type="button" class="link-btn" data-tab="signin">Sign in</button>'}</p>
        ${auth.mode === 'local' ? '<p class="hint">Demo mode: accounts are kept in this browser only.</p>' : ''}
      </form>`;
    const form = acct.querySelector('form');
    acct.querySelector('[data-close]').addEventListener('click', () => acct.close());
    acct.querySelector('[data-tab]').addEventListener('click', (e) => openAccount(reason, e.target.dataset.tab));
    const demoBtn = acct.querySelector('#demo-login');
    if (demoBtn) {
      demoBtn.addEventListener('click', async () => {
        await auth.signIn(DEMO_USER.email, 'demo1234');
        acct.close();
        app.toast(`Signed in as ${auth.user.name}.`);
      });
    }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = form.querySelector('.field-error');
      const v = (n) => (form.elements[n] ? form.elements[n].value.trim() : '');
      if (tab === 'signup' && !v('name')) {
        err.textContent = 'Add your name.';
        return;
      }
      if (!/^\S+@\S+\.\S+$/.test(v('email'))) {
        err.textContent = 'Add a valid email.';
        return;
      }
      try {
        if (tab === 'signup') {
          const user = await auth.signUp({
            name: v('name'), email: v('email'), password: form.elements.password.value, phone: v('phone'),
            notifyEmail: form.elements.notifyEmail.checked, notifySms: form.elements.notifySms.checked,
          });
          await store.add('messages', { to: user.uid, kind: 'welcome', text: `Welcome, ${user.name}! Host a class in Teach, or join one in Learn.`, read: false });
        } else {
          await auth.signIn(v('email'), form.elements.password.value);
        }
        acct.close();
        app.toast(`Signed in as ${auth.user.name}.`);
      } catch (error) {
        err.textContent = friendlyError(error);
      }
    });
    if (!acct.open) {
      acct.showModal();
    }
    (acct.querySelector('#demo-login') || form.querySelector('input')).focus();
  }
  acct.addEventListener('close', () => {
    if (pending) {
      pending(auth.user);
      pending = null;
    }
  });

  app.requireAuth = (reason) => {
    if (auth.user) {
      return Promise.resolve(auth.user);
    }
    openAccount(reason);
    return new Promise((resolve) => {
      pending = resolve;
    });
  };

  // ---------- Header: sign in, inbox, menu ----------
  function renderArea() {
    if (!auth.user) {
      area.innerHTML = '<button type="button" class="btn btn-primary btn-small" id="signin-btn">Sign in</button>';
      area.querySelector('#signin-btn').addEventListener('click', () => openAccount());
      return;
    }
    const unread = store.state.messages.filter((m) => !m.read).length;
    area.innerHTML = `
      <button type="button" class="icon-btn bell" id="inbox-btn" aria-label="Messages${unread ? `, ${unread} unread` : ''}">
        ${icon('bell')}${unread ? `<span class="count">${unread}</span>` : ''}</button>
      <details class="menu">
        <summary class="avatar" aria-label="Account menu">${esc(auth.user.name.charAt(0).toUpperCase())}</summary>
        <div class="menu-pop">
          <p class="menu-who"><strong>${esc(auth.user.name)}</strong><br><span class="muted">${esc(auth.user.email)}</span>${auth.user.phone ? `<br><span class="muted">${esc(auth.user.phone)}</span>` : ''}</p>
          <button type="button" class="link-btn" id="signout-btn">Sign out</button>
        </div>
      </details>`;
    area.querySelector('#inbox-btn').addEventListener('click', openInbox);
    area.querySelector('#signout-btn').addEventListener('click', async () => {
      await auth.signOut();
      app.toast('Signed out.');
    });
  }

  // ---------- Inbox ----------
  const inbox = dialog('inbox-dialog');
  function openInbox() {
    const msgs = [...store.state.messages].sort((a, b) => b.createdAt - a.createdAt);
    inbox.innerHTML = `
      <div class="dialog-body">
        <div class="dialog-head"><h2>Messages</h2><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
        <ul class="inbox">${msgs.map((m) => `<li class="${m.read ? '' : 'unread'}"><p>${esc(m.text)}</p><span class="muted">${relativeTime(m.createdAt)}</span></li>`).join('') || '<li class="empty">No messages yet.</li>'}</ul>
      </div>`;
    inbox.querySelector('[data-close]').addEventListener('click', () => inbox.close());
    inbox.showModal();
    const unread = msgs.filter((m) => !m.read).map((m) => m.id);
    if (unread.length) {
      store.markRead(unread);
    }
  }

  // ---------- People who joined (for hosts) ----------
  const people = dialog('people-dialog');
  function openPeople(c) {
    const list = store.state.hostJoins.filter((j) => j.classId === c.id);
    const emails = list.map((j) => j.email).filter(Boolean);
    const phones = list.map((j) => j.phone).filter(Boolean);
    const subject = encodeURIComponent(`${c.title}, ${whenText(c)}`);
    people.innerHTML = `
      <div class="dialog-body">
        <div class="dialog-head"><h2>${esc(c.title)}</h2><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
        <p class="muted">${esc(whenText(c))} · ${list.length} joined</p>
        <ul class="people">${list.map((j) => `<li><strong>${esc(j.name)}</strong><span class="muted">${esc(j.email || '')}${j.phone ? ` · ${esc(j.phone)}` : ''}</span></li>`).join('') || '<li class="empty">No one has joined yet.</li>'}</ul>
        <div class="row">
          ${emails.length ? `<a class="btn btn-small" href="mailto:?bcc=${encodeURIComponent(emails.join(','))}&subject=${subject}">${icon('mail')}Email all</a>` : ''}
          ${phones.length ? `<a class="btn btn-small" href="sms:${phones.join(',')}">${icon('chat')}Text all</a>` : ''}
        </div>
        ${emails.length ? `<p class="hint">Emails: ${esc(emails.join(', '))}</p>` : ''}
      </div>`;
    people.querySelector('[data-close]').addEventListener('click', () => people.close());
    people.showModal();
  }

  // ---------- My classes strip ----------
  function myUpcoming() {
    const now = Date.now() - 3 * 3600e3;
    return store.state.classes
      .filter((c) => me.role(c) && startOf(c) && startOf(c) >= now)
      .sort((a, b) => startOf(a) - startOf(b));
  }

  let stripOpen = false;
  function renderStrip() {
    if (!auth.user) {
      strip.innerHTML = '<p class="mine-empty">Sign in to see your classes and reminders.</p>';
      return;
    }
    const list = myUpcoming();
    if (!list.length) {
      strip.innerHTML = '<p class="mine-empty">No upcoming classes yet.</p>';
      return;
    }
    const next = list[0];
    const cards = list.slice(0, 4).map((c) => {
      const role = me.role(c);
      const count = role === 'hosting' ? store.state.hostJoins.filter((j) => j.classId === c.id).length : 0;
      return `<li class="mine-card ${role}">
        <span class="mine-icon">${icon(c.activity)}</span>
        <div class="mine-text">
          <p class="mine-line"><strong>${esc(c.title)}</strong></p>
          <p class="mine-line muted">${esc(whenText(c))} · ${role === 'hosting' ? '★ Hosting' : '✓ Joined'}</p>
          <p class="mine-line countdown">${countdown(startOf(c))}</p>
        </div>
        <div class="mine-actions">
          <button type="button" class="icon-btn" data-map="${c.id}" aria-label="Show ${esc(c.title)} on map" title="Show on map">${icon('pin')}</button>
          <button type="button" class="icon-btn" data-cal="${c.id}" aria-label="Add ${esc(c.title)} to calendar" title="Add to calendar">${icon('calendar')}</button>
          ${role === 'hosting' ? `<button type="button" class="icon-btn people-btn" data-people="${c.id}" aria-label="${count} joined ${esc(c.title)}" title="People who joined">${icon('people')}<span class="count">${count}</span></button>` : ''}
        </div>
      </li>`;
    }).join('');
    strip.innerHTML = `
      <button type="button" class="mine-next" data-toggle aria-expanded="${stripOpen}" aria-controls="mine-list">
        <span class="mine-next-icon">${icon(next.activity)}</span>
        <span class="mine-next-text"><span class="mine-next-label">Next</span> <strong>${esc(next.title)}</strong></span>
        <span class="countdown">${countdown(startOf(next))}</span>
        <span class="chev" aria-hidden="true">›</span>
        <span class="sr-only">. ${list.length} upcoming class${list.length === 1 ? '' : 'es'}. Show details.</span>
      </button>
      <div id="mine-list" class="mine-list" ${stripOpen ? '' : 'hidden'}>
        <ul class="mine-cards">${cards}</ul>
        <button type="button" class="link-btn" data-all>${list.length > 4 ? `See all ${list.length}` : 'See them in Join a class'}</button>
      </div>`;
  }

  strip.addEventListener('click', (e) => {
    const find = (attr) => store.state.classes.find((c) => c.id === e.target.closest(`[${attr}]`).getAttribute(attr));
    if (e.target.closest('[data-toggle]')) {
      stripOpen = !stripOpen;
      renderStrip();
      strip.querySelector('[data-toggle]').focus();
    } else if (e.target.closest('[data-map]')) {
      app.showTab('learn', { part: 'join', focus: find('data-map').id });
    } else if (e.target.closest('[data-cal]')) {
      downloadIcs(find('data-cal'));
    } else if (e.target.closest('[data-people]')) {
      openPeople(find('data-people'));
    } else if (e.target.closest('[data-all]')) {
      app.showTab('learn', { part: 'join', mine: true });
    }
  });

  // ---------- Joining a class ----------
  app.joinClass = async (c) => {
    const user = await app.requireAuth('Sign in to join this class.');
    if (!user || me.hasJoined(c.id)) {
      return false;
    }
    if (c.ownerId === user.uid) {
      app.toast('This is your own class.', 'warn');
      return false;
    }
    await store.add('joins', {
      classId: c.id, hostId: c.ownerId || '', userId: user.uid,
      name: user.name, email: user.notifyEmail === false ? '' : user.email, phone: user.notifySms ? (user.phone || '') : '',
    });
    await store.join(c.id);
    await store.add('messages', { to: user.uid, kind: 'joined', classId: c.id, text: `You're in: ${c.title}, ${whenText(c)}. Add it to your calendar for reminders.`, read: false });
    if (c.ownerId && c.ownerId !== 'sample') {
      await store.add('messages', { to: c.ownerId, kind: 'new-joiner', classId: c.id, text: `${user.name} joined ${c.title} (${whenText(c)}).`, read: false });
    }
    return true;
  };
  app.classPosted = (c) => store.add('messages', { to: c.ownerId, kind: 'posted', text: `Your class ${c.title} is posted for ${whenText(c)}.`, read: false });
  app.openPeople = openPeople;
  app.downloadIcs = downloadIcs;
  app.refreshMine = () => {
    renderStrip();
    renderArea();
  };

  auth.onChange(() => app.refreshMine());
  store.subscribe(() => app.refreshMine());
  setInterval(renderStrip, 60000);
  return { openAccount };
}
