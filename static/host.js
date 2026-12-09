(function () {
  const keyCard = document.getElementById("key-card");
  const keyError = document.getElementById("key-error");
  const keyInput = document.getElementById("key-input");
  const keyBtn = document.getElementById("key-btn");

  const hostCard = document.getElementById("host-card");
  const errorMsg = document.getElementById("error-msg");
  const joinLink = document.getElementById("join-link");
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

  const penaltyBtn = document.getElementById("penalty-btn");
  const penaltyModal = document.getElementById("penalty-modal");
  const penaltyStepPlayer = document.getElementById("penalty-step-player");
  const penaltyPlayerList = document.getElementById("penalty-player-list");
  const penaltyCancel1 = document.getElementById("penalty-cancel-1");
  const penaltyStepPoints = document.getElementById("penalty-step-points");
  const penaltySelectedName = document.getElementById("penalty-selected-name");
  const penaltyCancel2 = document.getElementById("penalty-cancel-2");
  const penaltyPointsBtns = document.querySelectorAll(".penalty-points-btn");

  const nagBubbleContainer = document.getElementById("nag-bubble-container");

  let hostKey = sessionStorage.getItem("host_key");
  let closing = false;
  let starting = false;
  let resetting = false;
  let penalizing = false;
  let latestPlayers = [];
  let selectedPenaltyPlayerId = null;
  let lastRenderedClosedKey = null;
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

  const GENERIC_NAGS = [
    "יאללה, כמה זמן אפשר לחשוב על תשובה אחת? 🤔",
    "קדימה לענות, הפיצה מתקררת! 🍕",
    "השעון מתקתק... ⏰",
    "מישהו נרדם שם? 😴",
    "אפשר לגדל זקן בזמן שמחכים כאן... 🧔",
    "התשובה לא תכתוב את עצמה (או שכן? 👀)",
    "סטטיסטית, זה כבר לוקח יותר זמן מהמקלחת שלכם 🚿",
    "אם זה היה מבחן בגרות, הזמן כבר נגמר 📝",
    "הדינוזאורים נכחדו מהר יותר ממה שאתם עונים 🦖",
    "אני סתם בועה, אבל גם אני מתחילה להתעייף מלהמתין 🫧",
    "מישהו קורא את השאלה בכלל? 👀",
    "אמא מחכה. ואמא לא אוהבת לחכות 😤",
    "תשובה אחת. זה הכל. קדימה! 💪",
    "המתח כאן בלתי נסבל... כאילו, רגע, לא כזה נסבל 😏",
    "אם תחכו עוד קצת, השאלה תתיישן לבד 📅",
  ];

  const STRAGGLER_NAGS = [
    (name) => `יאללה ${name}, אין לנו את כל היום! ⏳`,
    (name) => `${name}... את/ה יודע/ת שכולם מסתכלים עליך? 👀`,
    (name) => `רק את/ה נותר/ת, ${name}! בלעדיך אין סבב 🙏`,
    (name) => `${name}, התשובה שלך לא תכתוב את עצמה 😬`,
    (name) => `מחכים ל${name}... כמו בוואטסאפ, רק יותר דחוף 📱`,
    (name) => `${name}, זה הרגע שלך לזרוח. או לפחות לענות 🌟`,
    (name) => `כולם כבר ענו, ${name}. את/ה הקישור החלש בשרשרת 😅`,
    (name) => `הצבעת האמון ב${name} בירידה חדה... תענה/י כבר! 📉`,
  ];

  const ALL_ANSWERED_NAGS = [
    "כולם ענו! קדימה מנחה, תחשוף/י את התוצאות! 🎉",
    "השחקנים סיימו, את/ה זה שמעכב/ת כאן 😏",
    "סגור/י את הסבב לפני שהם יתחילו למרוד 😤",
    "כל העיניים עליך, מנחה. קדימה, לחצ/י על הכפתור! 👇",
    "המתח בחדר כבר באוויר - זמן לתוצאות! 🔥",
    "הניקוד מחכה. העם מחכה. את/ה מחכה. אז למה מחכים? 😄",
  ];

  let nagActive = false;
  let nagTimer = null;
  let lastGenericNagIdx = -1;
  let lastStragglerNagIdx = -1;
  let lastAllAnsweredNagIdx = -1;

  function pickIndex(pool, lastIdx) {
    if (pool.length <= 1) return 0;
    let idx;
    do {
      idx = Math.floor(Math.random() * pool.length);
    } while (idx === lastIdx);
    return idx;
  }

  function nextNagMessage() {
    const playersJoined = latestPlayers.length;
    const unanswered = latestPlayers.filter((p) => !p.answered);

    if (playersJoined > 0 && unanswered.length === 0) {
      lastAllAnsweredNagIdx = pickIndex(ALL_ANSWERED_NAGS, lastAllAnsweredNagIdx);
      return ALL_ANSWERED_NAGS[lastAllAnsweredNagIdx];
    }
    if (unanswered.length > 0 && unanswered.length <= 2 && unanswered.length < playersJoined) {
      lastStragglerNagIdx = pickIndex(STRAGGLER_NAGS, lastStragglerNagIdx);
      const target = unanswered[Math.floor(Math.random() * unanswered.length)];
      return STRAGGLER_NAGS[lastStragglerNagIdx](target.name);
    }
    lastGenericNagIdx = pickIndex(GENERIC_NAGS, lastGenericNagIdx);
    return GENERIC_NAGS[lastGenericNagIdx];
  }

  function showNagBubble(text) {
    const bubble = document.createElement("div");
    bubble.className = "nag-bubble";
    bubble.textContent = text;
    bubble.style.left = (8 + Math.random() * 68) + "%";
    bubble.style.top = (12 + Math.random() * 58) + "%";
    nagBubbleContainer.appendChild(bubble);
    setTimeout(() => bubble.classList.add("nag-bubble-fade"), 2800);
    setTimeout(() => bubble.remove(), 3400);
  }

  function scheduleNextNag() {
    if (!nagActive) return;
    const delay = 3500 + Math.random() * 4500;
    nagTimer = setTimeout(() => {
      if (!nagActive) return;
      showNagBubble(nextNagMessage());
      scheduleNextNag();
    }, delay);
  }

  function startNagging() {
    if (nagActive) return;
    nagActive = true;
    scheduleNextNag();
  }

  function stopNagging() {
    nagActive = false;
    if (nagTimer) clearTimeout(nagTimer);
    nagTimer = null;
    nagBubbleContainer.innerHTML = "";
  }

  function errorDetailText(data, fallback) {
    if (Array.isArray(data.detail)) {
      return "קלט לא חוקי (ייתכן שהטקסט ארוך מדי)";
    }
    return data.detail || fallback;
  }

  function showHostScreen() {
    keyCard.classList.add("hidden");
    hostCard.classList.remove("hidden");
  }

  const joinUrl = window.location.origin + "/";
  joinLink.textContent = joinUrl;
  joinLink.href = joinUrl;
  copyLinkBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      copyLinkBtn.textContent = "הועתק!";
    } catch (e) {
      copyLinkBtn.textContent = "לא ניתן להעתיק";
    }
    setTimeout(() => {
      copyLinkBtn.textContent = "העתק קישור";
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
        body: JSON.stringify({ question: question }),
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
        headers: { "X-Host-Key": hostKey },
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
      "לאתחל את המשחק? כל השחקנים והניקוד יימחקו וכולם יצטרכו להצטרף מחדש."
    );
    if (!confirmed) return;
    resetting = true;
    errorMsg.textContent = "";
    try {
      const res = await fetch("/api/game/reset", {
        method: "POST",
        headers: { "X-Host-Key": hostKey },
      });
      if (!res.ok) {
        const data = await res.json();
        errorMsg.textContent = errorDetailText(data, "שגיאה באתחול המשחק");
      }
    } catch (e) {
      errorMsg.textContent = "שגיאת תקשורת עם השרת";
    } finally {
      resetting = false;
      await poll();
    }
  }

  function openPenaltyModal() {
    penaltyStepPlayer.classList.remove("hidden");
    penaltyStepPoints.classList.add("hidden");
    penaltyPlayerList.innerHTML = "";
    if (latestPlayers.length === 0) {
      const p = document.createElement("div");
      p.textContent = "אין שחקנים מחוברים";
      penaltyPlayerList.appendChild(p);
    }
    for (const player of latestPlayers) {
      const btn = document.createElement("button");
      btn.className = "player-pick-btn";
      btn.textContent = player.name + " (" + player.total_score + ")";
      btn.addEventListener("click", () => {
        selectedPenaltyPlayerId = player.player_id;
        penaltySelectedName.textContent = player.name;
        penaltyStepPlayer.classList.add("hidden");
        penaltyStepPoints.classList.remove("hidden");
      });
      penaltyPlayerList.appendChild(btn);
    }
    penaltyModal.classList.remove("hidden");
  }

  function closePenaltyModal() {
    penaltyModal.classList.add("hidden");
    selectedPenaltyPlayerId = null;
  }

  async function applyPenalty(points) {
    if (penalizing || !selectedPenaltyPlayerId) return;
    penalizing = true;
    errorMsg.textContent = "";
    try {
      const res = await fetch("/api/player/penalize", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Host-Key": hostKey },
        body: JSON.stringify({ player_id: selectedPenaltyPlayerId, points: points }),
      });
      if (!res.ok) {
        const data = await res.json();
        errorMsg.textContent = errorDetailText(data, "שגיאה בהורדת ניקוד");
      }
    } catch (e) {
      errorMsg.textContent = "שגיאת תקשורת עם השרת";
    } finally {
      penalizing = false;
      closePenaltyModal();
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
      playersTd.textContent = g.players.join(", ");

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
    if (!hostKey) return;
    try {
      const res = await fetch("/api/state");
      const state = await res.json();

      latestPlayers = state.players || [];

      startView.classList.add("hidden");
      openView.classList.add("hidden");
      closedView.classList.add("hidden");

      statusLine.textContent = "שחקנים מחוברים: " + state.players_joined;

      if (state.status === "waiting") {
        startView.classList.remove("hidden");
        lastRenderedClosedKey = null;
        lastTotalsSignature = null;
        stopNagging();
      } else if (state.status === "open") {
        openView.classList.remove("hidden");
        questionText.textContent = state.question;
        answerCountLine.textContent = "ענו: " + state.answer_count + " מתוך " + state.players_joined;
        const pct = state.players_joined > 0 ? (state.answer_count / state.players_joined) * 100 : 0;
        hostProgressFill.style.width = pct + "%";
        startNagging();
      } else if (state.status === "closed") {
        closedView.classList.remove("hidden");
        closedQuestionText.textContent = state.question;
        stopNagging();

        const closedKey = state.round_id + ":" + state.status;
        if (closedKey !== lastRenderedClosedKey) {
          lastRenderedClosedKey = closedKey;
          renderRoundGroups(state.round_groups || []);
          burstConfetti();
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
      showHostScreen();
      poll();
    } catch (e) {
      keyError.textContent = "שגיאת תקשורת עם השרת";
    }
  }

  keyBtn.addEventListener("click", checkKey);
  keyInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") checkKey();
  });

  startBtn.addEventListener("click", () => startRound(questionInput.value));
  closeBtn.addEventListener("click", closeRound);
  nextRoundBtn.addEventListener("click", () => startRound(nextQuestionInput.value));
  resetBtn.addEventListener("click", resetGame);

  penaltyBtn.addEventListener("click", openPenaltyModal);
  penaltyCancel1.addEventListener("click", closePenaltyModal);
  penaltyCancel2.addEventListener("click", closePenaltyModal);
  penaltyPointsBtns.forEach((btn) => {
    btn.addEventListener("click", () => applyPenalty(parseInt(btn.dataset.points, 10)));
  });

  if (hostKey) {
    showHostScreen();
    poll();
  }

  setInterval(() => {
    if (hostKey) poll();
  }, 1000);
})();
