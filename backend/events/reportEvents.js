const eventBus = require('./eventBus');

// Event types for reporting
const REPORT_EVENTS = {
  REPORT_GENERATED: 'report.generated',
  REPORT_FAILED: 'report.failed',
  ANALYTICS_READY: 'analytics.ready',
  STATS_UPDATED: 'stats.updated',
  REPORT_DOWNLOADED: 'report.downloaded'
};

// Emit event when a report is successfully generated
const emitReportGenerated = (reportData) => {
  eventBus.emitWithMetadata(REPORT_EVENTS.REPORT_GENERATED, {
    reportId: reportData.reportId,
    electionId: reportData.electionId,
    reportType: reportData.type || 'election_results',
    filePath: reportData.filePath,
    fileSize: reportData.fileSize,
    timestamp: reportData.timestamp || new Date().toISOString(),
    generatedBy: reportData.generatedBy
  }, {
    source: 'reporting_service',
    severity: 'info'
  });
};

// Emit event when a report generation fails
const emitReportFailed = (errorData) => {
  eventBus.emitWithMetadata(REPORT_EVENTS.REPORT_FAILED, {
    electionId: errorData.electionId,
    reportType: errorData.type,
    error: errorData.error,
    timestamp: new Date().toISOString(),
    attemptedBy: errorData.attemptedBy
  }, {
    source: 'reporting_service',
    severity: 'error'
  });
};

// Emit event when analytics are ready
const emitAnalyticsReady = (analyticsData) => {
  eventBus.emitWithMetadata(REPORT_EVENTS.ANALYTICS_READY, {
    electionId: analyticsData.electionId,
    analyticsId: analyticsData.analyticsId,
    voterTurnout: analyticsData.voterTurnout,
    participationStats: analyticsData.participationStats,
    candidateStats: analyticsData.candidateStats,
    timestamp: new Date().toISOString()
  }, {
    source: 'analytics_service',
    severity: 'info'
  });
};

// Emit event when statistics are updated
const emitStatsUpdated = (statsData) => {
  eventBus.emitWithMetadata(REPORT_EVENTS.STATS_UPDATED, {
    electionId: statsData.electionId,
    updatedStats: statsData.stats,
    updateReason: statsData.reason || 'automatic_update',
    timestamp: new Date().toISOString()
  }, {
    source: 'stats_service',
    severity: 'info'
  });
};

// Emit event when a report is downloaded
const emitReportDownloaded = (downloadData) => {
  eventBus.emitWithMetadata(REPORT_EVENTS.REPORT_DOWNLOADED, {
    reportId: downloadData.reportId,
    electionId: downloadData.electionId,
    downloaderId: downloadData.downloaderId,
    downloadTime: new Date().toISOString(),
    ipAddress: downloadData.ipAddress,
    userAgent: downloadData.userAgent
  }, {
    source: 'reporting_service',
    severity: 'info'
  });
};

// Export all event emitters and event types
module.exports = {
  REPORT_EVENTS,
  emitReportGenerated,
  emitReportFailed,
  emitAnalyticsReady,
  emitStatsUpdated,
  emitReportDownloaded
};