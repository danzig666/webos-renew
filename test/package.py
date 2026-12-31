"""Check the real IPK, including the files the TV service will load."""
import json
import os
from pathlib import Path
import subprocess
import tempfile

app = json.loads(Path("app/appinfo.json").read_text())
name = app["id"]
version = app["version"]
ipk = Path(f"dist/{name}_{version}_all.ipk").resolve()
assert ipk.stat().st_size < 300000
with tempfile.TemporaryDirectory() as tmp:
    def unpack(file):
        subprocess.run(["tar", "-xf", str(file)], cwd=tmp, check=True)
    if os.name == "nt":
        unpack(ipk)
    else:
        subprocess.run(["ar", "x", str(ipk)], cwd=tmp, check=True)
    unpack("data.tar.gz")
    root = Path(tmp) / "usr/palm"
    service = root / "services" / (name + ".service")
    ui = root / "applications" / name
    for src, dest in [(Path("service"), service), (Path("app"), ui)]:
        expected = {p.name for p in src.iterdir()}
        assert not any("state.json" in f for f in expected)
        assert expected == {p.name for p in dest.iterdir()}
        for f in expected - {"appinfo.json", "services.json", "package.json"}:
            assert (src / f).read_bytes() == (dest / f).read_bytes(), f
    package = json.loads((service / "package.json").read_text())
    assert package["version"] == version
    assert package["name"] == name + ".service"
    assert json.loads((service / "services.json").read_text())["services"][0]["name"] == package["name"]
    subprocess.run(["node", "test/service.js", str(service)], check=True)
    subprocess.run(["node", "test/legacy.js", str(service), "fallback"], check=True)
    subprocess.run(["node", "test/ui.js", str(ui)], check=True)
print("IPK verified", ipk.stat().st_size, "bytes")
