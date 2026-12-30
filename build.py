"""Assemble the single-file app: src/page.html + src/core.js + src/app.js.
   index.html  -> full document for GitHub Pages
   artifact.html -> body-only version for the Claude artifact preview"""
from pathlib import Path
src = Path(__file__).parent / "src"
page = (src / "page.html").read_text()
script = "<script>\n" + (src / "core.js").read_text() + "\n" + (src / "app.js").read_text() + "\n</script>\n"
body = page + script
Path("artifact.html").write_text(body)
head, rest = page.split("</style>", 1)
Path("index.html").write_text('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
    + head + "</style>\n</head>\n<body>" + rest + script + "</body>\n</html>\n")
