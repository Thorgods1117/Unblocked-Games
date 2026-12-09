
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const titleEl = $("game-title");
  const genreEl = $("game-genre");
  const frame = $("game-frame");
  const loading = $("player-loading");
  const gameMessage = $("game-message");
  const wrap = $("player-wrap");

  function field(row, names) {
    for (const name of names) {
      if (row[name] !== undefined && row[name] !== null && row[name] !== "") {
        return row[name];
      }
    }
    return "";
  }

  function showError(text) {
    gameMessage.textContent = text;
    gameMessage.classList.remove("hidden");
    loading.classList.add("hidden");
    console.error(text);
  }

  function getPayload(value) {
    if (typeof value !== "string") {
      return value && typeof value === "object" ? value : {};
    }

    const text = value.trim();
    if (!text) return {};

    // A plain URL should be treated as a URL, not as HTML.
    if (/^https?:\/\/\S+$/i.test(text)) {
      return { url: text };
    }

    // Raw HTML should be used directly.
    if (text.startsWith("<") || /<(?:!doctype|html|head|body|script|canvas)\b/i.test(text)) {
      return { html: value };
    }

    // Also support JSON stored in a text column.
    try {
      const parsed = JSON.parse(text);

      if (typeof parsed === "string") {
        return getPayload(parsed);
      }

      if (parsed && typeof parsed === "object") {
        return parsed;
      }
    } catch (_) {
      // Not JSON; keep it as HTML below.
    }

    return { html: value };
  }

  function getPopupMessages(row) {
    const messages = [];

    for (let i = 1; i <= 4; i++) {
      const value = row[`Popup Message ${i}`];

      if (value === null || value === undefined) continue;

      const text = String(value).trim();

      if (!text || text.toLowerCase() === "null") continue;

      messages.push(text);
    }

    return messages;
  }

  function showRobot(messages) {
    if (messages.length === 0) return false;

    const robot = document.createElement("div");
    robot.id = "pregame-robot";
    robot.className = "pregame-robot";

    const bubble = document.createElement("div");
    bubble.className = "robot-bubble";

    const heading = document.createElement("div");
    heading.className = "robot-heading";
    heading.textContent = "GAME GUIDE";

    const message = document.createElement("p");
    message.className = "robot-message";

    // All available messages appear together in this ONE bubble.
    message.textContent = messages.join("\n\n");

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "START GAME →";

    bubble.append(heading, message, button);

    const character = document.createElement("div");
    character.className = "robot-character";
    character.innerHTML = `
      <span class="robot-antenna"></span>
      <span class="robot-face">🤖</span>
    `;

    robot.append(bubble, character);
    document.body.append(robot);

    button.addEventListener("click", () => {
      robot.remove();
      startGame();
    });

    return true;
  }

  function startGame() {
    loading.classList.remove("hidden");
    gameMessage.classList.add("hidden");

    const rawCode = field(gameData, [
      "Game Code HTML",
      "Game Code",
      "Game Code JSON",
      "game_code_html",
      "game_code",
      "gameCode",
      "code",
      "html"
    ]);

    const payload = getPayload(rawCode);

    const html =
      payload.html ||
      payload.htmlCode ||
      payload.gameHtml ||
      payload.content ||
      (
        typeof payload.code === "string" &&
        /<(?:!doctype|html|head|body|script|canvas)\b/i.test(payload.code)
          ? payload.code
          : ""
      );

    const url =
      payload.url ||
      payload.src ||
      payload.gameUrl ||
      payload.iframeUrl;

    frame.setAttribute(
      "sandbox",
      "allow-scripts allow-forms allow-pointer-lock allow-modals allow-popups"
    );
    frame.setAttribute("allow", "fullscreen; autoplay; gamepad");

    frame.onload = () => {
      loading.classList.add("hidden");
    };

    if (typeof html === "string" && html.trim()) {
      frame.srcdoc = html;
    } else if (typeof url === "string" && url.trim()) {
      let parsed;

      try {
        parsed = new URL(url.trim());
      } catch (_) {
        showError("The game link in Supabase is not a valid URL.");
        return;
      }

      if (!["http:", "https:"].includes(parsed.protocol)) {
        showError("Only HTTP and HTTPS game links are supported.");
        return;
      }

      frame.src = parsed.href;
    } else {
      showError(
        'No game HTML or URL was found. Check the "Game Code HTML" column.'
      );
      return;
    }

    // Avoid leaving the loading overlay on screen forever.
    setTimeout(() => {
      loading.classList.add("hidden");
    }, 10000);
  }

  let gameData = null;

  async function init() {
    const cfg = window.SUPABASE_CONFIG || {};
    const id = new URLSearchParams(location.search).get("id");

    if (!id) {
      showError("No game was selected. Go back and choose a game.");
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
        showError("This game could not be found in Supabase.");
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
      document.title = `${name} — Arcade`;

      const messages = getPopupMessages(data);

      // If there are messages, show one robot bubble.
      // If all four are NULL or blank, start the game immediately.
      if (!showRobot(messages)) {
        startGame();
      }
    } catch (err) {
      console.error(err);
      showError(
        `Could not load this game: ${err.message || "Unknown error"}. Check the Supabase SELECT policy.`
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
