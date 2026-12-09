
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

  function showError(message) {
    gameMessage.textContent = message;
    gameMessage.classList.remove("hidden");
    loading.classList.add("hidden");
    console.error(message);
  }

  function getRandomPopupMessage(row) {
    const messages = [];

    for (let i = 1; i <= 4; i++) {
      const value = row[`Popup Message ${i}`];

      if (value === null || value === undefined) continue;

      const text = String(value).trim();

      if (text && text.toLowerCase() !== "null") {
        messages.push(text);
      }
    }

    return messages.length
      ? messages[Math.floor(Math.random() * messages.length)]
      : null;
  }

  function showRobot(message) {
    if (!message) return;

    const oldRobot = $("pregame-robot");
    if (oldRobot) oldRobot.remove();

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

    setTimeout(() => {
      robot.classList.add("robot-fade-out");
      setTimeout(() => robot.remove(), 500);
    }, 8000);
  }

  function extractGamePayload(value) {
    if (value && typeof value === "object") return value;
    if (typeof value !== "string") return {};

    const text = value.trim();
    if (!text) return {};

    if (/^https?:\/\/\S+$/i.test(text)) {
      return { url: text };
    }

    if (text.startsWith("{") || text.startsWith('"')) {
      try {
        const parsed = JSON.parse(text);

        if (typeof parsed === "string") {
          return extractGamePayload(parsed);
        }

        if (parsed && typeof parsed === "object") return parsed;
      } catch (_) {}
    }

    return { html: value };
  }


function prepareHtml(html) {
  const shim = `<script>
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

  if (/<head(?:\s[^>]*)?>/i.test(html)) {
    return html.replace(/<head(?:\s[^>]*)?>/i, head => head + shim);
  }

  return "<!doctype html><html><head>" + shim +
    "</head><body>" + html + "</body></html>";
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

    loading.classList.remove("hidden");
    gameMessage.classList.add("hidden");

    frame.onload = () => {
      loading.classList.add("hidden");
    };

    frame.onerror = () => {
      showError("The game could not be loaded. Check its HTML or hosting website.");
    };

    frame.setAttribute("allow", "fullscreen; autoplay; gamepad");
    frame.setAttribute("allowfullscreen", "");

    if (typeof html === "string" && html.trim()) {
      // HTML games are displayed directly in the preview.
      frame.removeAttribute("sandbox");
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

      frame.removeAttribute("sandbox");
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

      showRobot(getRandomPopupMessage(data));
      loadGame(data);

      setTimeout(() => {
        if (!frame.contentWindow) {
          showError("The game preview could not be started.");
        } else {
          loading.classList.add("hidden");
        }
      }, 15000);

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
