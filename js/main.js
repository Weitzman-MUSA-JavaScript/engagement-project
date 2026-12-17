import { UserStorage } from './storage.js';
import { initGlobeMap } from './components/globe-map.js';
import { initSearchBar } from './components/search-bar.js';
import { initVibePanel } from './components/vibe-panel.js';
import { Backend } from './backend.js';
import { initWelcome } from './components/welcome.js';

const events = new EventTarget();

document.addEventListener('DOMContentLoaded', () => {
  const handle = document.querySelector('#current-user-handle');
  handle.textContent = UserStorage.getAuthor();
  document.querySelector('#user-handle-badge').addEventListener('click', () => {
    const name = window.prompt('Contributor name', handle.textContent)?.trim();
    if (name) {
      UserStorage.setAuthor(name);
      handle.textContent = name;
    }
  });

  const mapElement = document.querySelector('#map');
  initGlobeMap(events, mapElement);
  initSearchBar(events);

  const panelElement = document.querySelector('#content-panel');
  initVibePanel(events, panelElement);

  initWelcome();
  
  Backend.init(events);
});
