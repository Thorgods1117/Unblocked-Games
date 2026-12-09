
(() => {
  const $ = id => document.getElementById(id);

  const titleEl = $("game-title");
  const genreEl = $("game-genre");
  const frame = $("game-frame");
  const loading = $("player-loading");
  const errorBox = $("game-message");
  const wrap = $("player-wrap");

  let gameData;
  let gameStarted = false;

  function field(row, names) {
    for (const name of names) {
      if (row[name] !== undefined && row[name] !== null && row[name] !== "") {
        return row[name];
      }
    }
    return "";
  }

  function showError(text) {
    errorBox.textContent = text;
    errorBox.classList.remove("hidden");
    loading.classList.add("hidden");
  }

  function getMessages(row) {
    return [1, 2, 3, 4]
      .map(number => row[`Popup Message ${number}`])
      .filter(value => {
        if (value === null || value === undefined) return false;
        const text = String(value).trim();
        return text !== "" && text.toLowerCase() !== "null";
      })
      .map(value => String(value).trim());
  }

  function parseGameCode(raw) {
    if (raw === null || raw === undefined) return {};

    if (typeof raw === "object") return raw;

    const text = String(raw).trim();
    if (!text) return {};

    // A direct website URL.
    if (/^https?:\/\//i.test(text)) {
      return { url: text };
    }

    // Try to read JSON.
    try {
      const parsed = JSON.parse(text);

      if (typeof parsed === "string") {
        return parseGameCode(parsed);
      }

      if (parsed && typeof parsed === "object") {
        return parsed;
      }
    } catch {
      // Not JSON; check whether it is raw HTML below.
    }

    // Direct HTML.
    if (/<(!doctype|html|head|body|script|canvas|iframe)\b/i.test(text)) {
      return { html: text };
    }

    return {};
  }

  function showRobot(messages) {
    const robot = document.createElement("div");
    robot.id = "pregame-robot";
    robot.className = "pregame-robot";

    const bubble = document.createElement("div");
    bubble.className = "robot-bubble";

    const heading = document.createElement("div");
    heading.className = "robot-heading";
    heading.textContent = "GAME GUIDE ROBOT";

    const messageText = document.createElement("p");
    messageText.className = "robot-message";

    // All non-empty messages appear together in ONE speech bubble.
    messageText.textContent = messages.join("\n\n");

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Start Game →";
    button.addEventListener("click", () => {
      robot.remove();
      startGame();
    });

    bubble.append(heading, messageText, button);

    const character = document.createElement("div");
    character.className = "robot-character";
    character.innerHTML = `
      <span class="robot-antenna"></span>
      <span class="robot-face">🤖</span>
      <span class="robot-caption">YOUR GAME GUIDE</span>
    `;

    robot.append(bubble, character);
    document.body.append(robot);
  }

  function startGame() {
    if (gameStarted) return;
    gameStarted = true;

    loading.classList.remove("hidden");
    errorBox.classList.add("hidden");

    const rawCode = field(gameData, [
      "Game Code HTML",
      "Game Code JSON",
      "Game Code",
      "game_code",
      "gameCode",
      "code",
      "html"
    ]);

    const payload = parseGameCode(rawCode);

    const html =
      payload.html ||
      payload.htmlCode ||
      payload.gameHtml ||
      payload.content ||
      (typeof payload.code === "string" ? payload.code : "");

    const url =
      payload.url ||
      payload.src ||
      payload.gameUrl ||
      payload.iframeUrl;

    frame.setAttribute(
      "sandbox",
      "allow-scripts allow-forms allow-pointer-lock allow-modals allow-popups"
    );

    frame.addEventListener("load", () => {
      loading.classList.add("hidden");
    }, { once: true });

    if (typeof html === "string" && html.trim()) {
      frame.srcdoc = html;
    } else if (typeof url === "string" && url.trim()) {
      let parsed;

      try {
        parsed = new URL(url.trim());
      } catch {
        showError("The game URL is not valid.");
        return;
      }

      if (!["http:", "https:"].includes(parsed.protocol)) {
        showError("Only HTTP and HTTPS game links are supported.");
        return;
      }

      frame.src = parsed.href;
    } else {
      showError(
        "I couldn't find playable HTML or a valid website link in the Game Code HTML column. Check that row in Supabase."
      );
      return;
    }

    document.title = `${titleEl.textContent} — Arcade`;

    // Fallback if the browser does not fire the iframe load event.
    setTimeout(() => {
      loading.classList.add("hidden");
    }, 12000);
  }

  async function init() {
    const cfg = window.SUPABASE_CONFIG || {};
    const id = new URLSearchParams(location.search).get("id");

    if (!id) {
      showError("No game was selected. Go back to the library and choose a game.");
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

      const messages = getMessages(data);

      if (messages.length > 0) {
        showRobot(messages);
        loading.classList.add("hidden");
      } else {
        startGame();
      }

    } catch (err) {
      console.error(err);
      showError("Could not load this game: " + (err.message || "Unknown error"));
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
      console.error("Fullscreen error:", err);
    }
  });

  init();
})();
