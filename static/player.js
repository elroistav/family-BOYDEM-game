(function () {
  const joinCard = document.getElementById("join-card");
  const joinError = document.getElementById("join-error");
  const roomInput = document.getElementById("room-input");
  const nameInput = document.getElementById("name-input");
  const joinBtn = document.getElementById("join-btn");

  const gameCard = document.getElementById("game-card");
  const playerNameLine = document.getElementById("player-name-line");
  const errorMsg = document.getElementById("error-msg");

  const waitingView = document.getElementById("waiting-view");
  const openView = document.getElementById("open-view");
  const closedView = document.getElementById("closed-view");

  const questionText = document.getElementById("question-text");
  const answerForm = document.getElementById("answer-form");
  const answerInput = document.getElementById("answer-input");
  const answerBtn = document.getElementById("answer-btn");
  const answeredView = document.getElementById("answered-view");
  const answerCountLine = document.getElementById("answer-count-line");
  const answerProgressFill = document.getElementById("answer-progress-fill");

  const closedQuestionText = document.getElementById("closed-question-text");
  const roundGroupsBody = document.getElementById("round-groups-body");
  const totalsBody = document.getElementById("totals-body");
  const confettiContainer = document.getElementById("confetti-container");
  const nagBubbleContainer = document.getElementById("nag-bubble-container");

  const rulesBtn = document.getElementById("rules-btn");
  const rulesModal = document.getElementById("rules-modal");
  const rulesCloseBtn = document.getElementById("rules-close-btn");

  let playerId = localStorage.getItem("player_id");
  let playerName = localStorage.getItem("player_name");
  let roomCode = localStorage.getItem("room_code");
  let lastKnownRoundId = null;
  let lastRenderedClosedKey = null;
  let lastRoundGroupsSignature = null;
  let lastTotalsSignature = null;
  let submitting = false;
  let latestPlayers = [];

  const nagEngine = window.NagBubbles.createEngine(nagBubbleContainer, {
    includeAllAnswered: false,
    getPlayers: () => latestPlayers,
    topRange: [4, 20],
    leftRange: [10, 90],
  });

  const MEDALS = ["🥇", "🥈", "🥉"];

  function showJoinScreen() {
    joinCard.classList.remove("hidden");
    gameCard.classList.add("hidden");
  }

  function errorDetailText(data, fallback) {
    if (Array.isArray(data.detail)) {
      return "קלט לא חוקי (ייתכן שהטקסט ארוך מדי)";
    }
    return data.detail || fallback;
  }

  function forgetPlayer() {
    localStorage.removeItem("player_id");
    localStorage.removeItem("player_name");
    localStorage.removeItem("room_code");
    playerId = null;
    playerName = null;
    roomCode = null;
    lastKnownRoundId = null;
    lastRenderedClosedKey = null;
    lastRoundGroupsSignature = null;
    lastTotalsSignature = null;
    nagEngine.stop();
  }

  function showGameScreen() {
    joinCard.classList.add("hidden");
    gameCard.classList.remove("hidden");
    playerNameLine.textContent = "שלום, " + playerName;
  }

  function burstConfetti() {
    const colors = ["#ff9ecb", "#8aa0ff", "#ffd76e", "#7bdfa0", "#ff8a80"];
    for (let i = 0; i < 28; i++) {
      const piece = document.createElement("div");
      piece.className = "confetti-piece";
      piece.style.left = Math.random() * 100 + "%";
      piece.style.background = colors[Math.floor(Math.random() * colors.length)];
      piece.style.animationDuration = 1.1 + Math.random() * 0.7 + "s";
      piece.style.animationDelay = Math.random() * 0.3 + "s";
      confettiContainer.appendChild(piece);
    }
    setTimeout(() => {
      confettiContainer.innerHTML = "";
    }, 2200);
  }

  async function join() {
    const code = roomInput.value.trim();
    const name = nameInput.value.trim();
    joinError.textContent = "";
    if (!code) {
      joinError.textContent = "נא להזין קוד משחק";
      return;
    }
    if (!name) {
      joinError.textContent = "נא להזין שם";
      return;
    }
    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room_code: code, name: name }),
      });
      if (!res.ok) {
        const data = await res.json();
        if (res.status === 404) {
          joinError.textContent = "קוד לא נמצא, בדוק שוב עם המנחה";
        } else {
          joinError.textContent = errorDetailText(data, "שגיאה בהצטרפות");
        }
        return;
      }
      const data = await res.json();
      playerId = data.player_id;
      playerName = name;
      roomCode = code;
      localStorage.setItem("player_id", playerId);
      localStorage.setItem("player_name", playerName);
      localStorage.setItem("room_code", roomCode);
      showGameScreen();
      poll();
    } catch (e) {
      joinError.textContent = "שגיאת תקשורת עם השרת";
    }
  }

  async function submitAnswer(roundId) {
    const text = answerInput.value;
    if (!text.trim() || submitting) return;
    submitting = true;
    answerBtn.disabled = true;
    errorMsg.textContent = "";
    try {
      const res = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room_code: roomCode, player_id: playerId, round_id: roundId, text: text }),
      });
      if (!res.ok) {
        const data = await res.json();
        errorMsg.textContent = errorDetailText(data, "שגיאה בשליחת תשובה");
      }
    } catch (e) {
      errorMsg.textContent = "שגיאת תקשורת עם השרת";
    } finally {
      submitting = false;
      answerBtn.disabled = false;
      await poll();
    }
  }

  function renderRoundGroups(groups) {
    roundGroupsBody.innerHTML = "";
    const maxPoints = groups.reduce((m, g) => Math.max(m, g.round_points), 0);
    groups.forEach((g, i) => {
      const tr = document.createElement("tr");
      tr.style.animationDelay = i * 0.06 + "s";
      if (g.players.some((p) => p.player_id === playerId)) {
        tr.classList.add("own-row");
      }

      const textTd = document.createElement("td");
      textTd.textContent = (g.round_points === maxPoints ? "👑 " : "") + g.text;

      const pointsTd = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = g.round_points;
      pointsTd.appendChild(badge);

      const playersTd = document.createElement("td");
      playersTd.textContent = g.players.map((p) => p.name).join(", ");

      tr.appendChild(textTd);
      tr.appendChild(pointsTd);
      tr.appendChild(playersTd);
      roundGroupsBody.appendChild(tr);
    });
  }

  function renderTotals(totals) {
    totalsBody.innerHTML = "";
    totals.forEach((t, i) => {
      const tr = document.createElement("tr");
      tr.style.animationDelay = i * 0.06 + "s";
      if (t.name === playerName) {
        tr.classList.add("own-row");
      }

      const nameTd = document.createElement("td");
      nameTd.textContent = (MEDALS[i] ? MEDALS[i] + " " : "") + t.name;

      const totalTd = document.createElement("td");
      totalTd.textContent = t.total_score;

      tr.appendChild(nameTd);
      tr.appendChild(totalTd);
      totalsBody.appendChild(tr);
    });
  }

  async function poll() {
    if (!playerId || !roomCode) return;
    try {
      const res = await fetch(
        "/api/state?room_code=" + encodeURIComponent(roomCode) + "&player_id=" + encodeURIComponent(playerId)
      );
      if (res.status === 404) {
        forgetPlayer();
        joinError.textContent = "המשחק הזה כבר לא קיים (ככל הנראה השרת הופעל מחדש) - יש להצטרף עם קוד חדש";
        showJoinScreen();
        return;
      }
      const state = await res.json();

      if (!state.known_player) {
        forgetPlayer();
        joinError.textContent = "המשחק התחיל מחדש, יש להצטרף שוב";
        showJoinScreen();
        return;
      }

      latestPlayers = state.players || [];
      const self = latestPlayers.find((p) => p.player_id === playerId);
      playerNameLine.textContent =
        "שלום, " + playerName + " · משחק " + roomCode + " · ניקוד: " + (self ? self.total_score : 0);

      waitingView.classList.add("hidden");
      openView.classList.add("hidden");
      closedView.classList.add("hidden");

      if (lastKnownRoundId !== null && lastKnownRoundId !== state.round_id) {
        answerInput.value = "";
      }
      lastKnownRoundId = state.round_id;

      if (state.status === "waiting") {
        waitingView.classList.remove("hidden");
        lastRenderedClosedKey = null;
        lastRoundGroupsSignature = null;
        lastTotalsSignature = null;
        nagEngine.stop();
      } else if (state.status === "open") {
        openView.classList.remove("hidden");
        questionText.textContent = state.question;
        if (state.answered) {
          answerForm.classList.add("hidden");
          answeredView.classList.remove("hidden");
          answerCountLine.textContent = "ענו עד כה: " + state.answer_count + " מתוך " + state.players_joined;
          const pct = state.players_joined > 0 ? (state.answer_count / state.players_joined) * 100 : 0;
          answerProgressFill.style.width = pct + "%";
        } else {
          answerForm.classList.remove("hidden");
          answeredView.classList.add("hidden");
        }
        nagEngine.start();
      } else if (state.status === "closed") {
        closedView.classList.remove("hidden");
        closedQuestionText.textContent = state.question;
        nagEngine.stop();

        const closedKey = state.round_id + ":" + state.status;
        if (closedKey !== lastRenderedClosedKey) {
          lastRenderedClosedKey = closedKey;
          burstConfetti();
        }

        const roundGroupsSignature = JSON.stringify(state.round_groups || []);
        if (roundGroupsSignature !== lastRoundGroupsSignature) {
          lastRoundGroupsSignature = roundGroupsSignature;
          renderRoundGroups(state.round_groups || []);
        }

        const totalsSignature = JSON.stringify(state.totals || []);
        if (totalsSignature !== lastTotalsSignature) {
          lastTotalsSignature = totalsSignature;
          renderTotals(state.totals || []);
        }
      }
    } catch (e) {
      // ignore transient network errors during polling
    }
  }

  rulesBtn.addEventListener("click", () => rulesModal.classList.remove("hidden"));
  rulesCloseBtn.addEventListener("click", () => rulesModal.classList.add("hidden"));

  joinBtn.addEventListener("click", join);
  nameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") join();
  });
  answerBtn.addEventListener("click", () => submitAnswer(lastKnownRoundId));
  answerInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") submitAnswer(lastKnownRoundId);
  });

  if (playerId && playerName && roomCode) {
    showGameScreen();
    poll();
  } else {
    showJoinScreen();
    const urlRoom = new URLSearchParams(window.location.search).get("room");
    if (urlRoom) {
      roomInput.value = urlRoom;
    }
  }

  setInterval(() => {
    if (playerId && roomCode) poll();
  }, 1000);
})();
