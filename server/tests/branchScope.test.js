const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveBookingBranchFilter, canAccessBranch, isBranchScoped } = require('../src/utils/branchScope');

const BRANCH_A = '64b000000000000000000001';
const BRANCH_B = '64b000000000000000000002';

// --- resolveBookingBranchFilter ------------------------------------------

test('resolveBookingBranchFilter: superadmin with no query param sees everything (null filter)', () => {
  const filter = resolveBookingBranchFilter({ role: 'superadmin' }, undefined);
  assert.equal(filter, null);
});

test('resolveBookingBranchFilter: superadmin CAN optionally filter by a requested branch', () => {
  const filter = resolveBookingBranchFilter({ role: 'superadmin' }, BRANCH_A);
  assert.equal(filter, BRANCH_A);
});

test('resolveBookingBranchFilter: branch admin is always forced to their own branch', () => {
  const filter = resolveBookingBranchFilter({ role: 'admin', branch: BRANCH_A }, undefined);
  assert.equal(filter, BRANCH_A);
});

test('resolveBookingBranchFilter: branch admin passing a DIFFERENT branch id is ignored, not honored', () => {
  const filter = resolveBookingBranchFilter({ role: 'admin', branch: BRANCH_A }, BRANCH_B);
  assert.equal(filter, BRANCH_A, 'must never return the client-requested branch for a non-superadmin');
});

test('resolveBookingBranchFilter: staff behaves the same as admin (scoped to their own branch)', () => {
  const filter = resolveBookingBranchFilter({ role: 'staff', branch: BRANCH_A }, BRANCH_B);
  assert.equal(filter, BRANCH_A);
});

test('resolveBookingBranchFilter: no user returns null (caller must have already rejected unauthenticated requests)', () => {
  assert.equal(resolveBookingBranchFilter(null, BRANCH_A), null);
});

// --- canAccessBranch -------------------------------------------------------

test('canAccessBranch: superadmin can access any branch', () => {
  assert.equal(canAccessBranch({ role: 'superadmin' }, BRANCH_A), true);
  assert.equal(canAccessBranch({ role: 'superadmin' }, BRANCH_B), true);
});

test('canAccessBranch: branch admin can access their own branch', () => {
  assert.equal(canAccessBranch({ role: 'admin', branch: BRANCH_A }, BRANCH_A), true);
});

test('canAccessBranch: branch admin CANNOT access a different branch', () => {
  assert.equal(canAccessBranch({ role: 'admin', branch: BRANCH_A }, BRANCH_B), false);
});

test('canAccessBranch: handles ObjectId-like objects vs strings via String() coercion', () => {
  const branchIdObj = { toString: () => BRANCH_A };
  assert.equal(canAccessBranch({ role: 'admin', branch: branchIdObj }, BRANCH_A), true);
});

test('canAccessBranch: no user is never allowed', () => {
  assert.equal(canAccessBranch(null, BRANCH_A), false);
});

test('canAccessBranch: admin with no branch assigned (misconfigured account) is denied, not defaulted open', () => {
  assert.equal(canAccessBranch({ role: 'admin', branch: null }, BRANCH_A), false);
});

// --- isBranchScoped ---------------------------------------------------------

test('isBranchScoped: superadmin is not branch-scoped', () => {
  assert.equal(isBranchScoped({ role: 'superadmin' }), false);
});

test('isBranchScoped: admin and staff are branch-scoped', () => {
  assert.equal(isBranchScoped({ role: 'admin' }), true);
  assert.equal(isBranchScoped({ role: 'staff' }), true);
});

test('isBranchScoped: no user is not scoped (caller must reject unauthenticated separately)', () => {
  assert.equal(isBranchScoped(null), false);
});
