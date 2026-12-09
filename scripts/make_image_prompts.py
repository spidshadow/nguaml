"""Sinh file prompts/image-prompts.md: mỗi quote một prompt để dán vào Gemini (app, miễn phí).

Cách dùng: python scripts/make_image_prompts.py
Sau đó mở Gemini, đính kèm ảnh tham chiếu Ngựa ml (character sheet), dán từng prompt,
lưu ảnh thành docs/img/quote-01.png, quote-02.png... (đúng số id trong data/quotes.json).
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHARACTER = (
    "Ngựa ml: chú ngựa bông béo tròn màu nâu cam, mõm to màu nâu đậm với hai lỗ mũi, "
    "đôi mắt trắng to tròn ngơ ngác nhìn lên, bờm nâu đậm xù, "
    "yên nâu có số 10, bốn móng đen."
)
STYLE = (
    "Giữ NGUYÊN nhân vật như ảnh tham chiếu ({character}) "
    "Số 10 trên yên phải đứng thẳng, các chữ số xếp theo chiều dọc song song với bốn chân ngựa (không xoay ngang, không xoay nghiêng). "
    "Miệng bình thường, không chảy nước miếng (chỉ thỉnh thoảng một vài ảnh mới có). "
    "Phong cách {style}, nền pastel đơn giản một màu, bố cục vuông 1:1, nhân vật ở giữa, "
    "chừa khoảng trống phía trên. KHÔNG vẽ chữ nào khác, logo hay watermark, không có sàn gỗ hay nền ảnh thật."
)


MINI = (
    "Ngựa ml mini: phiên bản nhỏ xíu của Ngựa ml, cao khoảng một phần ba, cùng màu lông nâu cam, mõm nâu đậm, "
    "mắt trắng to ngơ ngác, bờm nâu, bốn móng đen, đeo dây cương nâu mảnh trên mặt và yên nhỏ có số 10, "
    "có thể có một ngôi sao nhỏ treo ở dây."
)
STYLE_PAIR = (
    "Cả HAI nhân vật cùng xuất hiện trong ảnh. Giữ NGUYÊN cả hai như ảnh tham chiếu ({character}) và ({mini}) "
    "Ngựa ml mini luôn nhỏ hơn rõ rệt so với Ngựa ml. Mỗi con đúng 4 chân, không thừa không thiếu. "
    "Số 10 trên yên mỗi con phải đứng thẳng, các chữ số xếp theo chiều dọc song song với bốn chân (không xoay ngang, không bị ngược). "
    "Mỗi con chỉ có một yên. Miệng bình thường, không chảy nước miếng. "
    "Phong cách {style}, nền pastel đơn giản một màu, bố cục vuông 1:1, hai nhân vật ở giữa, chừa khoảng trống phía trên. "
    "KHÔNG vẽ chữ nào khác ngoài chữ có trong mô tả, logo hay watermark, không có sàn gỗ hay nền ảnh thật."
)


def main(style="2D cute sticker/chibi, nét viền mềm, tô màu phẳng"):
    quotes = json.loads((ROOT / "data/quotes.json").read_text(encoding="utf-8"))
    lines = ["# Prompt ảnh quote Ngựa ml\n", f"Phong cách chung: {style}\n",
             "Cách dùng: mở một cuộc trò chuyện Gemini mới, đính kèm ảnh Ngựa ml (nền sạch), dán lần lượt từng prompt, lưu ảnh đúng tên file ghi ở tiêu đề.\n"]
    for q in quotes:
        lines.append(f"## quote-{q['id']:02d}.png\n")
        lines.append(f"Quote: {q['text']}\n")
        if q.get("mini"):
            body = (f"Hai nhân vật Ngựa ml và Ngựa ml mini cùng xuất hiện: Ngựa ml đang {q['action']}. "
                    f"Biểu cảm ngố, đáng yêu. {STYLE_PAIR.format(character=CHARACTER, mini=MINI, style=style)}")
        else:
            body = f"Ngựa ml đang {q['action']}. Biểu cảm ngố, đáng yêu. {STYLE.format(character=CHARACTER, style=style)}"
        lines.append(f"Prompt: {body}\n")
    out = ROOT / "prompts/image-prompts.md"
    out.write_text("\n".join(lines), encoding="utf-8")
    print(f"Đã ghi {out} ({len(quotes)} prompt)")


if __name__ == "__main__":
    main()
