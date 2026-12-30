"""Builds dist/<tool>.zip for every tool folder. The website serves these files under /downloads/."""
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SKIP = {".venv", "__pycache__", "test", "node_modules", ".env", ".DS_Store", ".login-pending.json"}

(ROOT / "dist").mkdir(exist_ok=True)
for folder in sorted(p for p in ROOT.iterdir() if (p / "README.md").is_file()):
    skill = (folder / "SKILL.md").is_file()
    files = [
        f for f in sorted(folder.rglob("*"))
        if f.is_file() and not SKIP & set(f.relative_to(ROOT).parts)
        and not (skill and f == folder / "README.md")
    ]
    out = ROOT / "dist" / f"{folder.name}.zip"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for f in files:
            info = zipfile.ZipInfo(f.relative_to(ROOT).as_posix(), (2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.create_system = 3
            info.external_attr = 0o644 << 16
            z.writestr(info, f.read_bytes())
    print(out.relative_to(ROOT).as_posix(), len(files), "files", round(out.stat().st_size / 1024), "KB")
