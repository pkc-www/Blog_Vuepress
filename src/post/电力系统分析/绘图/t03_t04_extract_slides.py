"""Extract selected original slides for Transient Lectures 03 & 04.

Usage:
    python t03_t04_extract_slides.py --pdf-dir "d:/GDrive/清华课程资料/电力系统分析（英）/课件"

Requires PyMuPDF (fitz). Writes PNGs to ../图片/ and records to ./t03_t04_slides.json.
Does not modify any source PDF or existing Lecture 9-12 metadata.
"""
from pathlib import Path
import argparse
import json
import fitz

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PDF_DIR = Path(r"d:\GDrive\清华课程资料\电力系统分析（英）\课件")

SLIDE_SOURCES = {
    "t03": {
        "pdf": "暂态03-EN同步发电机机端三相短路分析.pdf",
        "lecture": "暂态03",
        "slides": [
            (2, "01-machine-terminal-fault", 2),
            (3, "02-methods-hierarchy", 3),
            (11, "03-matlab-waveforms", 11),
            (13, "04-three-stages-envelope", 13),
            (14, "05-dq0-currents", 14),
            (22, "06-subtransient-three-winding", 22),
            (23, "07-subtransient-reactances", 23),
            (29, "08-transient-two-winding", 29),
            (34, "09-d-axis-general-decay", 34),
            (37, "10-emf-physical-meaning", 37),
            (45, "11-practical-network-example", 45),
            (48, "12-impulse-current", 48),
        ],
    },
    "t04": {
        "pdf": "暂态04-EN电力系统对称分量法及非对称故障电流分析.pdf",
        "lecture": "暂态04",
        "slides": [
            (4, "01-sequence-definitions", 4),
            (9, "02-superposition-principle", 9),
            (11, "03-gen-positive-seq", 11),
            (12, "04-gen-negative-seq", 12),
            (14, "05-gen-zero-seq", 14),
            (16, "06-line-sequence-circuits", 16),
            (22, "07-transformer-core-structures", 22),
            (27, "08-transformer-yn-delta-derivation", 27),
            (28, "09-transformer-zero-seq-table", 28),
            (29, "10-transformer-unified-switches", 29),
            (31, "11-three-winding-switches", 31),
            (34, "12-zero-seq-network-example", 34),
            (42, "13-slg-compound-network", 42),
            (44, "14-slg-phasors", 44),
        ],
    },
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pdf-dir", type=Path, default=DEFAULT_PDF_DIR)
    args = parser.parse_args()

    out_dir = ROOT / "图片"
    out_dir.mkdir(exist_ok=True)
    records = []

    for prefix, spec in SLIDE_SOURCES.items():
        pdf_path = args.pdf_dir / spec["pdf"]
        with fitz.open(pdf_path) as doc:
            for pdf_page, label, printed_page in spec["slides"]:
                filename = f"{prefix}-{label}.png"
                page = doc[pdf_page - 1]
                scale = 1920 / page.rect.width
                pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
                pix.save(out_dir / filename)
                records.append(
                    {
                        "image": filename,
                        "lecture": spec["lecture"],
                        "source_pdf": spec["pdf"],
                        "pdf_page": pdf_page,
                        "printed_page": printed_page,
                    }
                )

    meta_path = Path(__file__).parent / "t03_t04_slides.json"
    meta_path.write_text(
        json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"Extracted {len(records)} slides to {out_dir} and wrote {meta_path}.")


if __name__ == "__main__":
    main()
