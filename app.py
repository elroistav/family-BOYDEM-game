import os
import secrets
import unicodedata
from typing import Optional

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

HOST_KEY = os.environ.get("HOST_KEY", "changeme")

app = FastAPI()
app.mount("/static", StaticFiles(directory="static"), name="static")

# --- in-memory game state, one independent room per game instance ---
rooms: dict[str, dict] = {}

ROOM_CODE_LEN = 4


def make_room_state() -> dict:
    return {
        "players": {},         # player_id -> name
        "total_scores": {},    # player_id -> cumulative score
        "game": {
            "status": "waiting",   # waiting | open | closed
            "round_id": 0,
            "question": None,
            "answers": {},             # player_id -> text (current round only)
            "round_points": {},        # player_id -> points currently credited for this round
            "round_groups": [],        # cached merged-answer groups for display (derived, set on close)
            "round_group_members": {}, # group_id -> [player_id, ...], mutable via host corrections
            "next_group_id": 1,
        },
    }


def generate_room_code() -> str:
    while True:
        code = "".join(secrets.choice("0123456789") for _ in range(ROOM_CODE_LEN))
        if code not in rooms:
            return code


def get_room(room_code: str) -> dict:
    room = rooms.get(room_code)
    if room is None:
        raise HTTPException(status_code=404, detail="קוד מופע לא נמצא")
    return room


def require_host(x_host_key: Optional[str]):
    if not x_host_key or x_host_key != HOST_KEY:
        raise HTTPException(status_code=401, detail="מפתח מנחה שגוי")


def build_state(room: dict, player_id: Optional[str]):
    players = room["players"]
    total_scores = room["total_scores"]
    game = room["game"]
    state = {
        "status": game["status"],
        "round_id": game["round_id"],
        "question": game["question"],
        "answer_count": len(game["answers"]),
        "players_joined": len(players),
        "answered": bool(player_id) and player_id in game["answers"],
        "known_player": (not player_id) or (player_id in players),
        "players": sorted(
            ({"player_id": pid, "name": name, "total_score": total_scores.get(pid, 0),
              "answered": pid in game["answers"]}
             for pid, name in players.items()),
            key=lambda p: p["name"],
        ),
        "round_groups": None,
        "totals": None,
    }
    if game["status"] == "closed":
        state["round_groups"] = game["round_groups"]

        totals = [
            {"player_id": pid, "name": name, "total_score": total_scores.get(pid, 0)}
            for pid, name in players.items()
        ]
        totals.sort(key=lambda t: (-t["total_score"], t["name"]))
        state["totals"] = totals
    return state


def normalize_answer_text(s: str) -> str:
    s = unicodedata.normalize("NFC", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")  # strip niqqud
    s = s.replace("-", " ").replace("׳", "").replace("״", "").replace('"', "").replace("'", "")
    return " ".join(s.split()).casefold()


def damerau_levenshtein(a: str, b: str) -> int:
    la, lb = len(a), len(b)
    d = [[0] * (lb + 1) for _ in range(la + 1)]
    for i in range(la + 1):
        d[i][0] = i
    for j in range(lb + 1):
        d[0][j] = j
    for i in range(1, la + 1):
        for j in range(1, lb + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            d[i][j] = min(
                d[i - 1][j] + 1,
                d[i][j - 1] + 1,
                d[i - 1][j - 1] + cost,
            )
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                d[i][j] = min(d[i][j], d[i - 2][j - 2] + 1)
    return d[la][lb]


FUZZY_MATCH_MIN_RATIO = 0.72
CONTAINMENT_MAX_EXTRA_WORDS = 2


def words_contained(a_norm: str, b_norm: str) -> bool:
    """True if one answer's words appear contiguously inside the other's,
    e.g. "הרב עודד" vs "עודד" - same answer with an extra title/descriptor word."""
    a_words, b_words = a_norm.split(), b_norm.split()
    shorter, longer = (a_words, b_words) if len(a_words) <= len(b_words) else (b_words, a_words)
    if not shorter or len(longer) - len(shorter) > CONTAINMENT_MAX_EXTRA_WORDS:
        return False
    n = len(shorter)
    return any(longer[i:i + n] == shorter for i in range(len(longer) - n + 1))


def texts_fuzzy_match(a: str, b: str) -> bool:
    a_norm = normalize_answer_text(a)
    b_norm = normalize_answer_text(b)
    if a_norm == b_norm:
        return True
    if not a_norm or not b_norm:
        return False
    if words_contained(a_norm, b_norm):
        return True
    dist = damerau_levenshtein(a_norm, b_norm)
    ratio = 1 - dist / max(len(a_norm), len(b_norm))
    return ratio >= FUZZY_MATCH_MIN_RATIO


NAME_MAX_LEN = 30
QUESTION_MAX_LEN = 200
ANSWER_MAX_LEN = 100


class RoomBody(BaseModel):
    room_code: str


class JoinBody(BaseModel):
    room_code: str
    name: str = Field(max_length=NAME_MAX_LEN)


class RoundStartBody(BaseModel):
    room_code: str
    question: str = Field(max_length=QUESTION_MAX_LEN)


class AnswerBody(BaseModel):
    room_code: str
    player_id: str
    round_id: int
    text: str = Field(max_length=ANSWER_MAX_LEN)


@app.get("/")
async def player_page():
    return FileResponse("static/index.html")


@app.get("/host")
async def host_page():
    return FileResponse("static/host.html")


@app.post("/api/host/check")
async def host_check(x_host_key: Optional[str] = Header(default=None)):
    require_host(x_host_key)
    return {"ok": True}


@app.post("/api/room/create")
async def room_create(x_host_key: Optional[str] = Header(default=None)):
    require_host(x_host_key)
    code = generate_room_code()
    rooms[code] = make_room_state()
    return {"room_code": code}


@app.post("/api/room/resume")
async def room_resume(body: RoomBody, x_host_key: Optional[str] = Header(default=None)):
    require_host(x_host_key)
    get_room(body.room_code)
    return {"room_code": body.room_code}


@app.post("/api/join")
async def join(body: JoinBody):
    room = get_room(body.room_code)
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="שם לא יכול להיות ריק")
    player_id = secrets.token_hex(8)
    room["players"][player_id] = name
    room["total_scores"].setdefault(player_id, 0)
    return {"player_id": player_id}


@app.get("/api/state")
async def get_state(room_code: str, player_id: Optional[str] = None):
    room = get_room(room_code)
    return build_state(room, player_id)


@app.post("/api/round/start")
async def round_start(body: RoundStartBody, x_host_key: Optional[str] = Header(default=None)):
    require_host(x_host_key)
    room = get_room(body.room_code)
    game = room["game"]
    question = body.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="שאלה לא יכולה להיות ריקה")
    game["round_id"] += 1
    game["question"] = question
    game["status"] = "open"
    game["answers"] = {}
    game["round_points"] = {}
    game["round_groups"] = []
    game["round_group_members"] = {}
    return build_state(room, None)


@app.post("/api/answer")
async def answer(body: AnswerBody):
    room = get_room(body.room_code)
    game = room["game"]
    if body.player_id not in room["players"]:
        raise HTTPException(status_code=400, detail="שחקן לא מזוהה")
    if game["status"] != "open" or body.round_id != game["round_id"]:
        raise HTTPException(status_code=409, detail="הסבב אינו פתוח")
    if body.player_id in game["answers"]:
        raise HTTPException(status_code=409, detail="כבר נשלחה תשובה בסבב הזה")
    if not body.text.strip():
        raise HTTPException(status_code=400, detail="תשובה לא יכולה להיות ריקה")
    game["answers"][body.player_id] = body.text
    return build_state(room, body.player_id)


POINTS_BY_MATCH_COUNT = {1: 100, 2: 80, 3: 70, 4: 60}


def points_for_match_count(count: int) -> int:
    return POINTS_BY_MATCH_COUNT.get(count, 50)


def new_group_id(room: dict) -> str:
    gid = str(room["game"]["next_group_id"])
    room["game"]["next_group_id"] += 1
    return gid


def recompute_group_points(room: dict, group_id: str):
    game = room["game"]
    total_scores = room["total_scores"]
    pids = game["round_group_members"].get(group_id, [])
    if not pids:
        return
    points = points_for_match_count(len(pids))
    for pid in pids:
        old = game["round_points"].get(pid, 0)
        if old != points:
            total_scores[pid] = total_scores.get(pid, 0) - old + points
            game["round_points"][pid] = points


def rebuild_round_groups(room: dict):
    game = room["game"]
    players = room["players"]
    answers = game["answers"]
    round_groups = []
    for group_id, pids in game["round_group_members"].items():
        if not pids:
            continue
        group_texts = sorted({answers[pid] for pid in pids if pid in answers})
        round_groups.append({
            "group_id": group_id,
            "text": " / ".join(group_texts),
            "round_points": points_for_match_count(len(pids)),
            "players": [{"player_id": pid, "name": players.get(pid, "?")} for pid in pids],
        })
    round_groups.sort(key=lambda g: (-g["round_points"], g["text"]))
    game["round_groups"] = round_groups


@app.post("/api/round/close")
async def round_close(body: RoomBody, x_host_key: Optional[str] = Header(default=None)):
    require_host(x_host_key)
    room = get_room(body.room_code)
    game = room["game"]
    total_scores = room["total_scores"]
    if game["status"] == "open":
        answers = game["answers"]
        unique_texts = sorted(set(answers.values()))

        parent = {text: text for text in unique_texts}

        def find(x: str) -> str:
            while parent[x] != x:
                x = parent[x]
            return x

        def union(x: str, y: str):
            rx, ry = find(x), find(y)
            if rx != ry:
                parent[rx] = ry

        for i in range(len(unique_texts)):
            for j in range(i + 1, len(unique_texts)):
                if texts_fuzzy_match(unique_texts[i], unique_texts[j]):
                    union(unique_texts[i], unique_texts[j])

        pids_by_root: dict[str, list[str]] = {}
        for pid, text in answers.items():
            root = find(text)
            pids_by_root.setdefault(root, []).append(pid)

        round_points = {}
        round_group_members = {}
        for pids in pids_by_root.values():
            points = points_for_match_count(len(pids))
            group_id = new_group_id(room)
            round_group_members[group_id] = list(pids)
            for pid in pids:
                round_points[pid] = points
                total_scores[pid] = total_scores.get(pid, 0) + points

        game["round_points"] = round_points
        game["round_group_members"] = round_group_members
        rebuild_round_groups(room)
        game["status"] = "closed"
    return build_state(room, None)


class DisqualifyBody(BaseModel):
    room_code: str
    player_id: str


@app.post("/api/round/disqualify")
async def disqualify_answer(body: DisqualifyBody, x_host_key: Optional[str] = Header(default=None)):
    require_host(x_host_key)
    room = get_room(body.room_code)
    game = room["game"]
    total_scores = room["total_scores"]
    if game["status"] != "closed":
        raise HTTPException(status_code=409, detail="אפשר לפסול תשובה רק אחרי סגירת הסבב")
    pid = body.player_id
    group_id = next(
        (gid for gid, pids in game["round_group_members"].items() if pid in pids),
        None,
    )
    if group_id is None:
        raise HTTPException(status_code=400, detail="לא נמצאה תשובה לשחקן הזה בסבב הנוכחי")

    total_scores[pid] = total_scores.get(pid, 0) - game["round_points"].get(pid, 0)
    game["round_points"][pid] = 0
    game["round_group_members"][group_id].remove(pid)
    if game["round_group_members"][group_id]:
        recompute_group_points(room, group_id)
    else:
        del game["round_group_members"][group_id]
    rebuild_round_groups(room)
    return build_state(room, None)


class SplitGroupBody(BaseModel):
    room_code: str
    group_id: str


@app.post("/api/round/split-group")
async def split_group(body: SplitGroupBody, x_host_key: Optional[str] = Header(default=None)):
    require_host(x_host_key)
    room = get_room(body.room_code)
    game = room["game"]
    pids = game["round_group_members"].get(body.group_id)
    if not pids or len(pids) < 2:
        raise HTTPException(status_code=400, detail="הקבוצה לא נמצאה או שאין מה לפצל")

    del game["round_group_members"][body.group_id]
    for pid in pids:
        new_gid = new_group_id(room)
        game["round_group_members"][new_gid] = [pid]
        recompute_group_points(room, new_gid)
    rebuild_round_groups(room)
    return build_state(room, None)


@app.post("/api/game/reset")
async def game_reset(body: RoomBody, x_host_key: Optional[str] = Header(default=None)):
    require_host(x_host_key)
    room = get_room(body.room_code)
    game = room["game"]
    room["players"].clear()
    room["total_scores"].clear()
    game["status"] = "waiting"
    game["round_id"] = 0
    game["question"] = None
    game["answers"] = {}
    game["round_points"] = {}
    game["round_groups"] = []
    game["round_group_members"] = {}
    return build_state(room, None)


class AdjustScoreBody(BaseModel):
    room_code: str
    player_id: str
    delta: int


ALLOWED_SCORE_DELTAS = {d for d in range(-100, 101, 10) if d != 0}


@app.post("/api/player/adjust-score")
async def adjust_score(body: AdjustScoreBody, x_host_key: Optional[str] = Header(default=None)):
    require_host(x_host_key)
    room = get_room(body.room_code)
    if body.player_id not in room["players"]:
        raise HTTPException(status_code=400, detail="שחקן לא נמצא")
    if body.delta not in ALLOWED_SCORE_DELTAS:
        raise HTTPException(status_code=400, detail="שינוי ניקוד לא חוקי")
    total_scores = room["total_scores"]
    total_scores[body.player_id] = max(0, total_scores.get(body.player_id, 0) + body.delta)
    return build_state(room, None)
