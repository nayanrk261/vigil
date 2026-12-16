const mongoose = require('mongoose');

const timelineEntrySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['opened', 'acknowledged', 'assigned', 'note', 'monitoring', 'reopened', 'resolved'],
      required: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    message: {
      type: String,
      required: true,
    },
    at: {
      type: Date,
      required: true,
    },
    check: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Check',
    },
  },
  { _id: false }
);

const incidentSchema = new mongoose.Schema(
  {
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['open', 'acknowledged', 'monitoring', 'resolved'],
      required: true,
      default: 'open',
    },
    severity: {
      type: String,
      enum: ['minor', 'major', 'critical'],
      required: true,
      default: 'major',
    },
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    openedAt: {
      type: Date,
      default: Date.now,
    },
    acknowledgedAt: {
      type: Date,
    },
    resolvedAt: {
      type: Date,
    },
    lastFailureAt: {
      type: Date,
    },
    failureCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    timeline: {
      type: [timelineEntrySchema],
      default: [],
    },
  },
  { timestamps: true }
);

incidentSchema.index(
  { service: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);

module.exports = mongoose.models.Incident || mongoose.model('Incident', incidentSchema);
