"""Verdict audio, coach scoring (tap + voice), near-duplicate clustering."""
from app.ml import registry
from app.ml.mockdata import AUDIO_PREFIX
from app.pipeline import cluster, coach, speech

from .conftest import login, run_text

OFFER = ("Padma Overseas Ltd. RL-D0142. সৌদি আরব ইলেকট্রিশিয়ান। মোট খরচ ৯,৫০,০০০ টাকা। "
         "আজকেই টাকা দিন, সিট সীমিত। WhatsApp 01712-345678")


def test_verdict_audio_is_built_from_fixed_sentences(client):
    d = run_text(client, OFFER)
    lines = speech.sentences(d["evidence"], "bn")
    assert lines[0].startswith("উচ্চ ঝুঁকির লক্ষণ") and lines[-1] == speech.CLOSING["bn"]
    assert not any("9,50,000" in s or "৯,৫০,০০০" in s or "Padma" in s for s in lines)  # no values from the offer
    r = client.get(f"/v1/checks/{d['id']}/audio?lang=bn")
    assert r.status_code == 200 and r.headers["content-type"] in ("audio/mpeg", "audio/wav")
    assert len(r.content) > 500


def test_audio_is_all_or_nothing_when_a_clip_is_missing(client, monkeypatch):
    d = run_text(client, OFFER + " visit visa")
    tts = registry.tts()
    monkeypatch.setattr(type(tts), "can_synthesize", False)
    real = type(tts).cached

    def only_some(self, text, lang):  # pretend the cache lacks every signal sentence
        return real(self, text, lang) if text in speech.VERDICT["high_risk"].values() else None

    monkeypatch.setattr(type(tts), "cached", only_some)
    r = client.get(f"/v1/checks/{d['id']}/audio?lang=bn")
    assert r.status_code == 409
    body = r.json()
    assert body["detail"] == "audio_clip_missing" and body["message"]["bn"] and body["missingClips"] >= 1


def test_audio_deleted_with_my_data(client):
    d = run_text(client, OFFER)
    assert client.get(f"/v1/checks/{d['id']}/audio").status_code == 200
    from app.config import settings

    assert list((settings.audio_dir / "checks").glob(f"{d['id']}-*"))
    client.delete(f"/v1/checks/{d['id']}", headers={"X-Delete-Token": d["deleteToken"]})
    assert not list((settings.audio_dir / "checks").glob(f"{d['id']}-*"))


def test_coach_answer_by_choice(client):
    r = client.post("/v1/coach/trades/electrician/questions/el-01/answer", data={"choice": "0"}).json()
    assert r["correct"] is True and r["chosen"] == 0 and r["understood"]
    r = client.post("/v1/coach/trades/electrician/questions/el-01/answer", data={"choice": "2"}).json()
    assert r["correct"] is False


def test_coach_answer_by_voice(client):
    said = AUDIO_PREFIX + "বিদ্যুৎ বন্ধ করে নিশ্চিত হবেন যে লাইন বন্ধ".encode()
    r = client.post("/v1/coach/trades/electrician/questions/el-01/answer",
                    files={"file": ("a.webm", said, "audio/webm")}).json()
    assert r["transcript"] and r["chosen"] == 0 and r["correct"] is True and r["matchedBy"] == "text"
    r = client.post("/v1/coach/trades/electrician/questions/el-01/answer",
                    files={"file": ("a.webm", AUDIO_PREFIX + "দুই".encode(), "audio/webm")}).json()
    assert r["chosen"] == 1 and r["matchedBy"] == "ordinal"
    r = client.post("/v1/coach/trades/electrician/questions/el-01/answer",
                    files={"file": ("a.webm", AUDIO_PREFIX + "আমি জানি না".encode(), "audio/webm")}).json()
    assert r["understood"] is False and r["correct"] is None  # never a guess


def test_coach_rejects_non_audio(client):
    r = client.post("/v1/coach/trades/electrician/questions/el-01/answer",
                    files={"file": ("x.exe", b"MZ\x90\x00", "application/octet-stream")})
    assert r.status_code == 415


def test_question_audio(client):
    r = client.get("/v1/coach/trades/electrician/questions/el-01/audio?lang=bn")
    assert r.status_code == 200 and len(r.content) > 500


def test_match_needs_a_clear_winner():
    opts = ["বিদ্যুৎ বন্ধ করে নিশ্চিত হবেন", "শুধু গ্লাভস পরবেন", "তাড়াতাড়ি কাজ সারবেন"]
    assert coach.match("গ্লাভস পরবেন", opts)[0] == 1
    assert coach.match("", opts)[0] is None


def test_near_duplicate_text_clusters():
    a = "সৌদি আরবে ইলেকট্রিশিয়ান লাগবে। বেতন ১৫০০ রিয়াল। আজকেই যোগাযোগ করুন [ফোন/phone ••78]"
    b = "সৌদি আরবে ইলেকট্রিশিয়ান লাগবে। বেতন ১৬০০ রিয়াল। আজকেই যোগাযোগ করুন [ফোন/phone ••12]"
    c = "Malaysia factory worker, salary 1500 ringgit, free food and housing."
    g, links = cluster.groups([cluster.Item("a", text=a), cluster.Item("b", text=b), cluster.Item("c", text=c)])
    assert g["a"] == g["b"] != g["c"] and links["char_ngram"] == 1
    v = [1.0, 0.0]
    g, links = cluster.groups([cluster.Item("x", embedding=v, model="m"), cluster.Item("y", embedding=v, model="m"),
                               cluster.Item("z", embedding=v, model="other")])
    assert g["x"] == g["y"] != g["z"] and links["embedding"] == 1


def test_network_links_ads_by_phone_and_text(client):
    run_text(client, OFFER)
    run_text(client, OFFER.replace("Padma Overseas Ltd. RL-D0142.", "Sonali Manpower."))
    login(client, "officer")
    net = client.get("/v1/staff/network?days=7").json()
    assert "textLinks" in net and net["thresholds"]["embeddingCosineMin"] > 0
    kinds = {n["kind"] for n in net["nodes"]}
    assert "phone" in kinds
    client.cookies.clear()
