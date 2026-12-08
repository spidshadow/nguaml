"""Mỗi ngày: viết prompt ảnh riêng cho quote của ngày đó, rồi nhờ Gemini vẽ Ngựa ml.

Luồng: quote + hành động -> (model chữ) viết prompt tiếng Anh chi tiết -> (model ảnh + ảnh tham chiếu) -> JPEG 800px.
Mọi bước đều có thể lỗi mà không làm hỏng bản tin: không có ảnh thì app hiện hình tạm, prompt vẫn được lưu để dùng tay.
"""
import io
import sys
from pathlib import Path

import gemini_client

SIZE = 800


def log(msg):
    print(f"[image] {msg}", file=sys.stderr)


def write_prompt(quote, cfg_image, today_str):
    """Trả về dict {prompt (English, dùng để vẽ), mo_ta (tiếng Việt, hiển thị trong app)}."""
    notes = cfg_image.get("character_notes", "").strip() or "(không có ghi chú thêm, dựa hoàn toàn vào ảnh tham chiếu)"
    brief = f"""Bạn là art director viết brief ảnh cho một model tạo ảnh. Nhân vật là "Ngựa ml", một chú ngựa bông. Ảnh tham chiếu đính kèm là nhân vật chuẩn.

Quote hôm nay ({today_str}): "{quote['text']}"
Gợi ý hành động ban đầu: {quote['action']}
Phong cách chung: {cfg_image.get('style', '2D cute chibi sticker')}
Ghi chú về nhân vật: {notes}

Hãy viết MỘT prompt tiếng Anh (80-140 từ) để vẽ đúng khoảnh khắc của quote này. Prompt phải có:
1. Câu mở đầu bắt buộc: "Keep the character exactly as in the reference image: same body shape, fur color, ears, mane, eyes and accessories."
2. Hành động và tư thế cụ thể, biểu cảm khuôn mặt (ngố, dễ thương), 1-2 đạo cụ phù hợp với quote.
3. Bối cảnh đơn giản, bảng màu pastel, bố cục vuông 1:1, nhân vật ở giữa, chừa khoảng trống phía trên.
4. Câu kết bắt buộc: "No text, no letters, no logos, no watermark."
Không dùng tên nhân vật hay thương hiệu có bản quyền. Nội dung phù hợp mọi lứa tuổi.

Chỉ trả về JSON: {{"prompt":"...","mo_ta":"một câu tiếng Việt mô tả cảnh trong ảnh, tối đa 20 từ"}}"""
    data, _ = gemini_client.generate_json(brief, temperature=0.8)
    prompt = data["prompt"].strip()
    if "No text" not in prompt:
        prompt += " No text, no letters, no logos, no watermark."
    return {"prompt": prompt, "mo_ta": data.get("mo_ta", "").strip()}


def _to_square_jpeg(raw: bytes) -> bytes:
    from PIL import Image

    im = Image.open(io.BytesIO(raw)).convert("RGB")
    w, h = im.size
    side = min(w, h)
    im = im.crop(((w - side) // 2, (h - side) // 2, (w + side) // 2, (h + side) // 2)).resize((SIZE, SIZE))
    out = io.BytesIO()
    im.save(out, "JPEG", quality=85, optimize=True)
    return out.getvalue()


def render(prompt, reference_path, out_path: Path):
    """Vẽ ảnh và lưu JPEG vuông. Trả về True nếu thành công."""
    ref = Path(reference_path).read_bytes() if reference_path and Path(reference_path).exists() else None
    if ref is None:
        log("chưa có ảnh tham chiếu, bỏ qua bước vẽ (prompt vẫn được lưu)")
        return False
    raw = gemini_client.generate_image(prompt, ref)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(_to_square_jpeg(raw))
    return True
