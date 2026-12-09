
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

  function field(row, names) {
    for (const name of names) {
      if (row[name] !== undefined && row[name] !== null && row[name] !== "") {
        return row[name];
      }
    }
    return "";
  }

  function getName(row) {
    return String(field(row, ["Name of Game", "name", "Name", "title"]) || "Untitled game");
  }

  function getGenre(row) {
    return String(field(row, ["Genre", "genre", "category"]) || "Other");
  }

  function isHomePageGame(row) {
    const value = row["On Home Page?"];
    return String(value ?? "").trim().toLowerCase() === "yes";
  }

  function makeCard(row, index) {
    const name = getName(row);
    const genre = getGenre(row);
    const colors = ["tile-purple", "tile-blue", "tile-pink", "tile-green", "tile-orange"];

    const link = document.createElement("a");
    link.className = "game-card";
    link.href = `game.html?id=${encodeURIComponent(row.id)}`;

    const art = document.createElement("div");
    art.className = `game-art ${colors[index % colors.length]}`;

    const icon = document.createElement("span");
    icon.className = "game-art-icon";
    icon.textContent = name.charAt(0).toUpperCase();

    const play = document.createElement("span");
    play.className = "play-overlay";
    play.textContent = "PLAY NOW ↗";

    art.append(icon, play);

    const details = document.createElement("div");
    details.className = "game-card-details";

    const heading = document.createElement("h3");
    heading.textContent = name;

    const tag = document.createElement("span");
    tag.className = "genre-tag";
    tag.textContent = genre;

    details.append(heading, tag);
    link.append(art, details);

    return link;
  }

  function render() {
    const term = search.value.trim().toLowerCase();
    const genre = genreFilter.value;

    const filtered = games.filter(row => {
      return getName(row).toLowerCase().includes(term) &&
        (genre === "all" || getGenre(row) === genre);
    });

    grid.replaceChildren();
    filtered.forEach((row, index) => {
      grid.append(makeCard(row, index));
    });

    count.textContent = String(games.length).padStart(2, "0");
    empty.classList.toggle("hidden", filtered.length > 0);
  }

  async function init() {
    const cfg = window.SUPABASE_CONFIG || {};

    try {
      if (!window.supabase || !cfg.url || !cfg.anonKey) {
        throw new Error("Supabase settings are missing from config.js.");
      }

      const client = window.supabase.createClient(cfg.url, cfg.anonKey);

      const { data, error: queryError } = await client
        .from(cfg.table || "Games")
        .select("*")
        .order("id", { ascending: true });

      if (queryError) throw queryError;

      // Only rows whose On Home Page? value is Yes are shown.
      games = (data || []).filter(isHomePageGame);

      genreFilter.querySelectorAll("option:not([value='all'])")
        .forEach(option => option.remove());

      const genres = [...new Set(games.map(getGenre))]
        .sort((a, b) => a.localeCompare(b));

      genres.forEach(genre => {
        const option = document.createElement("option");
        option.value = genre;
        option.textContent = genre;
        genreFilter.append(option);
      });

      setStatus("LIVE FROM SUPABASE");
      render();

      if (games.length === 0) {
        empty.classList.remove("hidden");
        empty.querySelector("h3").textContent = "No games to display";
        empty.querySelector("p").textContent =
          'Set "On Home Page?" to Yes for the games you want displayed.';
      }

      console.log("Games returned:", data?.length || 0);
      console.log("Games shown on homepage:", games.length);

    } catch (err) {
      console.error(err);
      setStatus("CONNECTION ERROR", true);
      error.classList.remove("hidden");
      error.textContent = "Could not load games: " + err.message;
      grid.replaceChildren();
    }
  }

  search.addEventListener("input", render);
  genreFilter.addEventListener("change", render);

  init();
})();
