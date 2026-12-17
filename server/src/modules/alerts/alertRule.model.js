const mongoose = require('mongoose');

const alertRuleSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    channel: {
      type: String,
      enum: ['email', 'webhook'],
      required: true,
    },
    target: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2048,
    },
    minSeverity: {
      type: String,
      enum: ['minor', 'major', 'critical'],
      default: 'minor',
    },
    events: {
      type: [String],
      enum: ['opened', 'reopened', 'resolved'],
      default: ['opened', 'reopened', 'resolved'],
    },
    active: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

alertRuleSchema.index({ project: 1, user: 1, active: 1 });

module.exports = mongoose.models.AlertRule || mongoose.model('AlertRule', alertRuleSchema);
