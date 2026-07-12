# AI-Powered Secure Voting System

A comprehensive full-stack web application for conducting secure, transparent, and accessible online elections with AI-powered facial verification and liveness detection.

## Live Application

- **Frontend**: https://d3uiapcq065by7.cloudfront.net
- **API Health**: https://d3uiapcq065by7.cloudfront.net/api/health
- **ML Health**: https://d3uiapcq065by7.cloudfront.net/ml/health

## Features

- Role-based authentication system (Admin, Voter, Election Commissioner)
- Google OAuth integration for secure login
- AI-powered facial verification using deep learning
- Liveness detection to prevent spoofing attacks
- Real-time election management and monitoring
- Secure vote casting with audit trails
- Comprehensive reporting and analytics dashboard
- Multi-factor authentication support
- Email notifications and alerts
- Responsive web interface for all devices

## Technology Stack

### Frontend
- React 18.x with Vite build tool
- TailwindCSS for styling
- Axios for API communication
- React Context API for state management

### Backend
- Node.js 18.x LTS
- Express.js 4.x
- MongoDB Atlas (cloud-hosted MongoDB)
- Passport.js with JWT strategy
- PM2 for production process management

### ML Service
- Python Flask 2.x
- face_recognition library (dlib-based)
- OpenCV (cv2) for image processing
- Gunicorn WSGI server

### Infrastructure
- AWS S3 for static asset hosting
- AWS CloudFront for CDN
- AWS EC2 for backend and ML services
- MongoDB Atlas for database
- Nginx as reverse proxy

## Project Structure

```
Voting-System/
├── frontend/              # React + Vite frontend
├── backend/               # Express + Node.js backend
├── ml-service/            # Python Flask ML service
├── deployment/            # Deployment assets and documentation
├── nginx/                 # Nginx configurations
├── scripts/               # Deployment and operational scripts
├── docs/                  # Documentation
├── logs/                  # Log files
├── uploads/               # File upload directory
└── reports/               # PDF reports directory
```

## Quick Start

### Prerequisites
- Node.js 18.x or higher
- Python 3.10 or higher
- MongoDB Atlas account
- Google OAuth credentials

### Installation

1. Clone the repository
```bash
git clone <repository-url>
cd Voting-System
```

2. Backend setup
```bash
cd backend
npm install
cp .env.example .env
# Update .env with your credentials
npm start
```

3. ML service setup
```bash
cd ml-service
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Update .env with your credentials
python face_api.py
```

4. Frontend setup
```bash
cd frontend
npm install
cp .env.example .env
# Update .env with your API URL
npm run dev
```

## Environment Variables

### Frontend (.env)
```
VITE_API_URL=/api
VITE_ML_URL=/ml
VITE_APP_TITLE=Secure Campus Voting System
```

### Backend (.env)
```
PORT=5000
NODE_ENV=production
MONGODB_URI=mongodb+srv://...
JWT_SECRET=your-secret
SESSION_SECRET=your-secret
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret
GOOGLE_CALLBACK_URL=https://d3uiapcq065by7.cloudfront.net/auth/google/callback
ML_SERVICE_URL=http://localhost:5001
```

### ML Service (.env)
```
FLASK_ENV=production
FLASK_APP=face_api.py
SECRET_KEY=your-secret
BACKEND_URL=http://localhost:5000
ALLOWED_ORIGINS=https://d3uiapcq065by7.cloudfront.net
```

## Deployment

For detailed deployment instructions, see:
- [Deployment Handbook](DEPLOYMENT_HANDBOOK.md)
- [AWS Deployment Guide](docs/AWS_DEPLOYMENT_GUIDE.md)
- [Production Checklist](docs/PRODUCTION_CHECKLIST.md)

## Architecture

The application follows a microservices-inspired architecture:

```
User → CloudFront → S3 (Frontend)
                  → EC2 Backend (Express.js)
                  → EC2 ML Service (Flask)
                  → MongoDB Atlas
```

CloudFront behaviors:
- **Default (*)** → S3 origin (React frontend)
- **/api/*** → Backend origin (Express.js)
- **/ml/*** → ML service origin (Flask)

## Security

- JWT token authentication
- Google OAuth integration
- HTTPS enforced
- Security headers (Helmet.js)
- Rate limiting
- Input validation and sanitization
- CORS configuration
- Environment variable separation

## Documentation

- [Deployment Handbook](DEPLOYMENT_HANDBOOK.md) - Complete deployment guide
- [API Documentation](API_DOCUMENTATION.md) - API endpoints and usage
- [System Architecture](SYSTEM_ARCHITECTURE.md) - Technical architecture details
- [Security Report](SECURITY_VALIDATION_REPORT.md) - Security configurations

## License

This project is proprietary software. All rights reserved.

## Support

For deployment issues, refer to the [Deployment Handbook](DEPLOYMENT_HANDBOOK.md) or contact the development team.

---

**Live Application**: https://d3uiapcq065by7.cloudfront.net