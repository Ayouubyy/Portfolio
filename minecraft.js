const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Opening film: scrolling moves the ship. Without it, the still and the links remain.
async function startFilm(film) {
  const video = film.querySelector("video");
  const hint = film.querySelector("[data-film-hint]");
  const upright = matchMedia("(max-width: 64rem) and (orientation: portrait)").matches;

  film.classList.add("scrubs");
  hint.textContent = "Loading the flight.";

  try {
    // Fetched whole, so every seek is answered from memory.
    const response = await fetch(upright ? "media/voyage-phone.mp4" : "media/voyage.mp4");
    if (!response.ok) throw new Error(`Film: ${response.status}`);
    const url = URL.createObjectURL(await response.blob());
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(video.error);
      video.src = url;
      video.load();
    });
  } catch (error) {
    console.warn(error);
    film.classList.remove("scrubs");
    hint.textContent = "";
    return;
  }

  // iOS only paints seeks on a clip that has been played once.
  await video.play().catch(() => {});
  video.pause();
  video.hidden = false;
  hint.textContent = "Scroll to fly the ship.";

  let onScreen = false;
  let time = 0;
  let last = 0;

  const draw = (now) => {
    if (!onScreen) return;
    const box = film.getBoundingClientRect();
    const progress = Math.min(1, Math.max(0, -box.top / (box.height - innerHeight)));
    const target = progress * (video.duration - 0.05);
    time += (target - time) * (1 - Math.exp(-Math.min(100, now - last) / 110));
    last = now;
    film.style.setProperty("--p", (time / video.duration).toFixed(4));
    if (!video.seeking && Math.abs(video.currentTime - time) > 1 / 48) video.currentTime = time;
    requestAnimationFrame(draw);
  };

  new IntersectionObserver(([entry]) => {
    const started = entry.isIntersecting && !onScreen;
    onScreen = entry.isIntersecting;
    if (started) requestAnimationFrame(draw);
  }).observe(film);
}

if (!reducedMotion && !navigator.connection?.saveData) {
  startFilm(document.querySelector("[data-film]"));
}

// Skies: every stretch of scroll shows the next one.
const skies = document.querySelector("[data-skies]");
const skyStage = skies.firstElementChild;
const skyPictures = skies.querySelectorAll("img");

function showSky() {
  const box = skies.getBoundingClientRect();
  const stage = skyStage.getBoundingClientRect();
  const progress = (stage.top - box.top) / (box.height - stage.height);
  const current = Math.min(skyPictures.length - 1, Math.floor(progress * skyPictures.length));
  skyPictures.forEach((picture, i) => picture.classList.toggle("shown", i === current));
}

skies.classList.add("switches");
addEventListener("scroll", showSky, { passive: true });

// Clips load and play only near the screen. One button pauses them all.
const clips = document.querySelectorAll("main video");
const clipsToggle = document.querySelector("[data-clips-toggle]");
const nearby = new Set();
let playing = !reducedMotion;

function updateClips() {
  clipsToggle.textContent = playing ? "Pause clips" : "Play clips";
  for (const clip of clips) {
    if (!playing || !nearby.has(clip)) {
      clip.pause();
    } else if (clip.paused) {
      clip.play().catch((error) => {
        // Low power mode on phones refuses to start clips without a tap.
        if (error.name === "NotAllowedError" && playing) {
          playing = false;
          updateClips();
        }
      });
    }
  }
}

const clipObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting) nearby.add(entry.target);
    else nearby.delete(entry.target);
  }
  clipsToggle.classList.toggle("away", nearby.size === 0);
  updateClips();
}, { rootMargin: "20% 0px" });

for (const clip of clips) {
  clip.controls = false;
  clipObserver.observe(clip);
}

clipsToggle.hidden = false;
clipsToggle.addEventListener("click", () => {
  playing = !playing;
  updateClips();
});
