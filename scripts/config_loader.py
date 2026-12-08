"""Đọc cấu hình: lấy mặc định trong scripts/config.defaults.json rồi chồng config.json của người dùng lên.

Nhờ vậy khi cập nhật bản mới, config.json cũ của bạn vẫn chạy được (mục nào thiếu thì dùng mặc định),
và bạn không phải sửa lại file này.
"""
import json
from pathlib import Path


def _merge(base, over):
    out = dict(base)
    for k, v in over.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out


def load_config(root):
    root = Path(root)
    base = json.loads((root / "scripts/config.defaults.json").read_text(encoding="utf-8"))
    user = root / "config.json"
    if not user.exists():
        return base
    return _merge(base, json.loads(user.read_text(encoding="utf-8-sig")))
