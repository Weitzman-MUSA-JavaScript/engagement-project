// Simple line icons in one style: dark outline, rounded ends, one green
// accent. Each is a 24 x 24 drawing; the accent uses the class "ac".

const S = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" class="icon" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  // Activities
  pottery: S('<path d="M9 3.5h6"/><path d="M9.5 3.5c0 2-3.5 3.2-3.5 7.5 0 4.6 2.6 8.5 6 8.5s6-3.9 6-8.5c0-4.3-3.5-5.5-3.5-7.5"/><path class="ac" d="M7.2 12h9.6" /><path d="M8 20.5h8"/>'),
  firing: S('<path d="M4 20.5h16"/><path d="M5.5 20.5V13a6.5 6.5 0 0 1 13 0v7.5"/><path d="M9.5 20.5v-3.5a2.5 2.5 0 0 1 5 0v3.5"/><path class="ac" d="M12 3c1.2 1.4 1.8 2.4.6 3.8M14.5 4.5c.8 1 .9 1.7.2 2.5"/>'),
  drying: S('<path d="M3.5 4.5h17"/><path d="M7 4.5v2M12 4.5v2M17 4.5v2"/><path class="ac" d="M7 6.5c-1.4 0-2 2.5-2 5s.9 5 2 5 2-2.5 2-5-.6-5-2-5zM12 6.5c-1.4 0-2 2.5-2 5s.9 5 2 5 2-2.5 2-5-.6-5-2-5zM17 6.5c-1.4 0-2 2.5-2 5s.9 5 2 5 2-2.5 2-5-.6-5-2-5z"/><path d="M5.5 20.5h13"/>'),
  weaving: S('<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8 4v16M12 4v16M16 4v16"/><path class="ac" d="M4 9c2.7 1.2 5.3-1.2 8 0s5.3 1.2 8 0M4 14c2.7 1.2 5.3-1.2 8 0s5.3 1.2 8 0"/>'),
  corn: S('<path d="M12 21V8"/><path d="M12 14c-3-.5-5.5-2.5-6.5-5.5 3 .3 5.5 2 6.5 4.5M12 17c3-.5 5.5-2.5 6.5-5.5-3 .3-5.5 2-6.5 4.5"/><path class="ac" d="M12 3c-1.6 0-2.4 2.2-2.4 4.4S10.4 11 12 11s2.4-1.4 2.4-3.6S13.6 3 12 3z"/><path d="M8 21h8"/>'),
  food: S('<path d="M3.5 12.5h17"/><path d="M5 12.5a7 7 0 0 0 14 0"/><path d="M9 19.3V21h6v-1.7"/><path class="ac" d="M9 9c-.8-1 .8-2 0-3M12 9c-.8-1 .8-2 0-3M15 9c-.8-1 .8-2 0-3"/>'),
  market: S('<path d="M4 9.5 5.5 4h13L20 9.5"/><path class="ac" d="M4 9.5a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0"/><path d="M5.5 11.5V20h13v-8.5"/><path d="M10 20v-4.5h4V20"/>'),
  dance: S('<circle cx="12" cy="4.5" r="1.8"/><path d="M12 7.5v6l-3 7M12 13.5l3 7"/><path d="M6 6.5l6 3 6-3"/><path class="ac" d="M3.5 12.5c.6-.7.6-1.5 0-2.2M20.5 12.5c-.6-.7-.6-1.5 0-2.2"/>'),
  play: S('<circle cx="13" cy="11" r="6.5"/><path class="ac" d="M7.4 8.3c2.4 1 4 3.4 4 6.1M18.6 13.7c-2.4-1-4-3.4-4-6.1"/><path d="M3 18.5h3M4 21h4.5M9 18.5h1"/>'),
  // Needs
  ground: S('<path d="M3 17.5h18"/><path d="M5 14.5h4M11 14.5h8"/><path class="ac" d="M3 20.5h18"/>'),
  sun: S('<circle class="ac" cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  wind: S('<path d="M3 9h11a3 3 0 1 0-3-3"/><path class="ac" d="M3 13h15a3 3 0 1 1-3 3"/><path d="M3 17h6"/>'),
  water: S('<path d="M12 3.5s-6 6.5-6 10.5a6 6 0 0 0 12 0c0-4-6-10.5-6-10.5z"/><path class="ac" d="M9 14.5a3 3 0 0 0 3 3"/>'),
  facing: S('<circle cx="12" cy="12" r="8.5"/><path class="ac" d="M12 5.5l2.2 6.5L12 13.2 9.8 12z"/><path d="M12 13.2l-2.2-1.2L12 18.5l2.2-6.5z"/>'),
  // Tabs and misc
  teach: S('<rect x="3.5" y="4.5" width="17" height="11" rx="2"/><path d="M8 20l4-4.5 4 4.5"/><path class="ac" d="M7.5 9h6M7.5 12h3.5"/>'),
  learn: S('<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c1.5 1.5 3.4 2.3 5.5 2.3s4-.8 5.5-2.3V11"/><path class="ac" d="M21.5 9v5"/>'),
  insights: S('<path d="M4 20V10M10 20V4M16 20v-7"/><path class="ac" d="M3 20.5h18"/>'),
  note: S('<path d="M5 3.5h10l4 4v13H5z"/><path d="M15 3.5v4h4"/><path class="ac" d="M8.5 12h7M8.5 15.5h5"/>'),
  bell: S('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path class="ac" d="M10 20.5a2 2 0 0 0 4 0"/>'),
  mail: S('<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path class="ac" d="M4 7l8 6 8-6"/>'),
  chat: S('<path d="M4 5.5h16v10H9l-5 4z"/><path class="ac" d="M8 10.5h8"/>'),
  calendar: S('<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path class="ac" d="M9 15l2 2 4-4"/>'),
  people: S('<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0"/><circle class="ac" cx="17" cy="9.5" r="2.3"/><path class="ac" d="M16 14.5a4.5 4.5 0 0 1 4.5 4.5"/>'),
  layers: S('<path d="M12 3.5 21 8l-9 4.5L3 8z"/><path class="ac" d="M3 12l9 4.5 9-4.5"/><path d="M3 16l9 4.5 9-4.5"/>'),
  pin: S('<path d="M12 21s6.5-6.3 6.5-11a6.5 6.5 0 0 0-13 0c0 4.7 6.5 11 6.5 11z"/><circle class="ac" cx="12" cy="10" r="2.3"/>'),
};

export const icon = (name) => ICONS[name] || '';
