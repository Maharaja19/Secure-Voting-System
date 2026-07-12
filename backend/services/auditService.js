const AuditLog = require('../models/AuditLog');

// Log an audit event (non-blocking)
const logAuditEvent = async (userId, role, action, resourceId = null, resourceModel = null, req = null, metadata = {}) => {
  try {
    // Extract IP address from request
    const ipAddress = req?.headers['x-forwarded-for'] || 
                     req?.connection?.remoteAddress || 
                     req?.socket?.remoteAddress ||
                     req?.connection?.socket?.remoteAddress ||
                     '127.0.0.1';

    // Extract user agent from request
    const userAgent = req?.headers['user-agent'] || 'Unknown';

    // Prepare audit log data
    const auditData = {
      userId,
      role,
      action,
      ipAddress,
      userAgent,
      metadata: {
        ...metadata,
        sessionId: req?.session?.id || null,
        timestamp: new Date().toISOString()
      }
    };

    // Add resource reference if provided
    if (resourceId && resourceModel) {
      auditData.resourceId = resourceId;
      auditData.resourceModel = resourceModel;
    }

    // Create audit log entry (fire and forget - non-blocking)
    const auditLog = new AuditLog(auditData);
    
    // Run in background to not block the main request
    auditLog.save().catch(error => {
      console.error('Error saving audit log:', error);
      // Don't throw error as this would block the main request
    });

  } catch (error) {
    console.error('Error in audit logging:', error);
    // Don't throw error as this would block the main request
  }
};

// Get audit logs for a specific user
const getUserAuditLogs = async (userId, limit = 50, page = 1) => {
  try {
    const skip = (page - 1) * limit;
    const logs = await AuditLog.find({ userId })
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit)
      .populate('resourceId', 'name email title');
    
    const total = await AuditLog.countDocuments({ userId });
    
    return {
      logs,
      total,
      page,
      totalPages: Math.ceil(total / limit)
    };
  } catch (error) {
    console.error('Error retrieving user audit logs:', error);
    throw error;
  }
};

// Get audit logs by action type
const getAuditLogsByAction = async (action, limit = 50, page = 1) => {
  try {
    const skip = (page - 1) * limit;
    const logs = await AuditLog.find({ action })
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit)
      .populate('resourceId', 'name email title')
      .populate('userId', 'name email');
    
    const total = await AuditLog.countDocuments({ action });
    
    return {
      logs,
      total,
      page,
      totalPages: Math.ceil(total / limit)
    };
  } catch (error) {
    console.error('Error retrieving audit logs by action:', error);
    throw error;
  }
};

// Get audit logs by time range
const getAuditLogsByTimeRange = async (startDate, endDate, limit = 50, page = 1) => {
  try {
    const skip = (page - 1) * limit;
    const logs = await AuditLog.find({
      timestamp: {
        $gte: startDate,
        $lte: endDate
      }
    })
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit)
      .populate('resourceId', 'name email title')
      .populate('userId', 'name email');
    
    const total = await AuditLog.countDocuments({
      timestamp: {
        $gte: startDate,
        $lte: endDate
      }
    });
    
    return {
      logs,
      total,
      page,
      totalPages: Math.ceil(total / limit)
    };
  } catch (error) {
    console.error('Error retrieving audit logs by time range:', error);
    throw error;
  }
};

// Get recent security events
const getRecentSecurityEvents = async (hours = 24) => {
  try {
    const pastTime = new Date(Date.now() - (hours * 60 * 60 * 1000));
    const securityActions = ['commissioner_login', 'excel_upload', 'result_publish', 'report_download'];
    
    const logs = await AuditLog.find({
      action: { $in: securityActions },
      timestamp: { $gte: pastTime }
    })
      .sort({ timestamp: -1 })
      .limit(100)
      .populate('userId', 'name email');
    
    return logs;
  } catch (error) {
    console.error('Error retrieving recent security events:', error);
    throw error;
  }
};

module.exports = {
  logAuditEvent,
  getUserAuditLogs,
  getAuditLogsByAction,
  getAuditLogsByTimeRange,
  getRecentSecurityEvents
};