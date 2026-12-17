const mongoose = require('mongoose');

const configuredRetentionDays = Number.parseInt(process.env.ALERT_DELIVERY_RETENTION_DAYS, 10);
const retentionDays =
  Number.isInteger(configuredRetentionDays) && configuredRetentionDays > 0
    ? configuredRetentionDays
    : 30;

const alertDeliverySchema = new mongoose.Schema({
  rule: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AlertRule',
    required: true,
  },
  incident: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Incident',
    required: true,
  },
  event: {
    type: String,
    enum: ['opened', 'reopened', 'resolved'],
    required: true,
  },
  eventKey: {
    type: String,
    required: true,
  },
  attempt: {
    type: Number,
    min: 1,
    required: true,
  },
  status: {
    type: String,
    enum: ['sent', 'failed'],
    required: true,
  },
  error: {
    type: String,
    default: null,
  },
  at: {
    type: Date,
    default: Date.now,
  },
});

alertDeliverySchema.index({ rule: 1, eventKey: 1, attempt: 1 }, { unique: true });
alertDeliverySchema.index({ at: 1 }, { expireAfterSeconds: retentionDays * 24 * 60 * 60 });

module.exports = mongoose.models.AlertDelivery || mongoose.model('AlertDelivery', alertDeliverySchema);
