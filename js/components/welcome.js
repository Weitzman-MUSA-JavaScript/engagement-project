const WELCOME_KEY = 'bars-hide-welcome';

export function initWelcome() {
  const dialog = document.querySelector('#welcome-dialog');
  const helpButton = document.querySelector('#help-btn');
  const closeButton = document.querySelector('#welcome-close');
  const startButton = document.querySelector('#welcome-start');
  const remember = document.querySelector('#welcome-remember');

  if (!dialog || !helpButton || !closeButton ||
      !startButton || !remember) {
    return;
  }

  function openWelcome() {
    remember.checked =
      localStorage.getItem(WELCOME_KEY) === 'true';

    dialog.showModal();
    dialog.scrollTop = 0;
  }

  function closeWelcome() {
    dialog.close();
  }

  dialog.addEventListener('close', () => {
    if (remember.checked) {
      localStorage.setItem(WELCOME_KEY, 'true');
    } else {
      localStorage.removeItem(WELCOME_KEY);
    }
  });

  helpButton.addEventListener('click', openWelcome);

  closeButton.addEventListener('click', closeWelcome);

  startButton.addEventListener('click', closeWelcome);

  if (localStorage.getItem(WELCOME_KEY) !== 'true') {
    openWelcome();
  }
}