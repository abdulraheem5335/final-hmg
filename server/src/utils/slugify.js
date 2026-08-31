function slugify(input) {
  return String(input)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Generates a unique slug for `model`, appending -2, -3, ... on collision. */
async function uniqueSlug(model, baseText, excludeId) {
  const base = slugify(baseText) || 'item';
  let slug = base;
  let n = 2;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const query = { slug };
    if (excludeId) query._id = { $ne: excludeId };
    // eslint-disable-next-line no-await-in-loop
    const existing = await model.findOne(query).select('_id').lean();
    if (!existing) return slug;
    slug = `${base}-${n}`;
    n += 1;
  }
}

module.exports = { slugify, uniqueSlug };
