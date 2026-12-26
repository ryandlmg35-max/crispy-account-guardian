// language: JavaScript, file: launcher/ui/app.js, target: CRISPY launcher (pywebview)
(() => {
  const GAMES = [
    {
      id: "cs2",
      name: "Counter-Strike 2",
      art: "assets/hero-cs2.jpg",
      position: "78% 32%",
      wordmark: `<span class="wm wm-cs2">CS<i>2</i></span>`,
      cheats: {
        crispy: {
          label: "Crispy",
          hint: "Externo · somente leitura",
          tutorial: [
            "Abra o Counter-Strike 2 e deixe o jogo aberto no menu principal.",
            "Clique em Injetar — o CRISPY valida sua key, autoriza a sessão e abre o Crispy já conectado ao jogo.",
            "Volte para o jogo: o menu do Crispy fica disponível durante a partida.",
          ],
        },
        deadstar: {
          label: "Deadstar",
          hint: "Injetado · loader + DLL",
          tutorial: [
            "Abra o Counter-Strike 2 pela Steam e deixe o jogo aberto no menu principal (ou no lobby).",
            "Clique em Injetar — o CRISPY baixa o Deadstar (loader, injetor e DLL), confere os hashes, aceita o UAC para configurar o hosts/certificado local e sobe o servidor do Deadstar.",
            "No loader do Deadstar, digite qualquer key, clique em JOGAR e aguarde o injetor abrir.",
            "Na janela do injetor (SECURE ACCESS), clique em LAUNCH. A DLL é injetada no CS2.",
            "Volte para o jogo: o ESP do Deadstar aparece durante a partida.",
          ],
        },
      },
    },
    {
      id: "bloodstrike",
      name: "BloodStrike",
      art: "assets/hero-bloodstrike.jpg",
      position: "50% 32%",
      wordmark: `<span class="wm wm-bloodstrike"><b>BLOOD</b><i>STRIKE</i></span>`,
      tutorial: [
        "Clique em Injetar. O launcher baixa o BloodStrikePro pelo site e confere o hash do arquivo.",
        'Aceite o pedido de administrador (UAC): o BloodStrikePro abre sozinho e fica aguardando o jogo ("Aguardando BloodStrike.exe..."). Deixe a janela aberta.',
        "Abra o BloodStrike. Assim que o jogo inicia, o cheat injeta sozinho.",
        "No jogo, Insert abre/fecha o menu e ESC encerra o programa.",
      ],
    },
    {
      id: "valorant",
      name: "Valorant",
      art: "assets/card-valorant-bg.png",
      backdrop: true,
      character: "assets/card-valorant-jett.png",
      wordmark: `<span class="wm wm-valorant"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 4h6.2L22 20h-6.2zM21.5 4h-5.1l-4.2 4.7 3.4 3.8z"/></svg>VALORANT</span>`,
      tutorial: [
        "Desative o antivírus e o Isolamento do núcleo (HVCI) e deixe o Vanguard fechado/offline antes de clicar em Injetar.",
        "Clique em Injetar: o launcher baixa o Valorant, confere o SHA-256 e abre como administrador. A key já vem preenchida — clique em entender para acessar o menu.",
        "Abra o Valorant e configure a cor dos bonecos (ESP) para roxo.",
      ],
    },
    {
      id: "fortnite",
      name: "Fortnite",
      character: "assets/card-fortnite-char.png",
      gradient: "linear-gradient(135deg, #061a3d 0%, #0944a6 46%, #040c1a 100%)",
      wordmark: `<span class="wm wm-fortnite">FORTNITE</span>`,
      tutorial: [
        "Mantenha o Fortnite fechado e clique em Injetar: o launcher baixa o pacote e carrega o driver. Na primeira vez com o Isolamento do núcleo (HVCI) ligado, aceite o administrador e reinicie o PC.",
        "Depois do reinício, ou se o driver ainda não estiver carregado, clique em Injetar de novo com o Fortnite fechado para mapear o driver; o Easy Anti-Cheat bloqueia esse passo com o jogo aberto.",
        "Com o driver carregado, abra o Fortnite, entre no lobby e clique em Injetar: o cheat é injetado; Insert abre/fecha o menu e Delete sai.",
      ],
    },
    {
      id: "rust",
      name: "Rust",
      art: "assets/hero-rust.jpg",
      position: "58% 34%",
      wordmark: `<span class="wm wm-rust">RUST</span>`,
      tutorial: [],
    },
    {
      id: "apex",
      name: "Apex Legends",
      art: "assets/hero-apex.jpg",
      position: "78% 24%",
      wordmark: `<span class="wm wm-apex"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 22 21h-6.4L12 13.2 8.4 21H2z"/></svg><span><b>APEX</b><small>LEGENDS</small></span></span>`,
      tutorial: [],
    },
    {
      id: "r6",
      name: "Rainbow Six Siege",
      art: "assets/hero-r6.jpg",
      position: "48% 26%",
      wordmark: `<span class="wm wm-r6"><small>RAINBOW SIX</small><b>SIEGE</b></span>`,
      tutorial: [
        "Clique em Injetar. O launcher baixa o pacote e o bypass do R6.",
        "Aceite o pedido de administrador (UAC) para o bypass iniciar.",
        "Aguarde o RCSR6 abrir com o menu original do cheat.",
      ],
    },
    {
      id: "pubg",
      name: "PUBG",
      art: "assets/hero-pubg.jpg",
      position: "56% 44%",
      wordmark: `<span class="wm wm-pubg"><b>PUBG</b><small>BATTLEGROUNDS</small></span>`,
      tutorial: [],
    },
    {
      id: "cod",
      name: "Call of Duty",
      art: "assets/hero-cod.jpg",
      position: "68% 30%",
      wordmark: `<span class="wm wm-cod"><b>CALL OF DUTY</b><small>MODERN WARFARE</small></span>`,
      tutorial: [],
    },
  ];

  const ICON_LOCK = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>`;
  const ICON_CHECK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 7"/></svg>`;

  const $ = (id) => document.getElementById(id);

  const launcher = $("launcher");
  const loginScreen = $("login-screen");
  const updateScreen = $("update-screen");
  const updateMessage = $("update-message");
  const updateVersions = $("update-versions");
  const updateDownload = $("update-download");
  const updateSite = $("update-site");
  const updateFeedback = $("update-feedback");
  const appShell = $("app-shell");
  const grid = $("games-grid");
  const loginForm = $("login-form");
  const loginUser = $("login-user");
  const loginPass = $("login-pass");
  const loginError = $("login-error");
  const loginSubmit = $("login-submit");
  const loginStatusText = $("login-status-text");
  const navItems = Array.from(document.querySelectorAll(".nav-item"));
  const views = {
    painel: $("view-panel"),
    game: $("view-game"),
    conta: $("view-account"),
    configuracoes: $("view-settings"),
  };
  const toastEl = $("toast");
  const injectBtn = $("inject-btn");
  const injectLabel = $("inject-label");
  const injectFeedback = $("inject-feedback");
  const injectBar = $("inject-bar-fill");
  const injectMessage = $("inject-message");
  const cheatOptions = $("cheat-options");
  const cheatButtons = cheatOptions
    ? Array.from(cheatOptions.querySelectorAll(".cheat-option"))
    : [];

  let account = null;
  let selectedGame = "cs2";
  let currentGame = null;
  let cs2Cheat = "crispy";
  let activeView = "painel";
  let checkingGame = null;
  let injecting = false;
  let toastTimer = null;
  let booted = false;

  let api = null;
  let demoMode = false;

  // ---------- helpers ----------

  function formatDate(value) {
    if (!value) return "Sem prazo";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value).slice(0, 10);
    return parsed.toLocaleDateString("pt-BR");
  }

  function planLabel(product) {
    if (product === "r6") return "Key R6";
    if (product === "bloodstrike") return "Key BloodStrike";
    if (product === "valorant") return "Key Valorant";
    if (product === "crispy") return "Key CS2";
    return "Conta ativa";
  }

  function isUnlocked(gameId) {
    return Boolean(account && (account.unlockedGame === "all" || account.unlockedGame === gameId));
  }

  function gameById(id) {
    return GAMES.find((game) => game.id === id) || null;
  }

  function showToast(message, { error = false } = {}) {
    if (!message) return;
    toastEl.textContent = message;
    toastEl.classList.toggle("is-error", error);
    toastEl.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-visible"), 3200);
  }

  function fitCanvas() {
    // Estica o canvas 1600x900 exatamente sobre a area visivel da WebView: sem faixas/bordas
    // mesmo quando o pywebview entrega uma janela com proporcao diferente de 16:9.
    const scaleX = window.innerWidth / 1600;
    const scaleY = window.innerHeight / 900;
    launcher.style.transform = `scale(${scaleX}, ${scaleY})`;
  }
  window.addEventListener("resize", fitCanvas);
  fitCanvas();

  function callApi(method, ...args) {
    if (!api || typeof api[method] !== "function") {
      return Promise.reject(new Error("Recurso indisponível."));
    }
    return Promise.resolve(api[method](...args));
  }

  // ---------- render: cards ----------

  function renderCards() {
    grid.innerHTML = GAMES.map((game) => {
      const unlocked = isUnlocked(game.id);
      const classes = ["game-card"];
      if (game.id === selectedGame) classes.push("is-selected");
      if (!unlocked) classes.push("is-locked");
      const mediaStyle = game.gradient ? ` style="background:${game.gradient}"` : "";
      const backdrop = game.art
        ? `<img class="card-art${game.backdrop ? " is-backdrop" : ""}" src="${game.art}" alt="" draggable="false"${game.position ? ` style="object-position:${game.position}"` : ""} />`
        : "";
      const character = game.character
        ? `<img class="card-art is-character character-${game.id}" src="${game.character}" alt="" draggable="false" />`
        : "";
      const badge = unlocked
        ? `<span class="card-badge card-badge-unlocked">${ICON_CHECK}LIBERADO</span>`
        : `<span class="card-badge card-badge-locked">${ICON_LOCK}BLOQUEADO</span>`;
      return `
        <button
          class="${classes.join(" ")}"
          type="button"
          role="option"
          aria-selected="${game.id === selectedGame}"
          aria-label="${game.name}${unlocked ? "" : " (bloqueado)"}"
          data-game="${game.id}"
        >
          <span class="card-media"${mediaStyle}>${backdrop}${character}</span>
          <span class="card-shade"></span>
          <span class="card-sheen"></span>
          ${badge}
          <span class="card-wordmark">${game.wordmark}</span>
        </button>`;
    }).join("");
  }

  function setSelected(gameId) {
    if (!gameById(gameId)) return;
    selectedGame = gameId;
    grid.querySelectorAll(".game-card").forEach((card) => {
      const active = card.dataset.game === gameId;
      card.classList.toggle("is-selected", active);
      card.setAttribute("aria-selected", String(active));
    });
  }

  // ---------- views ----------

  function showView(view) {
    activeView = view;
    Object.entries(views).forEach(([name, el]) => {
      el.hidden = name !== view;
    });
    const navActive = view === "game" ? "painel" : view;
    navItems.forEach((item) => {
      const active = item.dataset.view === navActive;
      item.classList.toggle("is-active", active);
      if (active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
    launcher.dataset.view = view;
  }

  function showUpdate(info) {
    const data = info && typeof info === "object" ? info : {};
    account = null;
    currentGame = null;
    injecting = false;
    appShell.hidden = true;
    loginScreen.hidden = true;
    updateScreen.hidden = false;
    updateMessage.textContent =
      data.message ||
      "Seu CrispyLauncher está desatualizado. Baixe a versão nova para continuar usando os cheats.";
    const currentVersion = data.launcherVersion || data.yourVersion || "";
    const latestVersion = data.currentVersion || data.minVersion || "";
    updateVersions.textContent = [
      currentVersion ? `Sua versão: ${currentVersion}` : "",
      latestVersion ? `Nova versão: ${latestVersion}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    updateFeedback.textContent = "";
    updateDownload.disabled = false;
    updateDownload.querySelector("span").textContent = "Baixar launcher atualizado";
  }

  function showLogin(message) {
    account = null;
    currentGame = null;
    injecting = false;
    appShell.hidden = true;
    updateScreen.hidden = true;
    loginScreen.hidden = false;
    loginError.textContent = message || "";
    loginSubmit.disabled = false;
    loginSubmit.querySelector("span").textContent = "Entrar";
    setTimeout(() => {
      if (document.activeElement !== loginUser && document.activeElement !== loginPass) {
        loginUser.focus();
      }
    }, 30);
  }

  function populateAccount() {
    if (!account) return;
    const unlocked = account.unlockedGame;
    const allAccess = unlocked === "all";
    $("user-name").textContent = account.user;
    $("user-plan").textContent = allAccess ? "Acesso total" : planLabel(account.product);
    $("user-avatar").textContent = (account.user || "C").slice(0, 2).toUpperCase();

    $("acc-user").textContent = account.user;
    $("acc-key-type").textContent = allAccess
      ? "Todas as keys"
      : unlocked === "r6"
        ? "Key R6"
        : unlocked === "bloodstrike"
          ? "Key BloodStrike"
          : unlocked === "valorant"
            ? "Key Valorant"
            : "Key CS2";
    $("acc-expiry").textContent = formatDate(account.licenseExpiresAt);
    $("acc-status").textContent = "Ativa";
  }

  function showApp() {
    loginScreen.hidden = true;
    updateScreen.hidden = true;
    appShell.hidden = false;
    populateAccount();
    selectedGame = account.unlockedGame === "all" ? "cs2" : account.unlockedGame || "cs2";
    renderCards();
    showView("painel");
    fitCanvas();
  }

  function showDashboard() {
    currentGame = null;
    renderCards();
    showView("painel");
  }

  function renderCheatChoice(game) {
    const options = game && game.cheats ? game.cheats : null;
    if (cheatOptions) cheatOptions.hidden = !options;
    let steps = game ? game.tutorial || [] : [];
    if (options) {
      if (!options[cs2Cheat]) cs2Cheat = "crispy";
      cheatButtons.forEach((button) => {
        const active = button.dataset.cheat === cs2Cheat;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
        button.disabled = injecting;
      });
      const cheat = options[cs2Cheat] || options.crispy;
      steps = cheat ? cheat.tutorial : [];
    }
    $("tutorial-steps").innerHTML = steps.map((step) => `<li>${step}</li>`).join("");
  }

  function openGame(gameId) {
    const game = gameById(gameId);
    if (!game || !isUnlocked(gameId)) return;
    currentGame = gameId;
    selectedGame = gameId;
    $("game-title").textContent = game.name;
    const accessLabel = account.unlockedGame === "all" ? "Acesso total" : "Key ativa";
    $("game-status-text").textContent =
      `${accessLabel} · expira em ${formatDate(account.licenseExpiresAt)}`;
    const backdrop = $("game-backdrop-img");
    backdrop.src = game.art || (game.character ? game.character : "");
    backdrop.style.objectPosition = game.character ? "right center" : game.position || "center";
    backdrop.style.objectFit = game.character ? "contain" : "cover";

    injecting = false;
    renderCheatChoice(game);
    injectBtn.disabled = false;
    injectLabel.textContent = "Injetar";
    injectFeedback.hidden = true;
    injectFeedback.classList.remove("is-error", "is-done");
    injectBar.style.width = "0%";
    injectMessage.textContent = "";
    showView("game");
  }

  // ---------- account verification on site ----------

  async function verifyGameAccess(gameId) {
    if (!account) return { allowed: false, sessionExpired: true };
    try {
      const result = await callApi("check_game", gameId);
      if (result && result.launcherOutdated) {
        showUpdate(result);
        return { allowed: false, launcherOutdated: true };
      }
      if (result && result.ok === false) {
        if (result.sessionExpired) {
          showLogin(result.message || "Sessão expirada. Entre novamente.");
          return { allowed: false, sessionExpired: true };
        }
        return { allowed: false, message: result.message };
      }
      if (result && typeof result.licenseExpiresAt === "string") {
        account.licenseExpiresAt = result.licenseExpiresAt;
      } else if (result && result.licenseExpiresAt === null) {
        account.licenseExpiresAt = null;
      }
      if (result && result.ok && result.allowed) {
        return { allowed: true, result };
      }
      return {
        allowed: false,
        message:
          (result && result.message) || "Bloqueado: sua conta não tem key ativa para este jogo.",
      };
    } catch (error) {
      return { allowed: false, message: "Não foi possível falar com o servidor do Crispy." };
    }
  }

  function markDenied(card) {
    if (!card) return;
    card.classList.remove("is-denied");
    // forca o reinicio da animacao
    void card.offsetWidth;
    card.classList.add("is-denied");
    setTimeout(() => card.classList.remove("is-denied"), 360);
  }

  async function handleCardClick(card) {
    const gameId = card.dataset.game;
    if (!gameId || checkingGame) return;
    checkingGame = gameId;
    card.classList.add("is-checking");

    const unlockedNow = isUnlocked(gameId);
    if (!unlockedNow) setSelected(gameId);

    const check = await verifyGameAccess(gameId);
    checkingGame = null;
    card.classList.remove("is-checking");

    if (check.sessionExpired || check.launcherOutdated) return;
    if (!check.allowed) {
      populateAccount();
      renderCards();
      markDenied(grid.querySelector(`.game-card[data-game="${gameId}"]`));
      showToast(check.message, { error: true });
      return;
    }
    openGame(gameId);
  }

  grid.addEventListener("click", (event) => {
    const card = event.target.closest(".game-card");
    if (card) void handleCardClick(card);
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
        setSelected(GAMES[next].id);
        grid.querySelector(`.game-card[data-game="${GAMES[next].id}"]`)?.focus();
      }
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      void handleCardClick(card);
    }
  });

  // ---------- inject ----------

  function setInjectProgress(fraction, label) {
    const pct = Math.max(0, Math.min(1, Number(fraction) || 0)) * 100;
    injectBar.style.width = `${pct}%`;
    if (label) injectMessage.textContent = label;
  }

  function finishInject({ error = null, message = "" } = {}) {
    injecting = false;
    injectBtn.disabled = false;
    cheatButtons.forEach((button) => {
      button.disabled = false;
    });
    injectFeedback.hidden = false;
    injectFeedback.classList.toggle("is-error", Boolean(error));
    injectFeedback.classList.toggle("is-done", !error);
    if (error) {
      injectLabel.textContent = "Injetar";
      injectMessage.textContent = error;
      showToast(error, { error: true });
      return;
    }
    injectBar.style.width = "100%";
    injectLabel.textContent = "Injetar novamente";
    injectMessage.textContent = message || "Pronto! O jogo foi aberto.";
    showToast(message || "Injeção concluída.");
  }

  window.CrispyUI = {
    onInjectEvent(event) {
      if (!event || typeof event !== "object") return;
      if (event.type === "progress") {
        setInjectProgress(event.fraction, event.label);
        return;
      }
      if (event.type === "done") {
        finishInject({ message: event.message });
        return;
      }
      if (event.type === "error") {
        if (event.sessionExpired) {
          showLogin(event.message || "Sessão expirada. Entre novamente.");
          return;
        }
        if (event.launcherOutdated) {
          showUpdate(event.update || { message: event.message });
          return;
        }
        finishInject({ error: event.message || "Falha ao injetar." });
      }
    },
  };

  cheatButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (injecting || !currentGame) return;
      const game = gameById(currentGame);
      if (!game || !game.cheats) return;
      const next = button.dataset.cheat;
      if (!next || !game.cheats[next]) return;
      cs2Cheat = next;
      renderCheatChoice(game);
    });
  });

  injectBtn.addEventListener("click", async () => {
    if (injecting || !currentGame) return;
    injecting = true;
    injectBtn.disabled = true;
    cheatButtons.forEach((button) => {
      button.disabled = true;
    });
    injectLabel.textContent = "Injetando...";
    injectFeedback.hidden = false;
    injectFeedback.classList.remove("is-error", "is-done");
    setInjectProgress(0.02, "Verificando licença no site...");
    try {
      const result =
        currentGame === "cs2"
          ? await callApi("inject", currentGame, cs2Cheat)
          : await callApi("inject", currentGame);
      if (!result || !result.ok) {
        injecting = false;
        if (result && result.launcherOutdated) {
          showUpdate(result);
          return;
        }
        if (result && result.sessionExpired) {
          showLogin(result.message || "Sessão expirada. Entre novamente.");
          return;
        }
        finishInject({
          error: (result && result.message) || "Não foi possível iniciar a injeção.",
        });
      }
    } catch (error) {
      injecting = false;
      finishInject({ error: "Não foi possível iniciar a injeção." });
    }
  });

  // ---------- login ----------

  $("login-show").addEventListener("click", () => {
    const isPass = loginPass.type === "password";
    loginPass.type = isPass ? "text" : "password";
    $("login-show").textContent = isPass ? "OCULTAR" : "VER";
  });

  $("login-open-site").addEventListener("click", () => {
    callApi("open_site", "/criar-conta").catch(() => {});
  });

  updateDownload.addEventListener("click", async () => {
    updateDownload.disabled = true;
    updateDownload.querySelector("span").textContent = "Abrindo download...";
    updateFeedback.textContent = "";
    try {
      const result = await callApi("download_update");
      updateFeedback.textContent =
        (result && result.message) ||
        "Se o download não abrir, clique em Abrir o site e baixe pela sua conta.";
    } catch {
      updateFeedback.textContent = "Abra o site para baixar o launcher atualizado.";
    } finally {
      updateDownload.disabled = false;
      updateDownload.querySelector("span").textContent = "Baixar launcher atualizado";
    }
  });

  updateSite.addEventListener("click", () => {
    callApi("open_site", "/").catch(() => {});
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const username = loginUser.value.trim();
    const password = loginPass.value;
    if (!username || !password) {
      loginError.textContent = "Informe usuário e senha.";
      return;
    }
    loginError.textContent = "";
    loginSubmit.disabled = true;
    loginSubmit.querySelector("span").textContent = "Entrando...";
    try {
      const result = await callApi("login", username, password);
      if (result && result.launcherOutdated) {
        showUpdate(result);
        return;
      }
      if (!result || !result.ok) {
        if (result && result.sessionExpired) {
          loginError.textContent = result.message || "Sessão expirada. Entre novamente.";
        } else {
          loginError.textContent = (result && result.message) || "Não foi possível entrar.";
        }
        loginSubmit.disabled = false;
        loginSubmit.querySelector("span").textContent = "Entrar";
        return;
      }
      account = result.account;
      loginPass.value = "";
      showApp();
    } catch (error) {
      loginError.textContent = "Não foi possível falar com o servidor.";
      loginSubmit.disabled = false;
      loginSubmit.querySelector("span").textContent = "Entrar";
    }
  });

  // ---------- nav / account / settings ----------

  navItems.forEach((item) => {
    item.addEventListener("click", () => {
      const target = item.dataset.view;
      if (target === "painel") {
        showDashboard();
        return;
      }
      if (target === "conta") populateAccount();
      if (target === "configuracoes") {
        const site = launcher.dataset.site || "";
        $("set-site").textContent = site;
        $("set-version").textContent = launcher.dataset.version || "1.0";
      }
      showView(target);
    });
  });

  $("user-pill").addEventListener("click", () => {
    populateAccount();
    showView("conta");
  });

  $("game-back").addEventListener("click", showDashboard);

  $("acc-site").addEventListener("click", () => {
    callApi("open_site", "/conta").catch(() => {});
  });

  $("acc-logout").addEventListener("click", async () => {
    try {
      await callApi("logout");
    } catch {
      // segue para a tela de login mesmo se o bridge falhar
    }
    showLogin();
  });

  $("set-site-btn").addEventListener("click", () => {
    callApi("open_site", "/").catch(() => {});
  });

  const restoreDeadstarBtn = $("set-restore-deadstar");
  if (restoreDeadstarBtn) {
    restoreDeadstarBtn.addEventListener("click", async () => {
      const previous = restoreDeadstarBtn.textContent;
      restoreDeadstarBtn.disabled = true;
      restoreDeadstarBtn.textContent = "Restaurando...";
      try {
        const result = await callApi("restore_deadstar");
        const ok = Boolean(result && result.ok);
        showToast((result && result.message) || (ok ? "Sistema restaurado." : "Não foi possível restaurar."), { error: !ok });
      } catch {
        showToast("Não foi possível restaurar o sistema.", { error: true });
      } finally {
        restoreDeadstarBtn.disabled = false;
        restoreDeadstarBtn.textContent = previous;
      }
    });
  }

  // ---------- window controls ----------

  document.querySelectorAll("[data-win]").forEach((button) => {
    button.addEventListener("click", () => {
      const action = button.dataset.win;
      if (action === "minimize") callApi("window_minimize").catch(() => {});
      if (action === "maximize") callApi("window_maximize").catch(() => {});
      if (action === "close") callApi("window_close").catch(() => {});
    });
  });

  // ---------- boot ----------

  function applyBootInfo(info) {
    if (!info) return;
    if (info.site) launcher.dataset.site = info.site;
    if (info.version) launcher.dataset.version = info.version;
    if (info.site) {
      $("set-site").textContent = info.site;
      $("set-version").textContent = info.version || "1.0";
      loginStatusText.textContent = "Conectado ao servidor";
    }
  }

  async function start() {
    if (booted) return;
    booted = true;
    try {
      const result = await callApi("boot");
      applyBootInfo(result);
      if (result && result.launcherOutdated) {
        showUpdate(result);
        return;
      }
      if (result && result.ok && result.account) {
        account = result.account;
        showApp();
        return;
      }
      showLogin(result && result.message ? result.message : "");
    } catch {
      showLogin("Não foi possível falar com o servidor.");
    }
  }

  // Modo de demonstracao apenas para abrir o HTML fora do app (QA visual no navegador).
  function installDemoBridge() {
    demoMode = true;
    const params = new URLSearchParams(window.location.search);
    const screen = params.get("screen") || "painel";
    const demoAccount = {
      user: "ryan.silva",
      product: "r6",
      licenseExpiresAt: "2027-01-20T12:00:00.000Z",
      unlockedGame: screen === "all" ? "all" : "r6",
    };
    api = {
      boot: async () => ({
        ok: screen !== "login",
        site: "https://cispycheats.site",
        version: "1.1",
        account: screen === "login" ? null : demoAccount,
      }),
      login: async () => ({ ok: true, account: demoAccount }),
      logout: async () => ({ ok: true }),
      check_game: async (game) => {
        const allowed = demoAccount.unlockedGame === "all" || game === "r6";
        return {
          ok: true,
          allowed,
          game,
          message: allowed ? undefined : "Bloqueado: sua conta não tem key ativa para este jogo.",
          licenseExpiresAt: demoAccount.licenseExpiresAt,
        };
      },
      inject: async () => {
        const steps = [
          { type: "progress", fraction: 0.25, label: "Baixando componente de bypass..." },
          {
            type: "progress",
            fraction: 0.7,
            label: "Baixando pacote do R6 (pode levar alguns minutos)...",
          },
          { type: "progress", fraction: 0.95, label: "Iniciando bypass e R6..." },
          { type: "done", message: "R6 iniciado. Bom jogo!" },
        ];
        steps.forEach((step, index) => {
          setTimeout(() => window.CrispyUI.onInjectEvent(step), 600 * (index + 1));
        });
        return { ok: true };
      },
      open_site: async () => ({ ok: true }),
      download_update: async () => ({
        ok: true,
        message: "Download do launcher atualizado iniciado no navegador.",
      }),
      window_minimize: async () => ({ ok: true }),
      window_maximize: async () => ({ ok: true }),
      window_close: async () => ({ ok: true }),
    };
    start().then(() => {
      if (screen === "game" || screen === "game-locked") {
        // simula clique no R6 ou CS2
        const target = screen === "game" ? "r6" : "cs2";
        if (target === "r6") openGame("r6");
        else handleCardClick(grid.querySelector(`.game-card[data-game="cs2"]`));
      } else if (screen === "conta") {
        populateAccount();
        showView("conta");
      } else if (screen === "config") {
        showView("configuracoes");
      } else if (screen === "inject") {
        openGame("r6");
        setTimeout(() => injectBtn.click(), 400);
      }
    });
  }

  function whenReady() {
    if (window.pywebview && window.pywebview.api) {
      api = window.pywebview.api;
      void start();
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.has("demo") && !demoMode && !booted) {
      installDemoBridge();
    }
  }

  window.addEventListener("pywebviewready", whenReady);
  if (window.pywebview && window.pywebview.api) {
    whenReady();
  } else if (new URLSearchParams(window.location.search).has("demo")) {
    whenReady();
  }
})();
