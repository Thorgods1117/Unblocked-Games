
/*
 * ARCADE GAME LOADER
 * Reads HTML directly from a Supabase TEXT column.
 *
 * Supported Supabase columns:
 *   Name of Game
 *   Genre
 *   Game Code HTML
 *
 * Also supports the old column name:
 *   Game Code JSON
 *
 * Required page element IDs:
 *   game-title
 *   game-genre
 *   game-frame
 *   player-loading
 *   game-message
 *   player-wrap
 *   fullscreen-button
 *
 * Supabase configuration should be set in your HTML:
 *
 * window.SUPABASE_CONFIG = {
 *   url: "YOUR_SUPABASE_PROJECT_URL",
 *   anonKey: "YOUR_SUPABASE_ANON_KEY",
 *   table: "Games"
 * };
 */

(() => {
  "use strict";

  // SUPABASE SETTINGS
  const config = window.SUPABASE_CONFIG || {};

  const SUPABASE_URL = config.url || window.SUPABASE_URL;
  const SUPABASE_ANON_KEY = config.anonKey || window.SUPABASE_ANON_KEY;
  const TABLE_NAME = config.table || "Games";

  // PAGE ELEMENTS
  const get = (id) => document.getElementById(id);

  const titleEl = get("game-title");
  const genreEl = get("game-genre");
  const frame = get("game-frame");
  const loadingEl = get("player-loading");
  const messageEl = get("game-message");
  const playerWrap = get("player-wrap");
  const fullscreenButton = get("fullscreen-button");

  // DISPLAY ERROR MESSAGES
  function showMessage(message) {
    if (loadingEl) loadingEl.hidden = true;

    if (messageEl) {
      messageEl.textContent = message;
      messageEl.hidden = false;
    } else {
      console.error(message);
    }
  }

  function hideMessage() {
    if (messageEl) {
      messageEl.textContent = "";
      messageEl.hidden = true;
    }
  }

  // GET GAME ID FROM URL
  function getGameId() {
    const params = new URLSearchParams(window.location.search);

    return (
      params.get("id") ||
      params.get("game") ||
      params.get("gameId")
    );
  }

  // STORAGE FALLBACK FOR SANDBOXED GAMES
  function makeStorageShim() {
    return `
      <script>
      (() => {
        function makeStore() {
          const data = Object.create(null);

          return {
            getItem(key) {
              key = String(key);
              return Object.prototype.hasOwnProperty.call(data, key)
                ? data[key]
                : null;
            },

            setItem(key, value) {
              data[String(key)] = String(value);
            },

            removeItem(key) {
              delete data[String(key)];
            },

            clear() {
              Object.keys(data).forEach(key => delete data[key]);
            },

            key(index) {
              return Object.keys(data)[index] ?? null;
            },

            get length() {
              return Object.keys(data).length;
            }
          };
        }

        try {
          void window.localStorage;
        } catch (error) {
          try {
            Object.defineProperty(window, "localStorage", {
              configurable: true,
              value: makeStore()
            });
          } catch (_) {}
        }

        try {
          void window.sessionStorage;
        } catch (error) {
          try {
            Object.defineProperty(window, "sessionStorage", {
              configurable: true,
              value: makeStore()
            });
          } catch (_) {}
        }
      })();
      <\/script>
    `;
  }

  // PREPARE HTML BEFORE LOADING IT
  function prepareHtml(html) {
    const shim = makeStorageShim();

    if (/<head(?:\s[^>]*)?>/i.test(html)) {
      return html.replace(
        /<head(?:\s[^>]*)?>/i,
        match => match + shim
      );
    }

    if (/<html(?:\s[^>]*)?>/i.test(html)) {
      return html.replace(
        /<html(?:\s[^>]*)?>/i,
        match => match + "<head>" + shim + "</head>"
      );
    }

    return (
      "<!doctype html>" +
      "<html><head>" + shim + "</head>" +
      "<body>" + html + "</body></html>"
    );
  }

  // GET HTML DIRECTLY FROM THE SUPABASE ROW
  function getHtmlFromRow(row) {
    const possibleColumns = [
      "Game Code HTML",
      "Game Code JSON",
      "game_code_html",
      "game_code",
      "html"
    ];

    for (const column of possibleColumns) {
      const value = row[column];

      if (typeof value === "string" && value.trim()) {
        const trimmed = value.trim();

        // Also support rows that still contain JSON-formatted text.
        if (trimmed.startsWith("{")) {
          try {
            const parsed = JSON.parse(trimmed);

            const nested =
              parsed.html ||
              parsed.htmlCode ||
              parsed.gameHtml ||
              parsed.content;

            if (typeof nested === "string" && nested.trim()) {
              return nested;
            }
          } catch (_) {
            // If it isn't JSON, use the original text as HTML.
          }
        }

        return value;
      }

      if (value && typeof value === "object") {
        const nested =
          value.html ||
          value.htmlCode ||
          value.gameHtml ||
          value.content;

        if (typeof nested === "string" && nested.trim()) {
          return nested;
        }
      }
    }

    return null;
  }

  // LOAD SUPABASE JAVASCRIPT LIBRARY
  async function loadSupabaseLibrary() {
    if (window.supabase && window.supabase.createClient) {
      return;
    }

    await new Promise((resolve, reject) => {
      const script = document.createElement("script");

      script.src =
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";

      script.onload = resolve;

      script.onerror = () => {
        reject(
          new Error("Could not load the Supabase library.")
        );
      };

      document.head.appendChild(script);
    });
  }

  // MAIN GAME LOADER
  async function init() {
    hideMessage();

    if (!frame) {
      showMessage(
        'Missing iframe element with id="game-frame".'
      );
      return;
    }

    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      showMessage(
        "Supabase settings are missing. Check SUPABASE_CONFIG."
      );
      return;
    }

    const gameId = getGameId();

    if (!gameId) {
      showMessage(
        "No game ID was provided in the page URL."
      );
      return;
    }

    try {
      if (loadingEl) {
        loadingEl.hidden = false;
      }

      await loadSupabaseLibrary();

      const client = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
      );

      // GET THE GAME FROM SUPABASE
      const { data, error } = await client
        .from(TABLE_NAME)
        .select("*")
        .eq("id", gameId)
        .single();

      if (error) {
        throw error;
      }

      if (!data) {
        throw new Error("That game could not be found.");
      }

      // GET HTML FROM TEXT COLUMN
      const html = getHtmlFromRow(data);

      if (!html) {
        throw new Error(
          'No HTML found. Check the "Game Code HTML" column.'
        );
      }

      // UPDATE GAME INFORMATION
      if (titleEl) {
        titleEl.textContent =
          data["Name of Game"] ||
          data.name ||
          "Game";
      }

      if (genreEl) {
        genreEl.textContent =
          data.Genre ||
          data.genre ||
          "";
      }

      // LOAD THE HTML INTO THE GAME FRAME
      frame.setAttribute(
        "sandbox",
        "allow-scripts allow-forms allow-pointer-lock allow-popups"
      );

      frame.setAttribute(
        "allow",
        "fullscreen; autoplay; gamepad"
      );

      frame.onload = () => {
        if (loadingEl) {
          loadingEl.hidden = true;
        }

        hideMessage();
      };

      frame.srcdoc = prepareHtml(html);

    } catch (error) {
      console.error("Game loading error:", error);

      showMessage(
        error.message ||
        "Something went wrong while loading the game."
      );
    }
  }

  // FULLSCREEN BUTTON
  if (fullscreenButton) {
    fullscreenButton.addEventListener(
      "click",
      async () => {
        const target = playerWrap || frame;

        if (!target) return;

        try {
          if (!document.fullscreenElement) {
            if (target.requestFullscreen) {
              await target.requestFullscreen();
            }
          } else if (document.exitFullscreen) {
            await document.exitFullscreen();
          }
        } catch (error) {
          console.error("Fullscreen error:", error);
        }
      }
    );
  }

  // START WHEN PAGE IS READY
  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      init
    );
  } else {
    init();
  }

})();
