/**
 * Branch-scoping helpers.
 *
 * A `superadmin` has no branch attached and can see/act on every branch.
 * An `admin` or `staff` user has exactly one branch attached and must
 * never be able to see or act on another branch's data - regardless of
 * what a client-supplied query param or request body claims.
 *
 * These are pure functions (no Mongoose/Express dependency) so the
 * access-control logic itself is unit-testable in isolation, the same
 * way slotGenerator.js keeps the slot math out of the controller layer.
 * See server/tests/branchScope.test.js.
 */

/**
 * Resolves the branch a user is allowed to query, ignoring any
 * client-supplied branch id for non-superadmins.
 *
 * @param {{role: string, branch?: any}} user
 * @param {string} [requestedBranchId] - a ?branch= query param, honored only for superadmins
 * @returns {string|null} a branch id to force-filter by, or null for "no filter" (superadmin, no query param)
 */
function resolveBookingBranchFilter(user, requestedBranchId) {
  if (!user) return null;
  if (user.role === 'superadmin') {
    return requestedBranchId ? String(requestedBranchId) : null;
  }
  return user.branch ? String(user.branch) : null;
}

/**
 * Whether `user` is allowed to view/act on a document belonging to `branchId`.
 * Superadmins can access anything. Anyone else must match their own branch.
 *
 * @param {{role: string, branch?: any}} user
 * @param {any} branchId
 * @returns {boolean}
 */
function canAccessBranch(user, branchId) {
  if (!user) return false;
  if (user.role === 'superadmin') return true;
  if (!user.branch || !branchId) return false;
  return String(user.branch) === String(branchId);
}

/**
 * Whether `user` is scoped to a single branch (i.e. NOT a superadmin).
 * @param {{role: string}} user
 * @returns {boolean}
 */
function isBranchScoped(user) {
  return Boolean(user) && user.role !== 'superadmin';
}

module.exports = { resolveBookingBranchFilter, canAccessBranch, isBranchScoped };
