/**
 * Client-Side Persistence (`localStorage`)
 *
 * Stores user-specific preferences and per-idea vote state (`upvote` / `downvote`)
 * so each user's votes persist across page reloads.
 */

const STORAGE_KEYS = {
  AUTHOR: 'author',
  FILTER: 'filter',
  API: 'api',
  VOTES: 'reuseIdeaVotes',
};

export const UserStorage = {
  getAuthor(defaultHandle = 'Concerned Citizen') {
    return localStorage.getItem(STORAGE_KEYS.AUTHOR) || defaultHandle;
  },

  setAuthor(name) {
    if (name && name.trim()) {
      localStorage.setItem(STORAGE_KEYS.AUTHOR, name.trim());
    }
  },

  getFilter(defaultFilter = 'all') {
    return localStorage.getItem(STORAGE_KEYS.FILTER) || defaultFilter;
  },

  setFilter(filter) {
    if (filter) {
      localStorage.setItem(STORAGE_KEYS.FILTER, filter);
    }
  },

  getVotes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.VOTES);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  },

  getIdeaVote(ideaKey) {
    if (!ideaKey) return null;
    return UserStorage.getVotes()[ideaKey] || null;
  },

  setIdeaVote(ideaKey, voteType) {
    if (!ideaKey || !voteType) return;
    const votes = UserStorage.getVotes();
    votes[ideaKey] = voteType;
    localStorage.setItem(STORAGE_KEYS.VOTES, JSON.stringify(votes));
  },

  clearIdeaVote(ideaKey) {
    if (!ideaKey) return;
    const votes = UserStorage.getVotes();
    delete votes[ideaKey];
    localStorage.setItem(STORAGE_KEYS.VOTES, JSON.stringify(votes));
  },
};
