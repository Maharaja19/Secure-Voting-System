# Face Recognition Service for Secure Campus Voting System

This is a Python Flask-based face recognition API that provides face verification services for the Secure Campus Voting System.

## Features

- Face detection and encoding generation
- Face verification with configurable similarity threshold
- Support for base64-encoded images
- Fast processing (~200ms response time)
- CORS enabled for cross-origin requests

## Requirements

- Python 3.8 or higher
- CMake (for dlib installation)
- Compatible C++ compiler

## Installation

### Windows

1. **Install Visual C++ Build Tools** (required for dlib):
   - Download from: https://visualstudio.microsoft.com/visual-cpp-build-tools/
   - Install "Desktop development with C++" workload

2. **Install CMake**:
   ```bash
   pip install cmake
   ```

3. **Install dependencies**:
   ```bash
   cd ml-service
   pip install -r requirements.txt
   ```

### macOS

```bash
cd ml-service
brew install cmake
pip install -r requirements.txt
```

### Linux (Ubuntu/Debian)

```bash
sudo apt-get update
sudo apt-get install -y build-essential cmake libopenblas-dev
cd ml-service
pip install -r requirements.txt
```

## Running the Service

### Development Mode

```bash
python face_api.py
```

The service will start on `http://localhost:5001`

### Production Mode (with Gunicorn)

```bash
gunicorn -w 4 -b 0.0.0.0:5001 face_api:app
```

## API Endpoints

### Health Check
```
GET /health
```

Response:
```json
{
  "status": "healthy",
  "service": "face-recognition-api",
  "timestamp": "2024-01-01T00:00:00Z"
}
```

### Verify Face
```
POST /verify-face
Content-Type: application/json

{
  "capturedImage": "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
  "storedEncoding": [0.1, 0.2, ..., 0.9]
}
```

Response:
```json
{
  "verified": true,
  "confidence": 0.85,
  "distance": 0.42,
  "threshold": 0.6,
  "processingTimeMs": 185.34,
  "message": "Face verified successfully"
}
```

### Generate Face Encoding
```
POST /encode-face
Content-Type: application/json

{
  "image": "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
}
```

Response:
```json
{
  "encoding": [0.1, 0.2, ..., 0.9],
  "message": "Face encoding generated successfully",
  "processingTimeMs": 156.78
}
```

## Configuration

Environment variables (optional):

- `PORT`: Port to run the service (default: 5001)
- `FACE_SIMILARITY_THRESHOLD`: Similarity threshold for verification (default: 0.6)
- `FLASK_DEBUG`: Enable debug mode (default: false)

Example:
```bash
export PORT=5001
export FACE_SIMILARITY_THRESHOLD=0.6
```

## Integration with Node.js Backend

The Node.js backend communicates with this service via HTTP requests:

```javascript
const response = await axios.post(
  'http://localhost:5001/verify-face',
  {
    capturedImage: base64Image,
    storedEncoding: student.faceEncoding
  }
);
```

## Troubleshooting

### dlib Installation Issues

If you encounter issues installing dlib:

**Windows:**
- Ensure Visual C++ Build Tools are installed
- Run as Administrator
- Try: `pip install dlib --global-option=build_ext --global-option="-I C:\path\to\boost"`

**macOS:**
```bash
brew install boost
CFLAGS=-I$(brew --prefix boost)/include \
LDFLAGS=-L$(brew --prefix boost)/lib \
pip install dlib
```

**Linux:**
```bash
sudo apt-get install libdlib-dev
pip install dlib
```

### Camera Access Issues

- Ensure browser has camera permissions
- Use HTTPS in production (camera requires secure context)
- Test with different browsers

### Performance Issues

- Reduce image resolution before sending
- Use GPU acceleration if available
- Increase server resources

## Security Notes

- Never store raw face images - only store encodings
- Use HTTPS in production
- Implement rate limiting
- Log all verification attempts
- Set appropriate session expiry times

## License

Part of the Secure Campus Voting System.
