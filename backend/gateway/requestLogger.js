const fs = require('fs');
const path = require('path');

// Create logs directory if it doesn't exist
const logsDir = path.join(__dirname, '../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Function to format date for logging
const formatDate = () => {
  const now = new Date();
  return now.toISOString();
};

// Function to get client IP address
const getClientIP = (req) => {
  return req.headers['x-forwarded-for'] || 
         req.connection.remoteAddress || 
         req.socket.remoteAddress ||
         (req.connection.socket ? req.connection.socket.remoteAddress : null);
};

// Custom logger middleware
const requestLogger = (req, res, next) => {
  const startTime = Date.now();
  const clientIP = getClientIP(req);
  
  // Log incoming request
  const logEntry = {
    timestamp: formatDate(),
    method: req.method,
    url: req.url,
    ip: clientIP,
    userAgent: req.headers['user-agent'],
    contentType: req.headers['content-type'],
  };
  
  console.log(`[REQUEST] ${logEntry.timestamp} - ${logEntry.method} ${logEntry.url} from ${logEntry.ip}`);
  
  // Log to file
  const logMessage = `[${logEntry.timestamp}] ${logEntry.method} ${logEntry.url} | IP: ${logEntry.ip} | UA: ${logEntry.userAgent}\n`;
  fs.appendFileSync(path.join(logsDir, 'requests.log'), logMessage);
  
  // Capture response details when response is finished (safer approach)
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    const statusCode = res.statusCode;
    
    console.log(`[RESPONSE] ${formatDate()} - ${logEntry.method} ${logEntry.url} -> ${statusCode} (${duration}ms)`);
    
    // Log response to file
    const responseLogMessage = `[${formatDate()}] ${logEntry.method} ${logEntry.url} -> ${statusCode} | Duration: ${duration}ms\n`;
    fs.appendFileSync(path.join(logsDir, 'responses.log'), responseLogMessage);
  });
  
  next();
};

module.exports = requestLogger;