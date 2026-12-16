const mongoose = require('mongoose');

const configuredRetentionDays = Number.parseInt(process.env.CHECK_RETENTION_DAYS, 10);
const retentionDays =
  Number.isInteger(configuredRetentionDays) && configuredRetentionDays > 0
    ? configuredRetentionDays
    : 7;

const checkSchema = new mongoose.Schema({
  service: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Service',
    required: true,
  },
  status: {
    type: String,
    enum: ['up', 'down'],
    required: true,
  },
  statusCode: {
    type: Number,
    default: null,
  },
  responseMs: {
    type: Number,
    required: true,
  },
  error: {
    type: String,
    default: null,
  },
  checkedAt: {
    type: Date,
    default: Date.now,
  },
});

checkSchema.index({ service: 1, checkedAt: -1 });
checkSchema.index({ checkedAt: 1 }, { expireAfterSeconds: retentionDays * 24 * 60 * 60 });

module.exports = mongoose.models.Check || mongoose.model('Check', checkSchema);
