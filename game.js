
(() => {
  const $ = (id) => document.getElementById(id);

  const titleEl = $("game-title");
  const genreEl = $("game-genre");
  const frame = $("game-frame");
  const loading = $("player-loading");
  const errorMessage = $("game-message");
  const wrap = $("player-wrap");

  let gameData = null;
  let popupMessages = [];
  let currentMessage = 0;
  let gameStarted = false;

  function field(row, candidates) {
    for (const name of candidates) {
      if (row[name] !== undefined && row[name] !== null && row[name] !== "") {
        return row[name];
      }
    }
    return "";
  }

  function showError(text) {
    errorMessage.textContent = text;
    errorMessage.classList.remove("hidden");
    loading.classList.add("hidden");
  }

  function extractGamePayload(value) {
    let payload = value;

    if (typeof payload === "string") {
      const trimmed = payload.trim();
      if (!trimmed) return {};

      try {
        payload = JSON.parse(trimmed);
      } catch {
        return { html: payload };
      }
    }

    if (typeof payload === "string") return { html: payload };
    if (payload && typeof payload === "object") return payload;

    return {};
  }

  function getPopupMessages(row) {
    const messages = [];

    for (let i = 1; i <= 4; i++) {
      const value = row[`Popup Message ${i}`];

      if (value === null || value === undefined) continue;

      const message = String(value).trim();

      if (!message || message.toLowerCase() === "null") continue;

      messages.push(message);
    }

    return messages;
  }

  function createRobot() {
    const robot = document.createElement("div");
    robot.id = "pregame-robot";
    robot.className = "pregame-robot hidden";

    robot.innerHTML = `
      <div class="robot-bubble" role="status" aria-live="polite">
        <p id="robot-message"></p>
        <button id="robot-continue" type="button">Continue →</button>
      </div>
      <div class="robot-character" aria-label="Game helper robot">
        <span class="robot-antenna"></span>
        <span class="robot-face">🤖</span>
        <span class="robot-caption">GAME GUIDE</span>
      </div>
    `;

    document.body.append(robot);

    const button = $("robot-continue");

    button.addEventListener("click", () => {
      currentMessage++;

      if (currentMessage < popupMessages.length) {
        showCurrentPopup();
      } else {
        robot.classList.add("hidden");
        startGame();
      }
    });

    return robot;
  }

  function showCurrentPopup() {
    const robot = $("pregame-robot");
    const text = $("robot-message");
    const button = $("robot-continue");

    if (!robot || currentMessage >= popupMessages.length) {
      if (robot) robot.classList.add("hidden");
      startGame();
      return;
    }

    text.textContent = popupMessages[currentMessage];

    button.textContent =
      currentMessage === popupMessages.length - 1
        ? "Start Game →"
        : "Continue →";

    robot.classList.remove("hidden");
    loading.classList.add("hidden");
  }

  function startGame() {
    if (gameStarted) return;
    gameStarted = true;

    loading.classList.remove("hidden");
    errorMessage.classList.add("hidden");

    const rawCode = field(gameData, [
      "Game Code HTML",
      "Game Code JSON",
      "Game Code",
      "game_code",
      "gameCode",
      "code",
      "html"
    ]);

    const payload = extractGamePayload(rawCode);

    const html =
      payload.html ||
      payload.htmlCode ||
      payload.gameHtml ||
      payload.content ||
      (
        typeof payload.code === "string" &&
        /<(!doctype|html|body|script|canvas)/i.test(payload.code)
          ? payload.code
          : ""
      );

    const url =
      payload.url ||
      payload.src ||
      payload.gameUrl ||
      payload.iframeUrl;

    frame.addEventListener(
      "load",
      () => loading.classList.add("hidden"),
      { once: true }
    );

    if (html && typeof html === "string") {
      frame.setAttribute(
        "sandbox",
        "allow-scripts allow-forms allow-pointer-lock allow-modals allow-popups"
      );
      frame.srcdoc = html;
    } else if (url && typeof url === "string") {
      let parsed;

      try {
        parsed = new URL(url);
      } catch {
        showError("The game URL in Supabase is invalid.");
        return;
      }

      if (!["https:", "http:"].includes(parsed.protocol)) {
        showError("Only HTTP and HTTPS game URLs are supported.");
        return;
      }

      frame.setAttribute(
        "sandbox",
        "allow-scripts allow-forms allow-pointer-lock allow-modals allow-popups"
      );
      frame.src = parsed.href;
    } else {
      showError(
        "This row does not contain playable HTML or a game URL. Check the Game Code HTML column."
      );
      return;
    }

    document.title = `${titleEl.textContent} — Arcade`;

    // Fallback in case the game does not trigger an iframe load event.
    setTimeout(() => {
      loading.classList.add("hidden");
    }, 10000);
  }

  async function init() {
    const cfg = window.SUPABASE_CONFIG || {};
    const id = new URLSearchParams(location.search).get("id");

    if (!id) {
      showError("No game was selected. Return to the game library and choose a game.");
      return;
    }

    if (!window.supabase || !cfg.url || !cfg.anonKey) {
      showError("Supabase is not configured. Check config.js.");
      return;
    }

    try {
      const client = window.supabase.createClient(cfg.url, cfg.anonKey);

      const { data, error } = await client
        .from(cfg.table || "Games")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        showError("That game could not be found.");
        return;
      }

      gameData = data;

      const name = field(data, [
        "Name of Game", "name", "Name", "title", "game_name"
      ]) || "Untitled game";

      const genre = field(data, [
        "Genre", "genre", "category"
      ]) || "Other";

      titleEl.textContent = name;
      genreEl.textContent = genre;

      popupMessages = getPopupMessages(data);

      if (popupMessages.length > 0) {
        createRobot();
        showCurrentPopup();
      } else {
        startGame();
      }

    } catch (err) {
      console.error(err);
      showError(
        `Could not load this game: ${err.message || "Unknown error"}. Check your Supabase SELECT policy.`
      );
    }
  }

  $("fullscreen-button").addEventListener("click", async () => {
    try {
      if (!document.fullscreenElement) {
        await wrap.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.error("Fullscreen request failed:", err);
    }
  });

  init();
})();
