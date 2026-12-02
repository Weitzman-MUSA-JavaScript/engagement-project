// this is setting up the housing search box
// Initial code compilation restructuring etc done by myself.
// used claude and for guidance, debugging code explanation etc
// ai use has been an iterative process

// Mostly from week 6 dom_manipulation hoods_select.js (search + filter) and week 8 address_autocomplete_with_storage location.js

// from week 6 dom_manipulation
// setting up housing search
function initHousingSearch(el, housing, events) {
  // Get the search box and the list where the suggestions go
  const searchEl = el.querySelector('#housing-search-input');
  const listEl = el.querySelector('#housing-suggestions');
  // Runs every time the user types in the search box
  function handleSearchInput() {
    // from week 9 global_vibe_atlas
    const searchValue = searchEl.value.trim().toLowerCase();
    // Empties the list before showing new matches
    listEl.innerHTML = '';
    // Waits until at least 2 letters are typed
    if (searchValue.length < 2) {
      return;
    }
    // Keeps the projects whose name contains what was typed (first 5 only)
    const matches = housing.features.filter((project) => {
      // stops a crash on a project with no name
      const projectName = (project.properties.project_name || '').toLowerCase();
      return projectName.includes(searchValue);
    }).slice(0, 5);
    // Says so when nothing matched
    if (matches.length === 0) {
      const noResultsItem = document.createElement('li');
      noResultsItem.textContent = 'No matches found.';
      listEl.appendChild(noResultsItem);
      return;
    }
    // one button per match, click handler, appendChild)
    for (const project of matches) {
      const listItem = document.createElement('li');
      // type="button" from Week 9 search-bar.js line 169
      listItem.innerHTML = `<button type="button">${project.properties.project_name}</button>`;

      listItem.querySelector('button').addEventListener('click', () => {
        searchEl.value = project.properties.project_name;
        listEl.innerHTML = '';

        events.dispatchEvent(new CustomEvent('project-selected', {
          detail: { project, source: 'search' },
        }));
      });

      listEl.appendChild(listItem);
    }
  }

  searchEl.addEventListener('input', handleSearchInput);
}

export { initHousingSearch };
