import {
  startAnonymousSession,
  subscribeToIntersections,
  createIntersectionIdea,
  upvoteIntersection,
  getCurrentUserId,
} from "./firebase.js";

const PHILADELPHIA_CENTER = [39.9526, -75.1636];
const MAX_IDEAS_PER_BROWSER = 5;

const map = L.map("map").setView(PHILADELPHIA_CENTER, 13);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "&copy; OpenStreetMap contributors",
}).addTo(map);

const ideasLayer = L.layerGroup().addTo(map);
let selectedMarker = null;
let selectedCoordinates = null;
let currentIdeas = [];
let unsubscribeIdeas = null;

const form = document.querySelector("#suggestion-form");
const submitButton = document.querySelector("#submit-suggestion");
const clearButton = document.querySelector("#clear-location");
const selectionStatus = document.querySelector("#selection-status");
const formStatus = document.querySelector("#form-status");
const ideasList = document.querySelector("#ideas-list");
const ideaCount = document.querySelector("#idea-count");

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const replacements = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return replacements[character];
  });
}

function setFormStatus(message, isError = false) {
  formStatus.textContent = message;
  formStatus.style.color = isError ? "#a12626" : "#285b38";
}

function selectLocation(latitude, longitude) {
  selectedCoordinates = { lat: latitude, lng: longitude };

  if (selectedMarker) {
    map.removeLayer(selectedMarker);
  }

  selectedMarker = L.circleMarker([latitude, longitude], {
    radius: 10,
    color: "#a33b20",
    weight: 3,
    fillColor: "#f2a27d",
    fillOpacity: 0.7,
  }).addTo(map);

  selectionStatus.textContent =
    `Selected location: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}.`;
  submitButton.disabled = false;
}

function clearSelectedLocation() {
  selectedCoordinates = null;

  if (selectedMarker) {
    map.removeLayer(selectedMarker);
    selectedMarker = null;
  }

  selectionStatus.textContent = "No location selected yet.";
  submitButton.disabled = true;
}

map.on("click", (event) => {
  selectLocation(event.latlng.lat, event.latlng.lng);
});

clearButton.addEventListener("click", clearSelectedLocation);

function getLocalSubmissionCount() {
  const uid = getCurrentUserId();
  if (!uid) return 0;

  const key = `daylighting-submission-count-${uid}`;
  return Number.parseInt(localStorage.getItem(key) || "0", 10);
}

function incrementLocalSubmissionCount() {
  const uid = getCurrentUserId();
  if (!uid) return;

  const key = `daylighting-submission-count-${uid}`;
  localStorage.setItem(key, String(getLocalSubmissionCount() + 1));
}

function selectedInterventionTypes() {
  return [...form.querySelectorAll('input[name="intervention"]:checked')]
    .map((input) => input.value);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setFormStatus("");

  if (!selectedCoordinates) {
    setFormStatus("Please click the map to select an intersection first.", true);
    return;
  }

  if (getLocalSubmissionCount() >= MAX_IDEAS_PER_BROWSER) {
    setFormStatus("This browser has reached the five-suggestion limit.", true);
    return;
  }

  const title = form.elements.title.value.trim();
  const description = form.elements.description.value.trim();
  const interventionTypes = selectedInterventionTypes();

  if (interventionTypes.length === 0) {
    setFormStatus("Please select at least one intervention type.", true);
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Submitting…";

  try {
    await createIntersectionIdea({
      lat: selectedCoordinates.lat,
      lng: selectedCoordinates.lng,
      title,
      description,
      interventionTypes,
    });

    incrementLocalSubmissionCount();
    form.reset();
    clearSelectedLocation();
    setFormStatus("Thank you. Your suggestion has been added to the map.");
  } catch (error) {
    console.error("Could not submit suggestion:", error);
    setFormStatus(
      "We couldn't save your suggestion. Check your connection and Firebase setup, then try again.",
      true
    );
  } finally {
    submitButton.textContent = "Submit suggestion";
    submitButton.disabled = !selectedCoordinates;
  }
});

function renderIdeas(ideas) {
  currentIdeas = ideas;
  ideasLayer.clearLayers();
  ideasList.replaceChildren();
  ideaCount.textContent = String(ideas.length);

  if (ideas.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "muted";
    emptyMessage.textContent = "No suggestions yet. Be the first to add one!";
    ideasList.append(emptyMessage);
    return;
  }

  ideas.forEach((idea) => {
    if (typeof idea.lat === "number" && typeof idea.lng === "number") {
      const marker = L.circleMarker([idea.lat, idea.lng], {
        radius: Math.min(8 + Math.sqrt(idea.upvotes || 0), 16),
        color: "#14566a",
        weight: 2,
        fillColor: "#56a7b7",
        fillOpacity: 0.75,
      }).addTo(ideasLayer);

      marker.bindTooltip(idea.title || "Community suggestion");
      marker.on("click", () => {
        map.setView([idea.lat, idea.lng], Math.max(map.getZoom(), 16));
      });
    }

    const card = document.createElement("article");
    card.className = "idea-card";

    const title = idea.title || "Unnamed intersection";
    const types = Array.isArray(idea.interventionTypes)
      ? idea.interventionTypes.join(", ")
      : "Intervention not specified";

    card.innerHTML = `
      <h3>${escapeHTML(title)}</h3>
      <p>${escapeHTML(types)}</p>
      ${idea.description ? `<p>${escapeHTML(idea.description)}</p>` : ""}
      <p class="idea-meta">${Number(idea.lat).toFixed(4)}, ${Number(idea.lng).toFixed(4)}</p>
      <div class="idea-actions">
        <span class="idea-meta">${Number(idea.upvotes) || 0} upvotes</span>
        <button class="vote-button" type="button" data-idea-id="${escapeHTML(idea.id)}">
          Support this idea
        </button>
      </div>
    `;

    const voteButton = card.querySelector(".vote-button");
    voteButton.addEventListener("click", async () => {
      voteButton.disabled = true;
      voteButton.textContent = "Saving…";

      try {
        await upvoteIntersection(idea.id);
        voteButton.textContent = "Supported";
      } catch (error) {
        console.error("Could not record vote:", error);
        voteButton.disabled = false;
        voteButton.textContent = "Try again";
        if (error.code === "permission-denied") {
          setFormStatus("You may already have supported this idea.", true);
        }
      }
    });

    ideasList.append(card);
  });
}

async function initializeApp() {
  try {
    await startAnonymousSession();

    submitButton.disabled = !selectedCoordinates;

    unsubscribeIdeas = subscribeToIntersections(
      renderIdeas,
      (error) => {
        console.error("Firestore subscription failed:", error);
        ideasList.textContent =
          "Could not load suggestions. Check the Firebase configuration and Firestore rules.";
      }
    );
  } catch (error) {
    console.error("Firebase initialization failed:", error);
    ideasList.textContent =
      "The app could not connect to Firebase. Follow the setup instructions in README-SETUP.md.";
    setFormStatus("Firebase is not configured yet.", true);
  }
}

window.addEventListener("beforeunload", () => {
  if (typeof unsubscribeIdeas === "function") {
    unsubscribeIdeas();
  }
});

initializeApp();
