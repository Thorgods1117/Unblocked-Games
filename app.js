
(() => {
  const $ = (id) => document.getElementById(id);
  const grid = $("game-grid");
  const search = $("game-search");
  const genreFilter = $("genre-filter");
  const status = $("library-status");
  const count = $("game-count");
  const empty = $("empty-state");
  const error = $("error-state");
  let games = [];

  function setStatus(text, isError = false) {
    status.innerHTML = `<span class="status-dot ${isError ? "status-error" : ""}"></span>${text}`;
  }

  function field(row, candidates) {
    for (const name of candidates) {
      if (row[name] !== undefined && row[name] !== null && row[name] !== "") {
        return row[name];
      }
    }
    return "";
  }

  function getName(row) {
    return String(field(row, ["Name of Game", "name", "Name", "title", "game_name"]) || "Untitled game");
  }

  function getGenre(row) {
    return String(field(row, ["Genre", "genre", "category"]) || "Other");
  }

  function isShownOnHomePage(row) {
    const value = field(row, ["On Home Page?", "On Home Page", "on_home_page"]);
    return String(value).trim().toLowerCase() === "yes";
  }

  function gameUrl(row) {
    const id = field(row, ["id", "ID"]);
    return `game.html?id=${encodeURIComponent(id)}`;
  }

  function card(row, index) {
    const name = getName(row);
    const genre = getGenre(row);
    const palette = ["tile-purple", "tile-blue", "tile-pink", "tile-green", "tile-orange"];

    const el = document.createElement("a");
    el.className = "game-card";
    el.href = gameUrl(row);

    const art = document.createElement("div");
    art.className = `game-art ${palette[index % palette.length]}`;

    const icon = document.createElement("span");
    icon.className = "game-art-icon";
    icon.textContent = name.trim().charAt(0).toUpperCase() || "▶";

    const label = document.createElement("span");
    label.className = "play-overlay";
    label.textContent = "PLAY NOW ↗";

    art.append(icon, label);

    const details = document.createElement("div");
    details.className = "game-card-details";

    const title = document.createElement("h3");
    title.textContent = name;

    const tag = document.createElement("span");
    tag.className = "genre-tag";
    tag.textContent = genre;

    details.append(title, tag);
    el.append(art, details);

    return el;
  }

  function render() {
    const term = search.value.trim().toLowerCase();
    const genre = genreFilter.value;

    const filtered = games.filter((row) => {
      const name = getName(row).toLowerCase();
      const category = getGenre(row);
      return name.includes(term) && (genre === "all" || category === genre);
    });

    grid.replaceChildren();
    filtered.forEach((row, i) => grid.append(card(row, i)));

    count.textContent = String(games.length).padStart(2, "0");
    empty.classList.toggle("hidden", filtered.length !== 0);
  }

  async function init() {
    const cfg = window.SUPABASE_CONFIG || {};

    if (!window.supabase || !cfg.url || !cfg.anonKey) {
      grid.replaceChildren();
      setStatus("SETUP REQUIRED", true);
      error.classList.remove("hidden");
      error.textContent = "Supabase is not configured. Check config.js.";
      return;
    }

    try {
      const client = window.supabase.createClient(cfg.url, cfg.anonKey);

      const { data, error: queryError } = await client
        .from(cfg.table || "Games")
        .select("*")
        .order("id", { ascending: true });

      if (queryError) throw queryError;

      // Only show games marked Yes in the On Home Page? column.
      games = (data || []).filter(isShownOnHomePage);

      const genres = [...new Set(games.map(getGenre))]
        .sort((a, b) => a.localeCompare(b));

      genreFilter.querySelectorAll("option:not([value='all'])")
        .forEach(option => option.remove());

      genres.forEach((genre) => {
        const option = document.createElement("option");
        option.value = genre;
        option.textContent = genre;
        genreFilter.append(option);
      });

      setStatus("LIVE FROM SUPABASE");
      render();

      if (!games.length) {
        empty.classList.remove("hidden");
        empty.querySelector("h3").textContent = "No games to display";
        empty.querySelector("p").textContent =
          'Add games or set "On Home Page?" to Yes in Supabase.';
      }
    } catch (err) {
      console.error(err);
      setStatus("CONNECTION ERROR", true);
      error.classList.remove("hidden");
      error.textContent =
        `Could not load games: ${err.message || "Unknown error"}. Check your Supabase settings and SELECT policy.`;
      grid.replaceChildren();
    }
  }

  search.addEventListener("input", render);
  genreFilter.addEventListener("change", render);

  init();
})();
