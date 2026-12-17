/**
 * Left Sidebar Trending Ideas Component
 *
 * Renders submitted adaptive reuse ideas in `#property-list-items` with
 * category filtering, Reddit-style upvote/downvote controls, and click-to-fly
 * selection on the map.
 */

import { reuseCategories } from './config.js';
import { Backend } from './backend.js';
import { UserStorage } from './storage.js';

function getCategoryLabel(categoryId) {
  const match = Object.values(reuseCategories).find((cat) => cat.id === categoryId);
  return match ? [match.icon, match.label].filter(Boolean).join(' ') : categoryId || 'Adaptive Reuse';
}

export function renderIdeasSidebar(events, map) {
  const listEl = document.querySelector('#property-list-items');
  if (!listEl) return;

  const filterSelect = document.querySelector('#property-type');
  const filterValue = (filterSelect?.value || '').trim().toLowerCase();

  const ideas = Backend.reuseIdeas.filter((idea) => {
    if (!filterValue) return true;
    return String(idea.category || '').toLowerCase().includes(filterValue);
  });

  listEl.replaceChildren();

  if (ideas.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'idea-empty';
    empty.textContent = 'No reuse ideas yet. Click a building on the map to suggest one!';
    listEl.appendChild(empty);
    return;
  }

  for (const idea of ideas) {
    const li = document.createElement('li');
    li.className = 'idea-item';

    const voteKey = idea.docId || idea.id;
    const existingVote = UserStorage.getIdeaVote(voteKey);

    const voteRail = document.createElement('div');
    voteRail.className = 'idea-vote-rail';

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'vote-btn vote-up';
    upBtn.textContent = '⇧';
    upBtn.classList.toggle('is-voted', existingVote === 'upvote');
    upBtn.setAttribute('aria-label', 'Upvote idea');
    upBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      events.dispatchEvent(new CustomEvent('upvote-idea', {
        detail: { docId: idea.docId, id: idea.id },
      }));
    });

    const voteCount = document.createElement('span');
    voteCount.className = 'vote-count';
    voteCount.textContent = String(idea.votes ?? ((idea.upvotes || 0) - (idea.downvotes || 0)));

    const downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.className = 'vote-btn vote-down';
    downBtn.textContent = '⇩';
    downBtn.classList.toggle('is-voted', existingVote === 'downvote');
    downBtn.setAttribute('aria-label', 'Downvote idea');
    downBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      events.dispatchEvent(new CustomEvent('downvote-idea', {
        detail: { docId: idea.docId, id: idea.id },
      }));
    });

    voteRail.append(upBtn, voteCount, downBtn);

    const body = document.createElement('div');
    body.className = 'idea-body';

    const title = document.createElement('div');
    title.className = 'idea-title';
    title.textContent = idea.propertyName || 'Selected Property';

    const category = document.createElement('div');
    category.className = 'idea-category';
    category.textContent = getCategoryLabel(idea.category);

    body.append(title, category);

    if (idea.comment) {
      const comment = document.createElement('p');
      comment.className = 'idea-comment';
      comment.textContent = idea.comment;
      body.appendChild(comment);
    }

    li.append(body, voteRail);

    li.addEventListener('click', () => {
      const coords = idea.location?.geometry?.coordinates;
      if (map && Array.isArray(coords) && coords.length >= 2) {
        map.flyTo({
          center: [coords[0], coords[1]],
          zoom: 16,
          essential: true,
        });
      }
      if (idea.location) {
        events.dispatchEvent(new CustomEvent('new-idea', {
          detail: { location: idea.location, source: 'sidebar-click' },
        }));
      }
    });

    listEl.appendChild(li);
  }
}

export function initIdeasSidebar(events, map) {
  events.addEventListener('load-reuse-ideas:success', () => renderIdeasSidebar(events, map));
  events.addEventListener('reuse-ideas:updated', () => renderIdeasSidebar(events, map));
  document.querySelector('#property-type')?.addEventListener('change', () => renderIdeasSidebar(events, map));
}
