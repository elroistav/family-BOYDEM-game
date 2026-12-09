(function (window) {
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

  function pickIndex(pool, lastIdx) {
    if (pool.length <= 1) return 0;
    let idx;
    do {
      idx = Math.floor(Math.random() * pool.length);
    } while (idx === lastIdx);
    return idx;
  }

  function createEngine(container, options) {
    const opts = options || {};
    const includeAllAnswered = !!opts.includeAllAnswered;
    const getPlayers = opts.getPlayers || function () { return []; };
    const topRange = opts.topRange || [18, 72];
    const leftRange = opts.leftRange || [18, 82];

    let active = false;
    let timer = null;
    let lastGenericIdx = -1;
    let lastStragglerIdx = -1;
    let lastAllAnsweredIdx = -1;

    function nextMessage() {
      const players = getPlayers();
      const total = players.length;
      const unanswered = players.filter((p) => !p.answered);

      if (includeAllAnswered && total > 0 && unanswered.length === 0) {
        lastAllAnsweredIdx = pickIndex(ALL_ANSWERED_NAGS, lastAllAnsweredIdx);
        return ALL_ANSWERED_NAGS[lastAllAnsweredIdx];
      }
      if (unanswered.length > 0 && unanswered.length <= 2 && unanswered.length < total) {
        lastStragglerIdx = pickIndex(STRAGGLER_NAGS, lastStragglerIdx);
        const target = unanswered[Math.floor(Math.random() * unanswered.length)];
        return STRAGGLER_NAGS[lastStragglerIdx](target.name);
      }
      lastGenericIdx = pickIndex(GENERIC_NAGS, lastGenericIdx);
      return GENERIC_NAGS[lastGenericIdx];
    }

    function showBubble(text) {
      const bubble = document.createElement("div");
      bubble.className = "nag-bubble";
      bubble.textContent = text;
      bubble.style.left = (leftRange[0] + Math.random() * (leftRange[1] - leftRange[0])) + "%";
      bubble.style.top = (topRange[0] + Math.random() * (topRange[1] - topRange[0])) + "%";
      bubble.style.transform = "translate(-50%, -50%)";
      container.appendChild(bubble);
      setTimeout(() => bubble.classList.add("nag-bubble-fade"), 2800);
      setTimeout(() => bubble.remove(), 3400);
    }

    function scheduleNext() {
      if (!active) return;
      const delay = 3500 + Math.random() * 4500;
      timer = setTimeout(() => {
        if (!active) return;
        showBubble(nextMessage());
        scheduleNext();
      }, delay);
    }

    function start() {
      if (active) return;
      active = true;
      scheduleNext();
    }

    function stop() {
      active = false;
      if (timer) clearTimeout(timer);
      timer = null;
      container.innerHTML = "";
    }

    return { start, stop };
  }

  window.NagBubbles = { createEngine };
})(window);
