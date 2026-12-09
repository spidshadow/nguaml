"""Gọi Gemini qua REST. Không cần SDK, chỉ cần `requests`.

Tên model đọc từ biến môi trường vì tên model đổi theo thời gian:
  GEMINI_MODEL        model chữ (tin tức, joke, viết prompt ảnh)
  GEMINI_IMAGE_MODEL  model tạo ảnh
Nếu gặp lỗi 404 thì vào https://ai.google.dev/gemini-api/docs/models chọn đúng tên model.
"""
import base64
import json
import os
import re
import time

import requests

API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
DEFAULT_MODEL = "gemini-3.5-flash-lite"
DEFAULT_IMAGE_MODEL = "gemini-3.1-flash-image"
# Nếu model bị Google gỡ (lỗi 404), tự thử lần lượt các model dự phòng này
FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.8-flash"]
FALLBACK_IMAGE_MODELS = ["gemini-3.1-flash-image", "gemini-3-pro-image"]


_last_call = 0.0


def _throttle():
    """Gói miễn phí chỉ cho ~5 lượt/phút với một số model, nên giãn cách mọi lần gọi."""
    global _last_call
    gap = float(os.environ.get("GEMINI_MIN_INTERVAL") or 13)
    wait = _last_call + gap - time.time()
    if wait > 0:
        time.sleep(wait)
    _last_call = time.time()


def _candidates(first: str, fallbacks: list) -> list:
    return [first] + [m for m in fallbacks if m != first]


_bad_models = set()  # model đã treo/hết lượt/lỗi trong lần chạy này: các lần gọi sau cho xuống cuối hàng
_blocked = {}  # loại cuộc gọi ("search"/"plain") đã bị 429 ở mọi model trong lần chạy này


def _post_with_fallback(models: list, body: dict, timeout: int):
    kind = "search" if body.get("tools") else "plain"
    if kind in _blocked:  # đã thử hết model rồi, không đốt thêm thời gian
        raise RuntimeError(_blocked[kind])
    last = None
    started = time.time()
    models = [m for m in models if m not in _bad_models] + [m for m in models if m in _bad_models]
    for m in models:
        if last is not None and time.time() - started > 240:  # tránh chạy quá giới hạn 10 phút của workflow
            break
        try:
            return _post(m, body, timeout)
        except RuntimeError as e:
            last = e
            msg = str(e)
            _bad_models.add(m)
            if not msg.startswith(("Gemini 404", "Gemini 429", "Gemini timeout", "Gemini 5")):
                raise
            why = next((v for k, v in (("Gemini 404", "404"), ("Gemini 429", "429 hết lượt"),
                                       ("Gemini timeout", "quá thời gian chờ")) if msg.startswith(k)), "lỗi máy chủ")
            print(f"[gemini] model {m} không dùng được ({why}), thử model khác", flush=True)
    if str(last).startswith("Gemini 429"):
        _blocked[kind] = str(last)
        print(f"[gemini] mọi model đều 429 với loại gọi '{kind}', bỏ qua loại này đến hết lần chạy", flush=True)
    raise last


def _extract_json(text: str):
    """Lấy JSON đầu tiên trong câu trả lời (model hay bọc ```json)."""
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.S)
    start = min([i for i in (text.find("{"), text.find("[")) if i != -1], default=-1)
    if start == -1:
        raise ValueError("Không thấy JSON trong câu trả lời")
    end = max(text.rfind("}"), text.rfind("]"))
    return json.loads(text[start : end + 1])


def _post(model: str, body: dict, timeout: int):
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        raise RuntimeError("Thiếu GEMINI_API_KEY")
    for attempt in range(3):
        _throttle()
        try:
            r = requests.post(
                f"{API_BASE}/{model}:generateContent",
                headers={"x-goog-api-key": key, "Content-Type": "application/json"},
                json=body,
                timeout=timeout,
            )
        except (requests.exceptions.Timeout, requests.exceptions.ConnectionError) as e:
            raise RuntimeError(f"Gemini timeout ({model}): {type(e).__name__}") from e
        if r.status_code == 503 and attempt < 2:
            time.sleep(10)  # quá tải tạm thời: chờ rồi thử lại
            continue
        break  # 429 thì đổi model luôn, thử lại cùng model không giúp ích
    if r.status_code != 200:
        raise RuntimeError(f"Gemini {r.status_code} ({model}): {r.text[:300]}")
    return r.json()


def generate(prompt: str, *, grounded: bool = False, temperature: float = 0.9, timeout: int = 75):
    """Trả về (text, sources). sources là list {title, url} khi grounded=True."""
    model = os.environ.get("GEMINI_MODEL") or DEFAULT_MODEL
    body = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": temperature},
    }
    if grounded:
        body["tools"] = [{"google_search": {}}]
    data = _post_with_fallback(_candidates(model, FALLBACK_MODELS), body, timeout)
    cand = (data.get("candidates") or [{}])[0]
    text = "".join(p.get("text", "") for p in cand.get("content", {}).get("parts", []))
    sources = []
    for ch in cand.get("groundingMetadata", {}).get("groundingChunks", []):
        web = ch.get("web") or {}
        if web.get("uri"):
            sources.append({"title": web.get("title", ""), "url": web["uri"]})
    return text, sources


def generate_json(prompt: str, **kw):
    text, sources = generate(prompt, **kw)
    return _extract_json(text), sources


def generate_image(prompt: str, reference_png: bytes | None = None, *, timeout: int = 150) -> bytes:
    """Tạo ảnh, trả về bytes (PNG/JPEG). reference_png là ảnh nhân vật để giữ đúng hình dáng."""
    model = os.environ.get("GEMINI_IMAGE_MODEL") or DEFAULT_IMAGE_MODEL
    parts = []
    if reference_png:
        parts.append({"inlineData": {"mimeType": "image/png", "data": base64.b64encode(reference_png).decode()}})
    parts.append({"text": prompt})
    body = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"responseModalities": ["IMAGE", "TEXT"]},
    }
    data = _post_with_fallback(_candidates(model, FALLBACK_IMAGE_MODELS), body, timeout)
    for cand in data.get("candidates", []):
        for p in cand.get("content", {}).get("parts", []):
            blob = p.get("inlineData") or p.get("inline_data")
            if blob and blob.get("data"):
                return base64.b64decode(blob["data"])
    reason = (data.get("candidates") or [{}])[0].get("finishReason", "không rõ")
    raise RuntimeError(f"Model không trả về ảnh (finishReason: {reason})")
