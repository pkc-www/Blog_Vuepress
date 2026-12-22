"""Extract selected original slides for Power System Analysis Transient Lectures 5-6.

Usage:
    python t05_t06_extract_slides.py --pdf-dir "d:\\GDrive\\清华课程资料\\电力系统分析（英）\\课件"

Requires PyMuPDF (fitz). Page numbers are one-based PDF pages, equal to the
printed slide numbers in both PDFs. Source PDFs are never modified.
"""
from pathlib import Path
import argparse
import json
import fitz

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PDF_DIR = Path(r'd:\GDrive\清华课程资料\电力系统分析（英）\课件')

PDF_MAP = {
    't05': '暂态05-EN电力系统对称分量法及非对称故障电流分析.pdf',
    't06': '暂态06-EN静态稳定分析.pdf',
}

SLIDES = {
    't05': [
        (3,  't05-01-sequence-superposition'),
        (4,  't05-02-ll-fault-boundary'),
        (6,  't05-03-ll-composite-network'),
        (7,  't05-04-ll-solution'),
        (8,  't05-05-dlg-fault-boundary'),
        (10, 't05-06-dlg-composite-network'),
        (11, 't05-07-dlg-solution'),
        (13, 't05-08-positive-seq-equiv-table'),
        (15, 't05-09-slg-impedance'),
        (16, 't05-10-ll-impedance'),
        (17, 't05-11-dlg-impedance'),
        (18, 't05-12-complex-workflow'),
        (20, 't05-13-example-system'),
        (24, 't05-14-example-pos-net'),
        (25, 't05-15-example-neg-net'),
        (26, 't05-16-example-zero-net'),
        (27, 't05-17-example-reduction'),
        (28, 't05-18-example-solution'),
        (31, 't05-19-open-conductor-nets'),
        (32, 't05-20-single-phase-break'),
        (33, 't05-21-two-phase-break'),
    ],
    't06': [
        (3,  't06-01-mechanical-equilibrium'),
        (5,  't06-02-math-stability-def'),
        (8,  't06-03-dae-model'),
        (10, 't06-04-stability-return-xe'),
        (11, 't06-05-stability-new-xe2'),
        (15, 't06-06-lyapunov-linearization'),
        (17, 't06-07-general-workflow'),
        (19, 't06-08-smib-model'),
        (21, 't06-09-smib-equilibria'),
        (22, 't06-10-point-a-physical'),
        (25, 't06-11-point-a-undamped'),
        (26, 't06-12-point-a-damped'),
        (27, 't06-13-point-b-physical'),
        (29, 't06-14-point-b-curves'),
        (31, 't06-15-stability-criterion'),
        (32, 't06-16-reserve-coefficient'),
        (35, 't06-17-eigenvalue-point-a'),
        (37, 't06-18-eigenvalue-point-b'),
        (39, 't06-19-multimachine-model'),
    ],
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pdf-dir', type=Path, default=DEFAULT_PDF_DIR)
    args = parser.parse_args()
    output = ROOT / '图片'
    output.mkdir(exist_ok=True)
    records = []
    for lec_key, selection in SLIDES.items():
        pdf_name = PDF_MAP[lec_key]
        with fitz.open(args.pdf_dir / pdf_name) as doc:
            for page, stem in selection:
                filename = f'{stem}.png'
                slide = doc[page - 1]
                scale = 1920 / slide.rect.width
                pix = slide.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
                pix.save(output / filename)
                records.append({
                    'image': filename,
                    'lecture': lec_key,
                    'source_pdf': pdf_name,
                    'pdf_page': page,
                    'printed_page': page,
                })
    meta_path = Path(__file__).parent / 't05_t06_slides.json'
    meta_path.write_text(json.dumps(records, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Extracted {len(records)} slides into {output} and wrote {meta_path.name}.')


if __name__ == '__main__':
    main()
