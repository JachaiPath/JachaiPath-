"""Smoke-test actual text, JPEG, text-PDF and image-only PDF submissions on a local demo."""
import argparse
import io
import json
import time
from pathlib import Path

import httpx
from PIL import Image
from pypdf import PdfWriter
from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject


def text_pdf(lines):
    writer = PdfWriter()
    page = writer.add_blank_page(width=595, height=842)
    font = DictionaryObject({NameObject("/Type"): NameObject("/Font"), NameObject("/Subtype"): NameObject("/Type1"),
                             NameObject("/BaseFont"): NameObject("/Helvetica")})
    page[NameObject("/Resources")] = DictionaryObject({NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})})
    stream = DecodedStreamObject()
    stream.set_data(("BT /F1 14 Tf 50 740 Td 24 TL " + " T* ".join(f"({s}) Tj" for s in lines) + " ET").encode("ascii"))
    page[NameObject("/Contents")] = writer._add_object(stream)
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("api")
    parser.add_argument("--save-inputs", type=Path, help="Write the two synthetic PDFs for the showcase")
    args = parser.parse_args()
    with httpx.Client(base_url=args.api, timeout=45) as client:
        assert client.get("/health").json()["demoMode"]
        image = Path(__file__).resolve().parents[2] / "data/eval/images/g01.jpg"
        scan = io.BytesIO()
        with Image.open(image) as im:
            im.convert("RGB").save(scan, format="PDF", resolution=120)
        lines = ["Alpha Demo Recruiting RL-D0142", "Saudi Arabia electrician", "Total cost 150000 taka"]
        for kind, content, mime in [("text", None, None), ("text.pdf", text_pdf(lines), "application/pdf"),
                                    ("poster.jpg", image.read_bytes(), "image/jpeg"), ("scan.pdf", scan.getvalue(), "application/pdf")]:
            data = {"consent": "true", "locale": "en"}
            if args.save_inputs and kind.endswith(".pdf"):
                args.save_inputs.mkdir(parents=True, exist_ok=True)
                (args.save_inputs / kind).write_bytes(content)
            if content is None:
                data["text"] = "\n".join(lines)
            start = time.monotonic()
            created = client.post("/v1/checks", data=data, files={"file": (kind, content, mime)} if content else None)
            created.raise_for_status()
            path = "/v1/checks/" + created.json()["checkId"]
            try:
                while time.monotonic() - start < 180:
                    result = client.get(path).raise_for_status().json()
                    if result["status"] in {"done", "failed"}:
                        break
                    time.sleep(.5)
                evidence = result["evidence"]
                licence = evidence["extracted"].get("licence_number", {}).get("value")
                print(json.dumps(dict(input=kind, seconds=round(time.monotonic()-start, 1),
                                      verdict=evidence["verdict"]["state"], licence=licence)), flush=True)
                assert licence == "RL-D0142" and evidence["verdict"]["state"] == "could_not_verify"
            finally:
                client.delete(path, headers={"X-Delete-Token": created.json().get("deleteToken", "")}).raise_for_status()
                assert client.get(path).status_code == 404


if __name__ == "__main__":
    main()
