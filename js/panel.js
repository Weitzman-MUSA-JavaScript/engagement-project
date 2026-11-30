// When someone uses the map controls
// adapted from week 6 dom_manipulation and 9 global_vibe_atla
// written initially by self and then help from claude and chat to decipher debug, suggest logical flow, edit etc.
// AI use has been an iterative process and has been used as a guide in this process

function initPanel(el, events) {
  // When a box is checked or unchecked
  function handleCheckboxChange(evt) {
    const checkbox = evt.target;
    // Get the layer name
    const name = checkbox.value;
    // Check if the box is ticked
    const visible = checkbox.checked;

    // Tell the map to show or hide this layer
    const event = new CustomEvent('layer-visibility', {
      detail: { name, visible },
    });
    events.dispatchEvent(event);
  }

  // Do this for all three checkboxes
  for (const checkbox of el.querySelectorAll('input[name="layer"]')) {
    checkbox.addEventListener('change', handleCheckboxChange);
  }

  // Get the dropdown
  const measureSelect = el.querySelector('#tract-measure-select');

  // Tell the map what to color the tracts by
  measureSelect.addEventListener('change', (e) => {
    const measure = e.target.value;
    events.dispatchEvent(new CustomEvent('tract-measure-changed', {
      detail: { measure },
    }));
  });
}

export { initPanel };
