// language: JavaScript, file: design/crispy-launcher/app.js, target: CRISPY launcher design
(() => {
  const GAMES = [
    {
      id: "cs2",
      name: "Counter-Strike 2",
      art: "assets/hero-cs2.jpg",
      position: "78% 32%",
      wordmark: `<span class="wm wm-cs2">CS<i>2</i></span>`,
    },
    {
      id: "valorant",
      name: "Valorant",
      art: "assets/card-valorant-bg.png",
      backdrop: true,
      character: "assets/card-valorant-jett.png",
      wordmark: `<span class="wm wm-valorant"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 4h6.2L22 20h-6.2zM21.5 4h-5.1l-4.2 4.7 3.4 3.8z"/></svg>VALORANT</span>`,
    },
    {
      id: "fortnite",
      name: "Fortnite",
      character: "assets/card-fortnite-char.png",
      gradient: "linear-gradient(135deg, #061a3d 0%, #0944a6 46%, #040c1a 100%)",
      wordmark: `<span class="wm wm-fortnite">FORTNITE</span>`,
    },
    {
      id: "rust",
      name: "Rust",
      art: "assets/hero-rust.jpg",
      position: "58% 34%",
      wordmark: `<span class="wm wm-rust">RUST</span>`,
    },
    {
      id: "apex",
      name: "Apex Legends",
      art: "assets/hero-apex.jpg",
      position: "78% 24%",
      wordmark: `<span class="wm wm-apex"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 22 21h-6.4L12 13.2 8.4 21H2z"/></svg><span><b>APEX</b><small>LEGENDS</small></span></span>`,
    },
    {
      id: "r6",
      name: "Rainbow Six Siege",
      art: "assets/hero-r6.jpg",
      position: "48% 26%",
      wordmark: `<span class="wm wm-r6"><small>RAINBOW SIX</small><b>SIEGE</b></span>`,
    },
    {
      id: "pubg",
      name: "PUBG",
      art: "assets/hero-pubg.jpg",
      position: "56% 44%",
      wordmark: `<span class="wm wm-pubg"><b>PUBG</b><small>BATTLEGROUNDS</small></span>`,
    },
    {
      id: "cod",
      name: "Call of Duty",
      art: "assets/hero-cod.jpg",
      position: "68% 30%",
      wordmark: `<span class="wm wm-cod"><b>CALL OF DUTY</b><small>MODERN WARFARE</small></span>`,
    },
  ];

  const launcher = document.getElementById("launcher");
  const grid = document.getElementById("games-grid");
  const navItems = Array.from(document.querySelectorAll(".nav-item"));
  const viewPanel = document.getElementById("view-panel");
  const viewPlaceholder = document.getElementById("view-placeholder");
  const placeholderTitle = document.getElementById("placeholder-title");

  let selectedId = "cs2";

  function fitCanvas() {
    const pad = 0;
    const scale = Math.min((window.innerWidth - pad) / 1600, (window.innerHeight - pad) / 900);
    launcher.style.transform = `scale(${scale})`;
  }
  window.addEventListener("resize", fitCanvas);
  fitCanvas();

  function renderCards() {
    grid.innerHTML = GAMES.map((game) => {
      const classes = ["game-card"];
      if (game.id === selectedId) classes.push("is-selected");
      const mediaStyle = game.gradient ? ` style="background:${game.gradient}"` : "";
      const backdrop = game.art
        ? `<img class="card-art${game.backdrop ? " is-backdrop" : ""}" src="${game.art}" alt="" draggable="false"${game.position ? ` style="object-position:${game.position}"` : ""} />`
        : "";
      const character = game.character
        ? `<img class="card-art is-character character-${game.id}" src="${game.character}" alt="" draggable="false" />`
        : "";
      return `
        <button
          class="${classes.join(" ")}"
          type="button"
          role="option"
          aria-selected="${game.id === selectedId}"
          aria-label="${game.name}"
          data-game="${game.id}"
        >
          <span class="card-media"${mediaStyle}>${backdrop}${character}</span>
          <span class="card-shade"></span>
          <span class="card-sheen"></span>
          <span class="card-wordmark">${game.wordmark}</span>
        </button>`;
    }).join("");
  }

  function selectGame(gameId, { focus = false } = {}) {
    if (!GAMES.some((game) => game.id === gameId)) return;
    selectedId = gameId;
    grid.querySelectorAll(".game-card").forEach((card) => {
      const active = card.dataset.game === gameId;
      card.classList.toggle("is-selected", active);
      card.setAttribute("aria-selected", String(active));
      if (active && focus) card.focus();
    });
    launcher.dataset.selectedGame = gameId;
  }

  function launchGame(gameId) {
    const game = GAMES.find((item) => item.id === gameId);
    if (!game) return;
    window.dispatchEvent(
      new CustomEvent("crispy:launch", { detail: { gameId: game.id, name: game.name } }),
    );
  }

  grid.addEventListener("click", (event) => {
    const card = event.target.closest(".game-card");
    if (!card) return;
    const id = card.dataset.game;
    if (id === selectedId) {
      launchGame(id);
      return;
    }
    selectGame(id);
  });

  grid.addEventListener("dblclick", (event) => {
    const card = event.target.closest(".game-card");
    if (card) launchGame(card.dataset.game);
  });

  grid.addEventListener("keydown", (event) => {
    const card = event.target.closest(".game-card");
    if (!card) return;
    const index = GAMES.findIndex((game) => game.id === card.dataset.game);
    let next = null;
    if (event.key === "ArrowRight") next = index + 1;
    if (event.key === "ArrowLeft") next = index - 1;
    if (event.key === "ArrowDown") next = index + 4;
    if (event.key === "ArrowUp") next = index - 4;
    if (next !== null) {
      if (next >= 0 && next < GAMES.length) {
        event.preventDefault();
        selectGame(GAMES[next].id, { focus: true });
      }
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (card.dataset.game === selectedId) launchGame(card.dataset.game);
      else selectGame(card.dataset.game, { focus: true });
    }
  });

  const NAV_LABELS = {
    painel: "Painel",
    configuracoes: "Configurações",
    conta: "Minha conta",
  };

  function setView(view) {
    navItems.forEach((item) => {
      const active = item.dataset.view === view;
      item.classList.toggle("is-active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
    const isPanel = view === "painel";
    viewPanel.hidden = !isPanel;
    viewPlaceholder.hidden = isPanel;
    if (!isPanel) placeholderTitle.textContent = NAV_LABELS[view] || view;
    launcher.dataset.view = view;
  }

  navItems.forEach((item) => {
    item.addEventListener("click", () => setView(item.dataset.view));
  });

  document.querySelector(".user-pill").addEventListener("click", () => setView("conta"));

  renderCards();
  selectGame(selectedId);
  setView("painel");

  window.CRISPY_LAUNCHER = {
    games: GAMES.map(({ id, name }) => ({ id, name })),
    select: (gameId) => selectGame(gameId),
    getSelected: () => selectedId,
    open: (gameId) => {
      selectGame(gameId);
      launchGame(gameId);
    },
  };
})();
