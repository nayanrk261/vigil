const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    url: {
      type: String,
      required: true,
      maxlength: 2048,
    },
    method: {
      type: String,
      enum: ['GET', 'HEAD'],
      default: 'GET',
    },
    expectedStatus: {
      type: Number,
      min: 100,
      max: 599,
      default: 200,
    },
    intervalSec: {
      type: Number,
      min: 30,
      max: 86400,
      default: 60,
    },
    timeoutMs: {
      type: Number,
      min: 1,
      max: 30000,
      default: 5000,
    },
    failThreshold: {
      type: Number,
      min: 1,
      max: 10,
      default: 3,
    },
    active: {
      type: Boolean,
      default: true,
    },
    demo: {
      type: Boolean,
      default: false,
    },
    state: {
      type: String,
      enum: ['unknown', 'up', 'down'],
      default: 'unknown',
    },
    consecutiveFailures: {
      type: Number,
      default: 0,
    },
    consecutiveSuccesses: {
      type: Number,
      default: 0,
    },
    lastCheckedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Service || mongoose.model('Service', serviceSchema);
