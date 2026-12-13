import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import pymupdf

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "src/.vuepress/platform/pdfs/catalog.json"
PDFS = ROOT / "src/.vuepress/public/course-pdfs"
WATERMARK = "Avalanche's Blog | pkc-www"
MAX_BYTES = 95 * 1024 * 1024


def geometry(document):
    return [(tuple(page.rect), page.rotation) for page in document]


def watermark(page):
    width = pymupdf.get_text_length(WATERMARK, fontname="hebo", fontsize=9)
    baseline = pymupdf.Point(page.rect.x1 - width - 14, page.rect.y1 - 7)
    inserted = page.insert_text(
        baseline * page.derotation_matrix, WATERMARK, fontname="hebo", fontsize=9,
        rotate=page.rotation, render_mode=2, border_width=0.055,
        color=(0.10, 0.10, 0.10), fill=(0.99, 0.97, 0.93), stroke_opacity=0.65, fill_opacity=0.82,
    )
    if inserted != 1:
        raise ValueError(f"第 {page.number + 1} 页无法添加水印。")


def stamp(document):
    for page in document:
        watermark(page)


def save(document, path):
    # Keep object numbers stable so legacy OCR font mappings survive a save.
    document.save(path, garbage=1, deflate=True, use_objstms=1)


def compact_handwriting(source, destination, reduction):
    dpi = 300
    with pymupdf.open(source) as document:
        page_sizes = [
            (sum(len(document.xref_stream_raw(xref)) for xref in page.get_contents()), page.number)
            for page in document
        ]
        converted = 0
        for size, number in sorted(page_sizes, reverse=True):
            if reduction <= 0 or size < 256 * 1024:
                break
            page = document[number]
            if page.first_link or page.first_annot or page.first_widget:
                continue
            if any(span["type"] != 3 for span in page.get_texttrace()):
                continue
            text = page.get_text()
            rotation = page.rotation
            page.set_rotation(0)
            pixmap = page.get_pixmap(dpi=dpi, annots=False)
            image = pixmap.tobytes("jpeg", jpg_quality=92)
            if len(image) + 4096 >= size:
                page.set_rotation(rotation)
                continue
            # Replace the vector ink with its render, retaining the original invisible OCR layer.
            page.add_redact_annot(page.rect, fill=False, cross_out=False)
            page.apply_redactions(
                images=pymupdf.PDF_REDACT_IMAGE_REMOVE,
                graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_TOUCHED,
                text=pymupdf.PDF_REDACT_TEXT_NONE,
            )
            remaining = sum(len(document.xref_stream_raw(xref)) for xref in page.get_contents())
            page.insert_image(page.rect, stream=image, keep_proportion=False, overlay=False)
            page.set_rotation(rotation)
            if page.get_text() != text:
                raise ValueError(f"第 {number + 1} 页的搜索文本校验失败。")
            reduction -= size - len(image) - remaining - 4096
            converted += 1
        stamp(document)
        save(document, destination)
    return f"{converted} 个手写页以 {dpi} DPI 保留"


def rewrite_images_safely(source, destination):
    code = (
        "import sys, pymupdf;"
        "doc = pymupdf.open(sys.argv[1]);"
        "doc.rewrite_images(quality=96, bitonal=False);"
        "doc.save(sys.argv[2], garbage=1, deflate=True, use_objstms=1);"
        "doc.close()"
    )
    result = subprocess.run([sys.executable, "-X", "utf8", "-c", code, str(source), str(destination)])
    return result.returncode == 0 and destination.is_file()


def prepare(source, work):
    stamped = work / "stamped.pdf"
    with pymupdf.open(source) as original:
        if original.needs_pass or not original.page_count:
            raise ValueError("请使用有页面且可直接打开的 PDF。")
        expected = geometry(original)
        stamp(original)
        save(original, stamped)

    candidate = stamped
    profile = "保留原图像"
    if stamped.stat().st_size > MAX_BYTES:
        candidate = work / "compacted.pdf"
        needed = stamped.stat().st_size - MAX_BYTES
        with pymupdf.open(stamped) as document:
            image_bytes = sum(
                len(document.xref_stream_raw(xref))
                for xref in range(1, document.xref_length()) if document.xref_is_image(xref)
            )
        if image_bytes > needed * 2 and rewrite_images_safely(stamped, candidate):
            profile = "图像压缩质量 96，保留图像分辨率"
        if not candidate.exists() or candidate.stat().st_size > MAX_BYTES:
            profile = compact_handwriting(source, candidate, needed + 2 * 1024 * 1024)
        if candidate.stat().st_size > MAX_BYTES:
            size = candidate.stat().st_size / (1024 * 1024)
            raise ValueError(f"压缩后仍有 {size:.1f} MiB，超过 95 MiB。请拆成几份资料后导入。")

    with pymupdf.open(source) as original, pymupdf.open(candidate) as document:
        if geometry(document) != expected:
            raise ValueError("发布版的页面尺寸或方向校验失败。")
        for before, after in zip(original, document):
            text = after.get_text()
            if WATERMARK not in text or text.replace(WATERMARK, "", 1).strip() != before.get_text().strip():
                raise ValueError(f"第 {after.number + 1} 页的水印或搜索文本校验失败。")
    return candidate, profile


def save_release(candidate, destination, entry, work):
    entries = json.loads(CATALOG.read_text(encoding="utf-8"))
    current = [i for i, row in enumerate(entries) if row["id"] == entry["id"]]
    if current:
        entries[current[0]] = entry
    else:
        entries.append(entry)
    catalog = work / "catalog.json"
    catalog.write_text(json.dumps(entries, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    previous = work / "previous.pdf"
    if destination.is_file():
        shutil.copyfile(destination, previous)
    os.replace(candidate, destination)
    try:
        os.replace(catalog, CATALOG)
    except OSError:
        if previous.is_file():
            os.replace(previous, destination)
        else:
            destination.unlink()
        raise


def main():
    parser = argparse.ArgumentParser(description="导入公开课程 PDF，生成带水印的发布版。")
    parser.add_argument("source", type=Path)
    parser.add_argument("--id", required=True)
    parser.add_argument("--course", required=True)
    parser.add_argument("--title")
    parser.add_argument("--type", choices=["slides", "handwritten"], default="handwritten")
    parser.add_argument("--chapter")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", args.id):
        parser.error("--id 仅接受小写字母、数字和连接用的连字符。")
    post = ROOT / "src/post"
    if args.course not in {folder.name for folder in post.iterdir() if folder.is_dir()}:
        parser.error("--course 必须与现有课程目录同名。")
    source = args.source.resolve(strict=True)
    destination = PDFS / f"{args.id}.pdf"
    if source.suffix.lower() != ".pdf" or source.is_relative_to(PDFS.resolve()):
        parser.error("请选择发布目录之外的 PDF 原件。")
    title = args.title if args.title is not None else source.stem
    if not title.strip():
        parser.error("--title 不能为空。")

    PDFS.mkdir(parents=True, exist_ok=True)
    entry = {"id": args.id, "course": args.course, "title": title, "type": args.type}
    if args.chapter:
        entry["chapter"] = args.chapter
    with TemporaryDirectory(prefix="course-pdf-", dir=CATALOG.parent) as temporary:
        work = Path(temporary)
        candidate, profile = prepare(source, work)
        with candidate.open("rb") as file:
            entry["sha256"] = hashlib.file_digest(file, "sha256").hexdigest()
        size = candidate.stat().st_size / (1024 * 1024)
        save_release(candidate, destination, entry, work)
    print(f"{title}：{size:.1f} MiB，{profile}，已写入发布清单。")


if __name__ == "__main__":
    main()
