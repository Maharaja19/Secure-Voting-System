const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const rateLimit = require('./rateLimit');
const requestLogger = require('./requestLogger');

const app = express();
const PORT = process.env.GATEWAY_PORT || 8000;
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:5000';

// Trust proxy for correct IP detection behind reverse proxies
app.set('trust proxy', true);

// Apply middleware
app.use(requestLogger);
app.use(rateLimit);

// Proxy middleware for API routes
const apiProxy = createProxyMiddleware({
  target: BACKEND_URL,
  changeOrigin: true,
  proxyTimeout: 10000,
  timeout: 10000,
  pathRewrite: {
    '^/api': '', // Remove /api prefix when forwarding to backend
  },
  onProxyReq: (proxyReq, req, res) => {
    console.log(`Forwarding ${req.method} request to ${BACKEND_URL}${req.url}`);
  },
  onProxyRes: (proxyRes, req, res) => {
    console.log(`Received response with status ${proxyRes.statusCode} from ${BACKEND_URL}${req.url}`);
  }
});

// Route all API requests to backend
app.use('/api', apiProxy);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'Gateway is running', timestamp: new Date().toISOString() });
});

// Catch-all for non-API routes (forward to backend)
app.use('*', (req, res) => {
  // Forward everything else to backend as well
  apiProxy(req, res, () => {
    res.status(404).json({ message: 'Route not found' });
  });
});

app.listen(PORT, () => {
  console.log(`API Gateway listening on port ${PORT}`);
  console.log(`Forwarding requests to: ${BACKEND_URL}`);
});

module.exports = app;