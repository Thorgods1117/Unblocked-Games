(() => {
  const $ = (id) => document.getElementById(id);
  const titleEl = $("game-title");
  const genreEl = $("game-genre");
  const frame = $("game-frame");
  const loading = $("player-loading");
  const message = $("game-message");
  const wrap = $("player-wrap");

  function field(row, candidates) {
    for (const name of candidates) {
      if (row[name] !== undefined && row[name] !== null && row[name] !== "") return row[name];
    }
    return "";
  }

  function showMessage(text) {
    message.textContent = text;
    message.classList.remove("hidden");
    loading.classList.add("hidden");
  }

  // Accept a JSON object, a JSON string, or raw HTML in the Game Code JSON field.
  function extractGamePayload(value) {
    let payload = value;
    if (typeof payload === "string") {
      const trimmed = payload.trim();
      if (!trimmed) return {};
      try { payload = JSON.parse(trimmed); }
      catch { return { html: payload }; }
    }
    if (typeof payload === "string") return { html: payload };
    if (payload && typeof payload === "object") return payload;
    return {};
  }

  async function init() {
    const cfg = window.SUPABASE_CONFIG || {};
    const id = new URLSearchParams(location.search).get("id");
    if (!id) return showMessage("No game was selected. Return to the game library and choose a game.");

    if (!window.supabase || !cfg.url || cfg.url.includes("YOUR-PROJECT") ||
        !cfg.anonKey || cfg.anonKey.includes("YOUR_SUPABASE")) {
      return showMessage("Supabase is not configured yet. Add your project URL and public anon/publishable key in config.js.");
    }

    try {
      const client = window.supabase.createClient(cfg.url, cfg.anonKey);
      const { data, error } = await client
        .from(cfg.table || "Games")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return showMessage("That game could not be found. It may have been removed from the library.");

      const name = field(data, ["Name of Game", "name", "Name", "title", "game_name"]) || "Untitled game";
      const genre = field(data, ["Genre", "genre", "category"]) || "Other";
      titleEl.textContent = name;
      genreEl.textContent = genre;

      const rawCode = field(data, ["Game Code JSON", "Game Code", "game_code", "gameCode", "code", "html"]);
      const payload = extractGamePayload(rawCode);
      const html = payload.html || payload.htmlCode || payload.gameHtml || payload.content ||
                   (typeof payload.code === "string" && /<(!doctype|html|body|script|canvas)/i.test(payload.code) ? payload.code : "");
      const url = payload.url || payload.src || payload.gameUrl || payload.iframeUrl;

      if (html) {
        // The sandbox lets game scripts run but isolates the embedded page from this site.
        frame.setAttribute("sandbox", "allow-scripts allow-forms allow-pointer-lock allow-modals allow-popups");
        frame.srcdoc = html;
      } else if (url && typeof url === "string") {
        // Only use an explicit HTTP(S) URL from the row; do not execute arbitrary URL schemes.
        let parsed;
        try { parsed = new URL(url); } catch { return showMessage("The game URL in Supabase is invalid."); }
        if (!["https:", "http:"].includes(parsed.protocol)) return showMessage("Only HTTP and HTTPS game URLs are supported.");
        frame.setAttribute("sandbox", "allow-scripts allow-forms allow-pointer-lock allow-modals allow-popups");
        frame.src = parsed.href;
      } else {
        return showMessage("This row does not contain playable game HTML or a game URL. See README.md for the supported Game Code JSON format.");
      }

      frame.addEventListener("load", () => loading.classList.add("hidden"), { once: true });
      // Prevent the loading layer from remaining indefinitely if an iframe has no load event.
      setTimeout(() => loading.classList.add("hidden"), 8000);
      document.title = `${name} — Arcade`;
    } catch (err) {
      console.error(err);
      showMessage(`Could not load this game: ${err.message || "Unknown error"}. Check your Supabase SELECT policy.`);
    }
  }

  $("fullscreen-button").addEventListener("click", async () => {
    try {
      if (!document.fullscreenElement) await wrap.requestFullscreen();
      else await document.exitFullscreen();
    } catch (err) {
      console.error("Fullscreen request failed:", err);
    }
  });

  init();
})();
