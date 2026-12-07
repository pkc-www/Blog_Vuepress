export function isPublicFrontmatter(fm = {}) {
  return fm.private !== true && fm.draft !== true && fm.publish !== false &&
    (fm.visibility == null || fm.visibility === "public");
}
