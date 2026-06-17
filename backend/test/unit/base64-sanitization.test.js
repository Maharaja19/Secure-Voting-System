const { sanitizeMiddleware } = require('../../middleware/sanitizeMiddleware');

describe('Base64 and HTML Sanitization Middleware', () => {
  test('should sanitize normal text fields (escape HTML characters)', () => {
    const mockReq = {
      body: {
        name: '<script>alert("xss")</script>',
        email: 'test@example.com',
        message: 'Hello <b>world</b>'
      },
      query: {},
      params: {}
    };
    const mockRes = {};
    const mockNext = jest.fn();

    sanitizeMiddleware(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockReq.body.name).not.toContain('<script>');
    expect(mockReq.body.name).toContain('&lt;');
    expect(mockReq.body.message).not.toContain('<b>');
    expect(mockReq.body.email).toBe('test@example.com');
  });

  test('should not sanitize/corrupt base64 image payloads', () => {
    const base64Image = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////wAALCAACAgIDAREA/EA';
    const mockReq = {
      body: {
        capturedImage: base64Image,
        name: 'Test User'
      },
      query: {},
      params: {}
    };
    const mockRes = {};
    const mockNext = jest.fn();

    sanitizeMiddleware(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockReq.body.capturedImage).toBe(base64Image);
    expect(mockReq.body.name).toBe('Test User');
  });

  test('should not sanitize other excluded fields', () => {
    const base64Image = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////wAALCAACAgIDAREA/EA';
    const mockReq = {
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
    const mockRes = {};
    const mockNext = jest.fn();

    sanitizeMiddleware(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockReq.body.image).toBe(base64Image);
    expect(mockReq.body.photo).toBe(base64Image);
    expect(mockReq.body.photoUrl).toBe('http://example.com/photo.jpg');
    expect(mockReq.body.faceEncoding).toEqual([0.1, 0.2, 0.3]);
    expect(mockReq.body.malicious).not.toContain('<script>');
  });

  test('should not sanitize base64 inside nested objects', () => {
    const base64Image = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////wAALCAACAgIDAREA/EA';
    const mockReq = {
      body: {
        student: {
          name: '<script>alert("xss")</script>',
          capturedImage: base64Image
        }
      },
      query: {},
      params: {}
    };
    const mockRes = {};
    const mockNext = jest.fn();

    sanitizeMiddleware(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockReq.body.student.capturedImage).toBe(base64Image);
    expect(mockReq.body.student.name).not.toContain('<script>');
  });

  test('should handle queries and parameters', () => {
    const base64Image = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////wAALCAACAgIDAREA/EA';
    const mockReq = {
      body: {},
      query: {
        image: base64Image,
        search: '<script>alert("xss")</script>'
      },
      params: {
        image: base64Image,
        name: '<script>alert("xss")</script>'
      }
    };
    const mockRes = {};
    const mockNext = jest.fn();

    sanitizeMiddleware(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockReq.query.image).toBe(base64Image);
    expect(mockReq.query.search).not.toContain('<script>');
    expect(mockReq.params.image).toBe(base64Image);
    expect(mockReq.params.name).not.toContain('<script>');
  });

  test('should preserve OAuth callback query parameters so auth code is not corrupted', () => {
    const mockReq = {
      originalUrl: '/api/auth/google/callback?code=4%2F0AfJohXnExampleCode%3D&state=abc123',
      path: '/api/auth/google/callback',
      body: {},
      query: {
        code: '4/0AfJohXnExampleCode=',
        state: 'abc123'
      },
      params: {}
    };
    const mockRes = {};
    const mockNext = jest.fn();

    sanitizeMiddleware(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockReq.query.code).toBe('4/0AfJohXnExampleCode=');
    expect(mockReq.query.state).toBe('abc123');
  });
});
