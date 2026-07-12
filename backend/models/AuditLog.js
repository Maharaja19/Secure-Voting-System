const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ElectionCommissioner', // Initially designed for commissioner, but can be extended
    required: true,
    index: true
  },
  role: {
    type: String,
    required: true,
    enum: ['commissioner', 'voter'],
    index: true
  },
  action: {
    type: String,
    required: true,
    enum: [
      'commissioner_login',
      'election_create',
      'election_update',
      'excel_upload',
      'result_publish',
      'report_download',
      'user_create',
      'user_delete',
      'config_update',
      'security_event'
    ],
    index: true
  },
  resourceId: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'resourceModel', // Dynamic reference based on resourceModel
    index: true
  },
  resourceModel: {
    type: String,
    enum: ['Election', 'Voter', 'ElectionCommissioner', 'Vote', 'File']
  },
  ipAddress: {
    type: String,
    required: true
  },
  userAgent: {
    type: String
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed, // Flexible field for additional data
    default: {}
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  }
});

// Compound index for efficient querying
auditLogSchema.index({ userId: 1, timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });
auditLogSchema.index({ timestamp: -1 }); // For time-based queries

module.exports = mongoose.model('AuditLog', auditLogSchema);