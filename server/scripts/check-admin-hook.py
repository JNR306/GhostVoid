#!/usr/bin/env python3
from urllib.request import urlopen

try:
    with urlopen("http://127.0.0.1:8080/health", timeout=5) as response:
        if response.status != 200:
            raise RuntimeError(f"HTTP {response.status}")

except Exception as error:
    print(f"Admin-Hook Health-Check fehlgeschlagen: {error}", flush=True)
    raise SystemExit(1)
