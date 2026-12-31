"""Validate the actual WXT archive before handing it to the release job."""
import json
import re
import zipfile
from pathlib import Path

version = json.loads(Path("package.json").read_text(encoding="utf-8"))["version"]
if not re.fullmatch(r"[0-9]+(?:\.[0-9]+){1,3}", version):
    raise SystemExit("Expected a numeric Chrome extension version")

archive = Path(".output") / f"Auto-2FA-{version}.zip"
with zipfile.ZipFile(archive) as package:
    files = package.namelist()
    if len(files) != len(set(files)) or package.testzip() is not None:
        raise SystemExit("Corrupt or duplicate entries in ZIP")

    manifest = json.loads(package.read("manifest.json"))
    expected = {
        "manifest_version": 3,
        "version": version,
        "default_locale": "en",
        "background": {"service_worker": "background.js"},
        "options_ui": {"page": "options.html", "open_in_tab": True},
        "permissions": ["activeTab", "scripting"],
        "optional_host_permissions": ["https://*/*"],
    }
    for key, value in expected.items():
        if manifest.get(key) != value:
            raise SystemExit(f"Unexpected manifest field: {key}")
    if manifest["action"]["default_popup"] != "popup.html":
        raise SystemExit("Missing toolbar popup")
    for key in (
        "host_permissions",
        "optional_permissions",
        "content_scripts",
        "externally_connectable",
        "web_accessible_resources",
        "key",
    ):
        if key in manifest:
            raise SystemExit(f"Unexpected access in production: {key}")
    if "connect-src 'none'" not in manifest["content_security_policy"]["extension_pages"]:
        raise SystemExit("Missing production connection policy")

    # Only ship runtime files and the exact JS/CSS references from WXT's HTML.
    required = {
        "manifest.json", "background.js", "content-scripts/content.js",
        "popup.html", "options.html", "lock.svg", "assets/style.css",
        "16.png", "32.png", "48.png", "128.png",
    }
    for locale in ("en", "zh_CN"):
        path = f"_locales/{locale}/messages.json"
        required.add(path)
        messages = json.loads(package.read(path))
        for field in ("name", "description"):
            key = manifest[field].removeprefix("__MSG_").removesuffix("__")
            if not messages[key]["message"]:
                raise SystemExit(f"Missing {locale} {field}")
    for page in ("popup.html", "options.html"):
        html = package.read(page).decode("utf-8")
        paths = re.findall(r'(?:src|href)="([^"]+)"', html)
        if not any(path.endswith(".js") for path in paths):
            raise SystemExit(f"Missing script in {page}")
        for path in paths:
            if not re.fullmatch(r"/(?:chunks/[\w-]+\.js|assets/[\w-]+\.css)", path):
                raise SystemExit(f"Unexpected asset reference in {page}")
            required.add(path[1:])
    if set(files) != required:
        raise SystemExit(f"Unexpected or missing ZIP files: {sorted(set(files) ^ required)}")
    print(f"Verified {archive.name} with {len(files)} runtime files.")
