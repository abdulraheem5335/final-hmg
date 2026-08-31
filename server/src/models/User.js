const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const env = require('../config/env');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.'],
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['superadmin', 'admin', 'staff'], default: 'admin' },
    // The single branch this account is scoped to. Required for 'admin'
    // (branch admin) and 'staff' accounts; must be absent for
    // 'superadmin', which sees/acts on every branch. Enforced below via
    // a pre-validate hook rather than a bare `required: true` because
    // the requirement is conditional on `role`.
    branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', default: null },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, select: false },
  },
  { timestamps: true }
);

userSchema.pre('validate', function enforceBranchScoping(next) {
  if (this.role === 'superadmin') {
    if (this.branch) {
      return next(new Error('A superadmin account must not have a branch attached (it already sees every branch).'));
    }
  } else if (!this.branch) {
    return next(new Error(`A "${this.role}" account must be attached to exactly one branch.`));
  }
  next();
});

userSchema.methods.setPassword = async function setPassword(plainPassword) {
  this.passwordHash = await bcrypt.hash(plainPassword, env.bcryptSaltRounds);
};

userSchema.methods.comparePassword = function comparePassword(plainPassword) {
  return bcrypt.compare(plainPassword, this.passwordHash);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  // `branch` may be a bare ObjectId (not populated) or a populated Branch
  // subdocument, depending on how the caller fetched this user. Normalize
  // both shapes so the frontend always gets either null or {id, name}.
  let branch = null;
  if (this.branch) {
    branch = this.branch.name ? { id: this.branch._id, name: this.branch.name } : { id: this.branch };
  }

  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    branch,
    isActive: this.isActive,
    lastLoginAt: this.lastLoginAt,
  };
};

module.exports = mongoose.model('User', userSchema);
