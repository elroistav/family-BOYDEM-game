(function () {
  const keyCard = document.getElementById("key-card");
  const keyError = document.getElementById("key-error");
  const keyInput = document.getElementById("key-input");
  const keyBtn = document.getElementById("key-btn");

  const roomChoiceCard = document.getElementById("room-choice-card");
  const roomChoiceError = document.getElementById("room-choice-error");
  const createRoomBtn = document.getElementById("create-room-btn");
  const resumeRoomInput = document.getElementById("resume-room-input");
  const resumeRoomBtn = document.getElementById("resume-room-btn");

  const hostCard = document.getElementById("host-card");
  const roomCodeText = document.getElementById("room-code-text");
  const errorMsg = document.getElementById("error-msg");
  const copyLinkBtn = document.getElementById("copy-link-btn");
  const statusLine = document.getElementById("status-line");

  const startView = document.getElementById("start-view");
  const questionInput = document.getElementById("question-input");
  const startBtn = document.getElementById("start-btn");

  const openView = document.getElementById("open-view");
  const questionText = document.getElementById("question-text");
  const answerCountLine = document.getElementById("answer-count-line");
  const hostProgressFill = document.getElementById("host-progress-fill");
  const closeBtn = document.getElementById("close-btn");

  const closedView = document.getElementById("closed-view");
  const closedQuestionText = document.getElementById("closed-question-text");
  const roundGroupsBody = document.getElementById("round-groups-body");
  const totalsBody = document.getElementById("totals-body");
  const nextQuestionInput = document.getElementById("next-question-input");
  const nextRoundBtn = document.getElementById("next-round-btn");
  const resetBtn = document.getElementById("reset-btn");
  const confettiContainer = document.getElementById("confetti-container");

  const editScoreBtn = document.getElementById("edit-score-btn");
  const scoreModal = document.getElementById("score-modal");
  const scoreStepPlayer = document.getElementById("score-step-player");
  const scorePlayerList = document.getElementById("score-player-list");
  const scoreCancel1 = document.getElementById("score-cancel-1");
  const scoreStepQuick = document.getElementById("score-step-quick");
  const scoreSelectedName = document.getElementById("score-selected-name");
  const scoreQuickGrid = document.getElementById("score-quick-grid");
  const scoreManualBtn = document.getElementById("score-manual-btn");
  const scoreCancel2 = document.getElementById("score-cancel-2");
  const scoreStepManual = document.getElementById("score-step-manual");
  const scoreSelectedNameManual = document.getElementById("score-selected-name-manual");
  const scoreManualGrid = document.getElementById("score-manual-grid");
  const scoreBackBtn = document.getElementById("score-back-btn");
  const scoreCancel3 = document.getElementById("score-cancel-3");

  const nagBubbleContainer = document.getElementById("nag-bubble-container");

  const rulesBtn = document.getElementById("rules-btn");
  const rulesModal = document.getElementById("rules-modal");
  const rulesCloseBtn = document.getElementById("rules-close-btn");

  let hostKey = sessionStorage.getItem("host_key");
  let roomCode = sessionStorage.getItem("room_code");
  let closing = false;
  let starting = false;
  let resetting = false;
  let adjustingScore = false;
  let latestPlayers = [];
  let selectedScorePlayerId = null;
  let lastRenderedClosedKey = null;
  let lastRoundGroupsSignature = null;
  let lastTotalsSignature = null;

  const MEDALS = ["🥇", "🥈", "🥉"];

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

  const nagEngine = window.NagBubbles.createEngine(nagBubbleContainer, {
    includeAllAnswered: true,
    getPlayers: () => latestPlayers,
  });

  function errorDetailText(data, fallback) {
    if (Array.isArray(data.detail)) {
      return "קלט לא חוקי (ייתכן שהטקסט ארוך מדי)";
    }
    return data.detail || fallback;
  }

  function showRoomChoiceScreen() {
    keyCard.classList.add("hidden");
    hostCard.classList.add("hidden");
    roomChoiceCard.classList.remove("hidden");
  }

  function showHostScreen() {
    keyCard.classList.add("hidden");
    roomChoiceCard.classList.add("hidden");
    hostCard.classList.remove("hidden");
    roomCodeText.textContent = roomCode;
  }

  function joinUrl() {
    return window.location.origin + "/?room=" + roomCode;
  }

  copyLinkBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(joinUrl());
      copyLinkBtn.textContent = "הועתק!";
    } catch (e) {
      copyLinkBtn.textContent = "לא ניתן להעתיק";
    }
    setTimeout(() => {
      copyLinkBtn.textContent = "העתק את הקישור לשחקנים";
    }, 1500);
  });

  async function startRound(question) {
    if (!question.trim() || starting) return;
    starting = true;
    errorMsg.textContent = "";
    try {
      const res = await fetch("/api/round/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Host-Key": hostKey },
        body: JSON.stringify({ room_code: roomCode, question: question }),
      });
      if (!res.ok) {
        const data = await res.json();
        errorMsg.textContent = errorDetailText(data, "שגיאה בפתיחת סבב");
      }
    } catch (e) {
      errorMsg.textContent = "שגיאת תקשורת עם השרת";
    } finally {
      starting = false;
      await poll();
    }
  }

  async function closeRound() {
    if (closing) return;
    closing = true;
    errorMsg.textContent = "";
    try {
      const res = await fetch("/api/round/close", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Host-Key": hostKey },
        body: JSON.stringify({ room_code: roomCode }),
      });
      if (!res.ok) {
        const data = await res.json();
        errorMsg.textContent = errorDetailText(data, "שגיאה בסגירת סבב");
      }
    } catch (e) {
      errorMsg.textContent = "שגיאת תקשורת עם השרת";
    } finally {
      closing = false;
      await poll();
    }
  }

  async function resetGame() {
    if (resetting) return;
    const confirmed = window.confirm(
      "לאתחל את המשחק? המופע הנוכחי יימחק לגמרי - כל השחקנים והניקוד יאבדו, ותצטרך/י ליצור מופע חדש עם קוד חדש."
    );
    if (!confirmed) return;
    resetting = true;
    errorMsg.textContent = "";
    try {
      const res = await fetch("/api/room/destroy", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Host-Key": hostKey },
        body: JSON.stringify({ room_code: roomCode }),
      });
      if (!res.ok) {
        const data = await res.json();
        errorMsg.textContent = errorDetailText(data, "שגיאה באתחול המשחק");
        return;
      }
      roomCode = null;
      sessionStorage.removeItem("room_code");
      nagEngine.stop();
      showRoomChoiceScreen();
    } catch (e) {
      errorMsg.textContent = "שגיאת תקשורת עם השרת";
    } finally {
      resetting = false;
      await poll();
    }
  }

  const SCORE_QUICK_DELTAS = [-100, -50, 50, 100];
  const SCORE_MANUAL_DELTAS = [
    -100, -90, -80, -70, -60, -50, -40, -30, -20, -10,
    10, 20, 30, 40, 50, 60, 70, 80, 90, 100,
  ];

  function deltaLabel(delta) {
    return (delta > 0 ? "+" : "") + delta;
  }

  function buildDeltaButtons(container, deltas) {
    container.innerHTML = "";
    deltas.forEach((delta) => {
      const btn = document.createElement("button");
      btn.className = "score-delta-btn" + (delta < 0 ? " danger" : "");
      btn.textContent = deltaLabel(delta);
      btn.addEventListener("click", () => applyScoreDelta(delta));
      container.appendChild(btn);
    });
  }

  buildDeltaButtons(scoreQuickGrid, SCORE_QUICK_DELTAS);
  buildDeltaButtons(scoreManualGrid, SCORE_MANUAL_DELTAS);

  function openScoreModal() {
    scoreStepPlayer.classList.remove("hidden");
    scoreStepQuick.classList.add("hidden");
    scoreStepManual.classList.add("hidden");
    scorePlayerList.innerHTML = "";
    if (latestPlayers.length === 0) {
      const p = document.createElement("div");
      p.textContent = "אין שחקנים מחוברים";
      scorePlayerList.appendChild(p);
    }
    for (const player of latestPlayers) {
      const btn = document.createElement("button");
      btn.className = "player-pick-btn";
      btn.textContent = player.name + " (" + player.total_score + ")";
      btn.addEventListener("click", () => {
        selectedScorePlayerId = player.player_id;
        scoreSelectedName.textContent = player.name;
        scoreSelectedNameManual.textContent = player.name;
        scoreStepPlayer.classList.add("hidden");
        scoreStepQuick.classList.remove("hidden");
      });
      scorePlayerList.appendChild(btn);
    }
    scoreModal.classList.remove("hidden");
  }

  function closeScoreModal() {
    scoreModal.classList.add("hidden");
    selectedScorePlayerId = null;
  }

  function showManualStep() {
    scoreStepQuick.classList.add("hidden");
    scoreStepManual.classList.remove("hidden");
  }

  function showQuickStep() {
    scoreStepManual.classList.add("hidden");
    scoreStepQuick.classList.remove("hidden");
  }

  async function applyScoreDelta(delta) {
    if (adjustingScore || !selectedScorePlayerId) return;
    adjustingScore = true;
    errorMsg.textContent = "";
    try {
      const res = await fetch("/api/player/adjust-score", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Host-Key": hostKey },
        body: JSON.stringify({ room_code: roomCode, player_id: selectedScorePlayerId, delta: delta }),
      });
      if (!res.ok) {
        const data = await res.json();
        errorMsg.textContent = errorDetailText(data, "שגיאה בעריכת ניקוד");
      }
    } catch (e) {
      errorMsg.textContent = "שגיאת תקשורת עם השרת";
    } finally {
      adjustingScore = false;
      closeScoreModal();
      await poll();
    }
  }

  async function disqualifyAnswer(playerId, playerName) {
    if (!window.confirm("לפסול את התשובה של " + playerName + "? הניקוד שלה/ו בסבב הזה יאופס.")) return;
    errorMsg.textContent = "";
    try {
      const res = await fetch("/api/round/disqualify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Host-Key": hostKey },
        body: JSON.stringify({ room_code: roomCode, player_id: playerId }),
      });
      if (!res.ok) {
        const data = await res.json();
        errorMsg.textContent = errorDetailText(data, "שגיאה בפסילת תשובה");
      }
    } catch (e) {
      errorMsg.textContent = "שגיאת תקשורת עם השרת";
    } finally {
      await poll();
    }
  }

  async function splitGroup(groupId) {
    if (!window.confirm("לפצל את הקבוצה הזו? כל שחקן יקבל ניקוד כאילו ענה תשובה ייחודית.")) return;
    errorMsg.textContent = "";
    try {
      const res = await fetch("/api/round/split-group", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Host-Key": hostKey },
        body: JSON.stringify({ room_code: roomCode, group_id: groupId }),
      });
      if (!res.ok) {
        const data = await res.json();
        errorMsg.textContent = errorDetailText(data, "שגיאה בפיצול הקבוצה");
      }
    } catch (e) {
      errorMsg.textContent = "שגיאת תקשורת עם השרת";
    } finally {
      await poll();
    }
  }

  function renderRoundGroups(groups) {
    roundGroupsBody.innerHTML = "";
    const maxPoints = groups.reduce((m, g) => Math.max(m, g.round_points), 0);
    groups.forEach((g, i) => {
      const tr = document.createElement("tr");
      tr.style.animationDelay = i * 0.06 + "s";

      const textTd = document.createElement("td");
      textTd.textContent = (g.round_points === maxPoints ? "👑 " : "") + g.text;

      const pointsTd = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = g.round_points;
      pointsTd.appendChild(badge);

      const playersTd = document.createElement("td");
      g.players.forEach((p, pi) => {
        if (pi > 0) playersTd.appendChild(document.createTextNode(", "));
        playersTd.appendChild(document.createTextNode(p.name));
        const dqBtn = document.createElement("button");
        dqBtn.className = "mini-btn danger-mini";
        dqBtn.textContent = "פסול";
        dqBtn.addEventListener("click", () => disqualifyAnswer(p.player_id, p.name));
        playersTd.appendChild(dqBtn);
      });

      const actionsTd = document.createElement("td");
      if (g.players.length > 1) {
        const splitBtn = document.createElement("button");
        splitBtn.className = "mini-btn";
        splitBtn.textContent = "מיזוג שגוי";
        splitBtn.addEventListener("click", () => splitGroup(g.group_id));
        actionsTd.appendChild(splitBtn);
      }

      tr.appendChild(textTd);
      tr.appendChild(pointsTd);
      tr.appendChild(playersTd);
      tr.appendChild(actionsTd);
      roundGroupsBody.appendChild(tr);
    });
  }

  function renderTotals(totals) {
    totalsBody.innerHTML = "";
    totals.forEach((t, i) => {
      const tr = document.createElement("tr");
      tr.style.animationDelay = i * 0.06 + "s";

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
    if (!hostKey || !roomCode) return;
    try {
      const res = await fetch("/api/state?room_code=" + encodeURIComponent(roomCode));
      if (res.status === 404) {
        roomCode = null;
        sessionStorage.removeItem("room_code");
        nagEngine.stop();
        roomChoiceError.textContent = "המופע הזה כבר לא קיים (ככל הנראה השרת הופעל מחדש) - יש ליצור משחק חדש";
        showRoomChoiceScreen();
        return;
      }
      const state = await res.json();

      latestPlayers = state.players || [];

      startView.classList.add("hidden");
      openView.classList.add("hidden");
      closedView.classList.add("hidden");

      statusLine.textContent = "שחקנים מחוברים: " + state.players_joined;

      if (state.status === "waiting") {
        startView.classList.remove("hidden");
        lastRenderedClosedKey = null;
        lastRoundGroupsSignature = null;
        lastTotalsSignature = null;
        nagEngine.stop();
      } else if (state.status === "open") {
        openView.classList.remove("hidden");
        questionText.textContent = state.question;
        answerCountLine.textContent = "ענו: " + state.answer_count + " מתוך " + state.players_joined;
        const pct = state.players_joined > 0 ? (state.answer_count / state.players_joined) * 100 : 0;
        hostProgressFill.style.width = pct + "%";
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

  async function checkKey() {
    const key = keyInput.value.trim();
    keyError.textContent = "";
    if (!key) {
      keyError.textContent = "נא להזין מפתח מנחה";
      return;
    }
    // validate the key against a harmless, non-mutating host-protected call
    try {
      const res = await fetch("/api/host/check", {
        method: "POST",
        headers: { "X-Host-Key": key },
      });
      if (res.status === 401) {
        keyError.textContent = "מפתח מנחה שגוי";
        return;
      }
      hostKey = key;
      sessionStorage.setItem("host_key", hostKey);
      showRoomChoiceScreen();
    } catch (e) {
      keyError.textContent = "שגיאת תקשורת עם השרת";
    }
  }

  async function createRoom() {
    roomChoiceError.textContent = "";
    try {
      const res = await fetch("/api/room/create", {
        method: "POST",
        headers: { "X-Host-Key": hostKey },
      });
      if (!res.ok) {
        const data = await res.json();
        roomChoiceError.textContent = errorDetailText(data, "שגיאה ביצירת משחק");
        return;
      }
      const data = await res.json();
      roomCode = data.room_code;
      sessionStorage.setItem("room_code", roomCode);
      showHostScreen();
      poll();
    } catch (e) {
      roomChoiceError.textContent = "שגיאת תקשורת עם השרת";
    }
  }

  async function resumeRoom() {
    const code = resumeRoomInput.value.trim();
    roomChoiceError.textContent = "";
    if (!code) {
      roomChoiceError.textContent = "נא להזין קוד מופע";
      return;
    }
    try {
      const res = await fetch("/api/room/resume", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Host-Key": hostKey },
        body: JSON.stringify({ room_code: code }),
      });
      if (!res.ok) {
        const data = await res.json();
        roomChoiceError.textContent = errorDetailText(data, "קוד מופע לא נמצא");
        return;
      }
      roomCode = code;
      sessionStorage.setItem("room_code", roomCode);
      showHostScreen();
      poll();
    } catch (e) {
      roomChoiceError.textContent = "שגיאת תקשורת עם השרת";
    }
  }

  rulesBtn.addEventListener("click", () => rulesModal.classList.remove("hidden"));
  rulesCloseBtn.addEventListener("click", () => rulesModal.classList.add("hidden"));

  keyBtn.addEventListener("click", checkKey);
  keyInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") checkKey();
  });

  createRoomBtn.addEventListener("click", createRoom);
  resumeRoomBtn.addEventListener("click", resumeRoom);
  resumeRoomInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") resumeRoom();
  });

  startBtn.addEventListener("click", () => startRound(questionInput.value));
  closeBtn.addEventListener("click", closeRound);
  nextRoundBtn.addEventListener("click", () => startRound(nextQuestionInput.value));
  resetBtn.addEventListener("click", resetGame);

  editScoreBtn.addEventListener("click", openScoreModal);
  scoreCancel1.addEventListener("click", closeScoreModal);
  scoreCancel2.addEventListener("click", closeScoreModal);
  scoreCancel3.addEventListener("click", closeScoreModal);
  scoreManualBtn.addEventListener("click", showManualStep);
  scoreBackBtn.addEventListener("click", showQuickStep);

  if (hostKey && roomCode) {
    showHostScreen();
    poll();
  } else if (hostKey) {
    showRoomChoiceScreen();
  }

  setInterval(() => {
    if (hostKey && roomCode) poll();
  }, 1000);
})();
