const AUTHOR_KEY = 'vibe-atlas-author';

export const UserStorage = {
  getAuthor(defaultHandle = 'Guest') {
    return localStorage.getItem(AUTHOR_KEY) || defaultHandle;
  },

  setAuthor(name) {
    if (name && name.trim()) {
      localStorage.setItem(AUTHOR_KEY, name.trim());
    }
  },
};
