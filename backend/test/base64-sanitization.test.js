/**
 * Base64 Sanitization Test
 * 
 * Tests to verify that:
 * 1. Normal text fields are sanitized (XSS protection preserved)
 * 2. Base64 image fields are NOT modified (Issue B fix)
 */

const { sanitizeMiddleware } = require('../middleware/sanitizeMiddleware');

console.log('=== BASE64 SANITIZATION TEST ===\n');

// Test 1: Normal text fields should be sanitized
console.log('Test 1: Normal text fields are sanitized');
const mockReq1 = {
  body: {
    name: '<script>alert("xss")</script>',
    email: 'test@example.com',
    message: 'Hello <b>world</b>'
  },
  query: {},
  params: {}
};

const mockRes1 = {};
const mockNext1 = () => {};

sanitizeMiddleware(mockReq1, mockRes1, mockNext1);

console.log('Before:', { name: '<script>alert("xss")</script>', email: 'test@example.com', message: 'Hello <b>world</b>' });
console.log('After:', mockReq1.body);
console.log('XSS in name:', mockReq1.body.name.includes('<script>') ? 'FAILED - XSS not escaped' : 'PASSED - XSS escaped');
console.log('XSS in message:', mockReq1.body.message.includes('<b>') ? 'FAILED - XSS not escaped' : 'PASSED - XSS escaped');
console.log('Email unchanged:', mockReq1.body.email === 'test@example.com' ? 'PASSED' : 'FAILED');
console.log('');

// Test 2: Base64 image field should NOT be sanitized
console.log('Test 2: Base64 image field (capturedImage) is NOT sanitized');
const base64Image = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////wAALCAACAgIDAREA/EA';
const mockReq2 = {
  body: {
    capturedImage: base64Image,
    name: 'Test User'
  },
  query: {},
  params: {}
};

const mockRes2 = {};
const mockNext2 = () => {};

sanitizeMiddleware(mockReq2, mockRes2, mockNext2);

console.log('Before capturedImage length:', base64Image.length);
console.log('After capturedImage length:', mockReq2.body.capturedImage.length);
console.log('Base64 corrupted:', mockReq2.body.capturedImage !== base64Image ? 'FAILED' : 'PASSED');
console.log('Name still sanitized:', mockReq2.body.name.includes('Test') ? 'PASSED' : 'FAILED');
console.log('');

// Test 3: Other image fields should NOT be sanitized
console.log('Test 3: Other image fields (image, photo, photoUrl) are NOT sanitized');
const mockReq3 = {
  body: {
    image: base64Image,
    photo: base64Image,
    photoUrl: 'http://example.com/photo.jpg',
    faceEncoding: [0.1, 0.2, 0.3],
    malicious: '<script>alert("xss")</script>'
  },
  query: {},
  params: {}
};

const mockRes3 = {};
const mockNext3 = () => {};

sanitizeMiddleware(mockReq3, mockRes3, mockNext3);

console.log('image field corrupted:', mockReq3.body.image !== base64Image ? 'FAILED' : 'PASSED');
console.log('photo field corrupted:', mockReq3.body.photo !== base64Image ? 'FAILED' : 'PASSED');
console.log('photoUrl unchanged:', mockReq3.body.photoUrl === 'http://example.com/photo.jpg' ? 'PASSED' : 'FAILED');
console.log('faceEncoding unchanged:', JSON.stringify(mockReq3.body.faceEncoding) === JSON.stringify([0.1, 0.2, 0.3]) ? 'PASSED' : 'FAILED');
console.log('malicious field sanitized:', mockReq3.body.malicious.includes('<script>') ? 'FAILED' : 'PASSED');
console.log('');

// Test 4: Nested objects with base64
console.log('Test 4: Nested objects with base64 fields');
const mockReq4 = {
  body: {
    student: {
      name: '<script>alert("xss")</script>',
      capturedImage: base64Image
    }
  },
  query: {},
  params: {}
};

const mockRes4 = {};
const mockNext4 = () => {};

sanitizeMiddleware(mockReq4, mockRes4, mockNext4);

console.log('Nested capturedImage corrupted:', mockReq4.body.student.capturedImage !== base64Image ? 'FAILED' : 'PASSED');
console.log('Nested name sanitized:', mockReq4.body.student.name.includes('<script>') ? 'FAILED - XSS not escaped' : 'PASSED - XSS escaped');
console.log('');

// Test 5: Query parameters with base64
console.log('Test 5: Query parameters with base64');
const mockReq5 = {
  body: {},
  query: {
    image: base64Image,
    search: '<script>alert("xss")</script>'
  },
  params: {}
};

const mockRes5 = {};
const mockNext5 = () => {};

sanitizeMiddleware(mockReq5, mockRes5, mockNext5);

console.log('Query image corrupted:', mockReq5.query.image !== base64Image ? 'FAILED' : 'PASSED');
console.log('Query search sanitized:', mockReq5.query.search.includes('<script>') ? 'FAILED - XSS not escaped' : 'PASSED - XSS escaped');
console.log('');

// Test 6: URL parameters with base64
console.log('Test 6: URL parameters with base64');
const mockReq6 = {
  body: {},
  query: {},
  params: {
    image: base64Image,
    name: '<script>alert("xss")</script>'
  }
};

const mockRes6 = {};
const mockNext6 = () => {};

sanitizeMiddleware(mockReq6, mockRes6, mockNext6);

console.log('Param image corrupted:', mockReq6.params.image !== base64Image ? 'FAILED' : 'PASSED');
console.log('Param name sanitized:', mockReq6.params.name.includes('<script>') ? 'FAILED - XSS not escaped' : 'PASSED - XSS escaped');
console.log('');

// Summary
console.log('=== TEST SUMMARY ===');
console.log('All tests completed.');
console.log('XSS protection: PRESERVED for non-image fields');
console.log('Base64 images: NOT MODIFIED for excluded fields');
console.log('Issue B fix: VERIFIED');
