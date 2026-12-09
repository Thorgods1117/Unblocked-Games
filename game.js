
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

  // Pick exactly ONE random non-empty popup message.
  function getRandomPopupMessage(row) {
    const available = [];

    for (let i = 1; i <= 4; i++) {
      const value = row[`Popup Message ${i}`];

      if (value === null || value === undefined) continue;

      const text = String(value).trim();

      if (!text || text.toLowerCase() === "null") continue;

      available.push(text);
    }

    if (available.length === 0) return null;

    const randomIndex = Math.floor(Math.random() * available.length);
    return available[randomIndex];
  }

  // Show one message. No button is created.
  function showRobot(message) {
    if (!message) return;

    const robot = document.createElement("div");
    robot.id = "pregame-robot";
    robot.className = "pregame-robot";

    const bubble = document.createElement("div");
    bubble.className = "robot-bubble";

    const heading = document.createElement("div");
    heading.className = "robot-heading";
    heading.textContent = "GAME GUIDE";

    const text = document.createElement("p");
    text.className = "robot-message";
    text.textContent = message;

    bubble.append(heading, text);

    const character = document.createElement("div");
    character.className = "robot-character";
    character.innerHTML = `
      <span class="robot-antenna"></span>
      <span class="robot-face">🤖</span>
    `;

    robot.append(bubble, character);
    document.body.append(robot);

    // Automatically hide the message after 8 seconds.
    setTimeout(() => {
      robot.classList.add("robot-fade-out");
      setTimeout(() => robot.remove(), 500);
    }, 8000);
  }

  // Read raw HTML, direct URLs, or JSON.
  function extractGamePayload(value) {
    if (value && typeof value === "object") {
      return value;
    }

    if (typeof value !== "string") return {};

    const text = value.trim();

    if (!text) return {};

    // Direct URL.
    if (/^https?:\/\/\S+$/i.test(text)) {
      return { url: text };
    }

    // Try JSON before treating text as HTML.
    if (text.startsWith("{") || text.startsWith('"')) {
      try {
        const parsed = JSON.parse(text);

        if (typeof parsed === "string") {
          return extractGamePayload(parsed);
        }

        if (parsed && typeof parsed === "object") {
          return parsed;
        }
      } catch (_) {
        // Continue and check for HTML.
      }
    }

    // Raw HTML.
    if (
      text.startsWith("<") ||
      /<(?:!doctype|html|head|body|script|canvas)\b/i.test(text)
    ) {
      return { html: value };
    }

    return { html: value };
  }

  function storageShim() {
    return `<script>
      (() => {
        function createStorage() {
          const values = Object.create(null);

          return {
            getItem(key) {
              key = String(key);
              return Object.prototype.hasOwnProperty.call(values, key)
                ? values[key] : null;
            },
            setItem(key, value) {
              values[String(key)] = String(value);
            },
            removeItem(key) {
              delete values[String(key)];
            },
            clear() {
              Object.keys(values).forEach(key => delete values[key]);
            },
            key(index) {
              return Object.keys(values)[index] ?? null;
            },
            get length() {
              return Object.keys(values).length;
            }
          };
        }

        for (const name of ["localStorage", "sessionStorage"]) {
          try {
            window[name].getItem("__arcade_test__");
          } catch (_) {
            try {
              Object.defineProperty(window, name, {
                configurable: true,
                value: createStorage()
              });
            } catch (_) {}
          }
        }
      })();
    <\/script>`;
  }

  function prepareHtml(html) {
    const shim = storageShim();

    if (/<head(?:\s[^>]*)?>/i.test(html)) {
      return html.replace(/<head(?:\s[^>]*)?>/i, head => head + shim);
    }

    if (/<html(?:\s[^>]*)?>/i.test(html)) {
      return html.replace(
        /<html(?:\s[^>]*)?>/i,
        tag => tag + "<head>" + shim + "</head>"
      );
    }

    return "<!doctype html><html><head>" +
      shim + "</head><body>" + html + "</body></html>";
  }

  function loadGame(row) {
    const rawCode = field(row, [
      "Game Code HTML",
      "Game Code",
      "Game Code JSON",
      "Game URL",
      "URL",
      "game_code_html",
      "game_code",
      "gameCode",
      "code",
      "html",
      "url"
    ]);

    const payload = extractGamePayload(rawCode);

    const html =
      payload.html ||
      payload.htmlCode ||
      payload.gameHtml ||
      payload.content ||
      "";

    const url =
      payload.url ||
      payload.src ||
      payload.gameUrl ||
      payload.iframeUrl ||
      "";

    frame.onload = () => {
      loading.classList.add("hidden");
    };

    frame.setAttribute("allow", "fullscreen; autoplay; gamepad");

    if (typeof html === "string" && html.trim()) {
      frame.setAttribute(
        "sandbox",
        "allow-scripts allow-forms allow-pointer-lock allow-modals allow-popups"
      );

      frame.srcdoc = prepareHtml(html);
      return;
    }

    if (typeof url === "string" && url.trim()) {
      let parsed;

      try {
        parsed = new URL(url.trim());
      } catch (_) {
        showError("The game URL in Supabase is invalid.");
        return;
      }

      if (!["http:", "https:"].includes(parsed.protocol)) {
        showError("Only HTTP and HTTPS game links are supported.");
        return;
      }

      // External pages sometimes need their own origin permissions.
      frame.setAttribute(
        "sandbox",
        "allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-modals allow-popups"
      );

      frame.src = parsed.href;
      return;
    }

    showError(
      'No game HTML or URL was found. Check the "Game Code HTML" column in Supabase.'
    );
  }

  async function init() {
    const cfg = window.SUPABASE_CONFIG || {};
    const id = new URLSearchParams(location.search).get("id");

    if (!id) {
      showError("No game was selected. Return to the game library.");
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

      const name = field(data, [
        "Name of Game", "name", "Name", "title", "game_name"
      ]) || "Untitled game";

      const genre = field(data, [
        "Genre", "genre", "category"
      ]) || "Other";

      titleEl.textContent = name;
      genreEl.textContent = genre;
      document.title = `${name} — Arcade`;

      // Show one random message, then load the game immediately.
      const randomMessage = getRandomPopupMessage(data);
      showRobot(randomMessage);

      loadGame(data);

      // Fallback if the iframe does not trigger its load event.
      setTimeout(() => {
        loading.classList.add("hidden");
      }, 12000);

    } catch (err) {
      console.error(err);
      showError(
        `Could not load this game: ${err.message || "Unknown error"}`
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
      console.error("Fullscreen failed:", err);
    }
  });

  init();
})();
