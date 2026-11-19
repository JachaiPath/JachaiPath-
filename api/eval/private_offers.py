"""Evaluate five locally supplied screenshots. Only masked copies go to the local demo API."""
import argparse
import hashlib
import io
import json
import time
from pathlib import Path
from urllib.parse import urlparse

import httpx
from PIL import Image, ImageDraw


# Prefix of content SHA-256, expected destination, visible salary amount, private pixel rectangles.
# Rectangles apply only to the exact images used to establish these field references.
CASES = {
    "c15e9a9f10f3": ("SA", 6940, [(60,138,291,170),(70,202,327,235),(0,767,806,1175)]),
    "09770d5682b8": ("QA", 1200, [(48,151,404,270),(0,910,816,1177)]),
    "3cd29bc89a8a": ("AU", 5680, [(439,47,648,116),(104,252,519,363)]),
    "51dbbd6f962c": ("GB", 3000, [(0,133,495,192),(0,218,363,263),(366,264,608,296),(544,327,678,358),(0,353,89,380),(546,814,700,900)]),
    "15c473da0321": (None, 75000, [(127,76,263,126),(75,142,254,259),(271,359,462,388),(64,576,559,757)]),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--api", default="http://localhost:3000/api")
    args = parser.parse_args()
    if urlparse(args.api).hostname not in {"localhost", "127.0.0.1", "api"}:
        parser.error("use the local demo API")
    outcomes = []
    with httpx.Client(base_url=args.api, timeout=45) as client:
        assert client.get("/health").json()["demoMode"]
        for p in sorted(args.directory.glob("*.png")):
            key = hashlib.sha256(p.read_bytes()).hexdigest()[:12]
            if key not in CASES:
                continue
            country, salary, boxes = CASES[key]
            with Image.open(p) as source:
                masked = source.convert("RGB")
            draw = ImageDraw.Draw(masked)
            for box in boxes:
                draw.rectangle(box, fill="white")
            data = io.BytesIO()
            masked.save(data, "PNG")
            created = client.post("/v1/checks", data={"consent": "true"},
                                  files={"file": ("offer.png", data.getvalue(), "image/png")}).raise_for_status().json()
            path = "/v1/checks/" + created["checkId"]
            try:
                for _ in range(180):
                    result = client.get(path).raise_for_status().json()
                    if result["status"] in {"done", "failed"}:
                        break
                    time.sleep(1)
                evidence = result["evidence"]
                fields = evidence["extracted"]
                def value(field):
                    return (fields.get(field) or {}).get("value")
                pay = value("salary") or {}
                outcomes.append(dict(case=key, verdict=evidence["verdict"]["state"], countryCorrect=value("country")==country,
                                     salaryAmountCorrect=isinstance(pay, dict) and pay.get("amount")==salary,
                                     noInventedFee=value("fee_bdt") is None, noInventedRL=value("licence_number") is None))
            finally:
                client.delete(path, headers={"X-Delete-Token": created.get("deleteToken","")}).raise_for_status()
                assert client.get(path).status_code == 404
    assert len(outcomes) == len(CASES)
    print(json.dumps(outcomes, indent=2))


if __name__ == "__main__":
    main()
