r"""Extract the selected original slides used in Transient Lectures 1-2 (暂态01, 暂态02).

Usage:
    python t01_t02_extract_slides.py --pdf-dir "d:\GDrive\清华课程资料\电力系统分析（英）\课件"

Requires PyMuPDF (fitz). Page numbers are one-based PDF pages, equal to the
printed slide numbers for all selected pages. Source PDFs are read-only.
"""
from pathlib import Path
import argparse
import json
import fitz

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PDF_DIR = Path(r"d:\GDrive\清华课程资料\电力系统分析（英）\课件")

SLIDES = {
    "t01": {
        "filename": "暂态01-EN电力系统暂态概述与同步发电机模型.pdf",
        "pages": [
            (6, "t01-01-blackout-frequency.png"),
            (7, "t01-02-blackout-voltage.png"),
            (8, "t01-03-three-transient-types.png"),
            (12, "t01-04-transient-models-timeline.png"),
            (14, "t01-05-machine-structure.png"),
            (16, "t01-06-six-winding-diagram.png"),
            (19, "t01-07-ideal-machine-hypotheses.png"),
            (25, "t01-08-stator-rotor-reference-directions.png"),
            (32, "t01-09-flux-linkage-matrix.png"),
            (34, "t01-10-stator-self-inductance.png"),
            (38, "t01-11-stator-mutual-inductance.png"),
            (44, "t01-12-abc-model-summary.png"),
            (45, "t01-13-rotor-motion-equation.png"),
            (50, "t01-14-swing-equation-per-unit.png"),
        ],
    },
    "t02": {
        "filename": "暂态02-EN同步发电机的派克方程模型及模型简化.pdf",
        "pages": [
            (2, "t02-01-abc-difficulties.png"),
            (6, "t02-02-classical-park-transform.png"),
            (10, "t02-03-dq0-equivalent-windings.png"),
            (12, "t02-04-orthogonal-park-transform.png"),
            (16, "t02-05-speed-transformer-emf.png"),
            (20, "t02-06-flux-asymmetry.png"),
            (23, "t02-07-per-unit-park-equations.png"),
            (26, "t02-08-standard-parameters-table.png"),
            (29, "t02-09-5th-order-model.png"),
            (30, "t02-10-3rd-order-model.png"),
            (32, "t02-11-2nd-order-classical.png"),
            (37, "t02-12-generator-phasor-diagram.png"),
            (40, "t02-13-smib-phasor-diagram.png"),
            (41, "t02-14-power-angle-Eq.png"),
            (42, "t02-15-power-angle-Eq-prime.png"),
            (46, "t02-16-other-components-models.png"),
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
    for lecture_key, spec in SLIDES.items():
        pdf_path = args.pdf_dir / spec["filename"]
        with fitz.open(pdf_path) as doc:
            for page_num, image_name in spec["pages"]:
                slide = doc[page_num - 1]
                scale = 1920 / slide.rect.width
                pix = slide.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
                pix.save(out_dir / image_name)
                records.append(
                    {
                        "image": image_name,
                        "lecture": lecture_key,
                        "source_pdf": spec["filename"],
                        "pdf_page": page_num,
                        "printed_page": page_num,
                    }
                )

    meta_path = Path(__file__).parent / "t01_t02_slides.json"
    meta_path.write_text(
        json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"Extracted {len(records)} slides to {out_dir} and wrote {meta_path.name}.")


if __name__ == "__main__":
    main()
