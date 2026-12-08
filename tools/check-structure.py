#!/usr/bin/env python3
import ast
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent / "apps" / "web"
LOCAL = {".css", ".js", ".html", ".png", ".svg", ".ico", ".webp", ".woff2"}
SHARED = ("shared/js/config.js", "shared/js/data.js", "shared/js/store.js", "shared/js/ui.js")
ENTRY_POINTS = {
    "index.html": ("modules/formularios-datos/js/acceso.js",),
    "admin.html": (
        "modules/formularios-datos/js/xlsx.js",
        "modules/formularios-datos/js/deseos.js", "modules/formularios-datos/js/inscripciones.js",
        "modules/formularios-datos/js/admin.js",
    ),
    "recepcion.html": ("modules/formularios-datos/js/xlsx.js", "modules/formularios-datos/js/recepcion.js"),
    "canje.html": ("modules/formularios-datos/js/recepcion.js",),
    "deseos.html": ("modules/formularios-datos/js/xlsx.js", "modules/formularios-datos/js/deseos.js"),
    "escenario.html": (
        "shared/js/sound.js", "modules/pantalla-gigante/js/draw.js", "modules/pantalla-gigante/js/ruleta.js",
        "modules/pantalla-gigante/js/encendido.js", "modules/pantalla-gigante/js/escenario.js",
    ),
    "portal.html": (
        "modules/portal-linterna/js/lantern-matrix.js", "modules/portal-linterna/js/portal.js",
        "modules/formularios-datos/js/buzon.js",
    ),
    "qr.html": (
        "shared/js/sound.js", "modules/portal-linterna/js/qr-code.js",
        "modules/portal-linterna/js/qr-gold-admin.js", "modules/portal-linterna/js/qr.js",
    ),
    "cronograma.html": ("modules/cronograma/js/cronograma.js",),
}


class Inspector(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.assets = []
        self.stylesheets = []
        self.scripts = []
        self.unordered_scripts = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if values.get("id"):
            self.ids.append(values["id"])
        for key in ("href", "src"):
            target = values.get(key, "")
            parts = urlsplit(target)
            if parts.scheme or not parts.path or Path(parts.path).suffix not in LOCAL:
                continue
            self.assets.append(parts.path)
            if tag == "link" and values.get("rel") == "stylesheet":
                self.stylesheets.append(parts.path)
            elif tag == "script" and key == "src":
                self.scripts.append(parts.path)
                if any(attr in values for attr in ("async", "defer", "nomodule")) or values.get("type") not in (
                    None, "", "text/javascript", "application/javascript"
                ):
                    self.unordered_scripts.append(parts.path)


def local_stage_files(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf8"))
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign) and any(
            isinstance(target, ast.Name) and target.id == "static_files" for target in node.targets
        ):
            value = ast.literal_eval(node.value)
            if isinstance(value, set):
                return value
    return set()


def main():
    if not ROOT.is_dir():
        raise SystemExit(f"Falta el directorio del sitio: {ROOT}")
    errors = []
    stage_assets = None
    pages = sorted(ROOT.glob("*.html"))
    missing_pages = sorted(set(ENTRY_POINTS) - {page.name for page in pages})
    if missing_pages:
        errors.append(f"Faltan páginas requeridas: {', '.join(missing_pages)}")
    for page in pages:
        inspector = Inspector()
        inspector.feed(page.read_text(encoding="utf8"))
        repeated = {item for item in inspector.ids if inspector.ids.count(item) > 1}
        if repeated:
            errors.append(f"{page.name}: IDs duplicados {sorted(repeated)}")
        for asset in inspector.assets:
            if not (ROOT / asset).is_file():
                errors.append(f"{page.name}: falta {asset}")
        if inspector.stylesheets and inspector.stylesheets[-1] != "shared/css/responsive.css":
            errors.append(f"{page.name}: shared/css/responsive.css debe cargarse al final")
        if page.name in ENTRY_POINTS:
            shared = SHARED
            if page.name == "index.html" and SHARED[1] not in inspector.scripts:
                shared = (SHARED[0], *SHARED[2:])
            expected = ("shared/js/appearance.js", *shared, *ENTRY_POINTS[page.name])
            if tuple(script for script in inspector.scripts if script in expected) != expected:
                errors.append(f"{page.name}: los scripts requeridos deben cargarse una vez y en este orden: {' → '.join(expected)}")
            if set(expected) & set(inspector.unordered_scripts):
                errors.append(f"{page.name}: los scripts requeridos deben ser clásicos y ejecutarse en orden")
        if page.name == "escenario.html":
            stage_assets = {"/" + a.lstrip("/") for a in inspector.stylesheets + inspector.scripts}
    if stage_assets is not None:
        listed = local_stage_files(ROOT.parent.parent / "tools" / "local-stage.py")
        missing_in_stage = sorted((stage_assets | {"/escenario.html"}) - listed)
        if missing_in_stage:
            errors.append(f"tools/local-stage.py: faltan recursos de escenario {missing_in_stage}")
    for migration in sorted((ROOT.parent.parent / "supabase" / "migrations").glob("*.sql")):
        text = migration.read_text(encoding="utf8")
        if "begin;" not in text or "commit;" not in text:
            errors.append(f"{migration.name}: falta begin/commit")
    if errors:
        raise SystemExit("\n".join(errors))
    print("Estructura y recursos locales correctos.")


if __name__ == "__main__":
    main()
