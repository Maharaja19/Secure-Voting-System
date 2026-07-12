# API DOCUMENTATION
## Secure Campus Voting System

**API Version**: 1.0
**Base URL**: `https://d3uiapcq065by7.cloudfront.net/api` (production)
**Protocol**: HTTPS
**Content Type**: application/json
**Authentication**: JWT Bearer Token

---

# TABLE OF CONTENTS

1. [Authentication](#authentication)
2. [Election Commissioner APIs](#commissioner-apis)
3. [Voter APIs](#voter-apis)
4. [Election APIs](#election-apis)
5. [Voter APIs](#voter-apis)
6. [Face Recognition APIs](#face-recognition-apis)
7. [Python ML Service APIs](#python-ml-service-apis)
8. [Error Handling](#error-handling)
9. [Rate Limiting](#rate-limiting)
10. [Security Best Practices](#security-best-practices)

---

# AUTHENTICATION

## Overview
The API uses JWT (JSON Web Token) authentication for most endpoints. Some endpoints are public (login, election details), while others require authentication and authorization.

## Authentication Methods

### 1. JWT Token Authentication
- **Header**: `Authorization: Bearer <token>`
- **Token Expiry**: 24 hours
- **Token Structure**: 
  ```json
  {
    "userId": "ObjectId",
    "role": "voter|commissioner",
    "iat": 1234567890,
    "exp": 1234654290
  }
  ```

### 2. Session-Based Authentication
- Used for Google OAuth flow
- Cookie-based with express-session
- 24-hour cookie expiry

### 3. No Authentication
- Public endpoints (login, public election details)
- No token required

---

# COMMISSIONER APIs

## Login Election Commissioner

Login with email and password.

**Endpoint**: `POST /commissioner/login`  
**Authentication**: Not required  
**Role**: Not required

### Request

```http
POST /api/commissioner/login
Content-Type: application/json
```

```json
{
  "email": "commissioner@university.edu",
  "password": "securePassword123"
}
```

### Response (Success - 200)

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "role": "commissioner",
  "user": {
    "id": "64a1b2c3d4e5f6a7b8c9d0e1",
    "name": "Dr. John Smith",
    "email": "commissioner@university.edu"
  }
}
```

### Response (Error - 401)

```json
{
  "message": "Invalid email or password"
}
```

---

## Upload Excel File

Upload Excel file with voter data for bulk voter registration.

**Endpoint**: `POST /commissioner/upload`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
POST /api/commissioner/upload
Authorization: Bearer <token>
Content-Type: multipart/form-data
```

```form-data
file: voters.xlsx (Excel file)
```

### Excel Format

| Name | Email | Roll Number | Phone | Photo Path (optional) |
|------|-------|-------------|-------|----------------------|
| John Doe | john.doe@university.edu | 2023001 | +1234567890 | photos/john.jpg |
| Jane Smith | jane.smith@university.edu | 2023002 | +1234567891 | photos/jane.jpg |

### Response (Success - 200)

```json
{
  "message": "Voters imported successfully",
  "imported": 45,
  "failed": 2,
  "errors": [
    {
      "row": 3,
      "error": "Invalid email format"
    },
    {
      "row": 7,
      "error": "Duplicate roll number"
    }
  ]
}
```

### Response (Error - 400)

```json
{
  "message": "Invalid file format. Please upload an Excel file."
}
```

---

# VOTER APIs

## Voter Login

Login with email and referral code to receive OTP.

**Endpoint**: `POST /voter/login`  
**Authentication**: Not required  
**Role**: Not required

### Request

```http
POST /api/voter/login
Content-Type: application/json
```

```json
{
  "email": "john.doe@university.edu",
  "referralCode": "ELEC-2024-001"
}
```

### Response (Success - OTP Sent)

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "role": "voter",
  "user": {
    "id": "64a1b2c3d4e5f6a7b8c9d0e2",
    "name": "John Doe",
    "email": "john.doe@university.edu",
    "electionId": "64a1b2c3d4e5f6a7b8c9d0e3",
    "electionName": "Voter Council Election 2024",
    "message": "OTP sent to your email. Please check your inbox."
  }
}
```

### Response (Already Voted - 200)

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "role": "voter",
  "user": {
    "id": "64a1b2c3d4e5f6a7b8c9d0e2",
    "name": "John Doe",
    "email": "john.doe@university.edu",
    "electionId": "64a1b2c3d4e5f6a7b8c9d0e3",
    "electionName": "Voter Council Election 2024",
    "message": "You have already voted in this election",
    "alreadyVoted": true,
    "allowViewOnly": true
  }
}
```

### Response (Error - 403)

```json
{
  "message": "You are not registered for this election. Please contact your administrator."
}
```

### Response (Error - 403)

```json
{
  "message": "Invalid email domain for this election."
}
```

---

## Get Voter Profile

Get current voter profile information.

**Endpoint**: `GET /voter/profile`  
**Authentication**: Required (JWT)  
**Role**: Voter

### Request

```http
GET /api/voter/profile
Authorization: Bearer <token>
```

### Response (Success - 200)

```json
{
  "voterId": "64a1b2c3d4e5f6a7b8c9d0e2",
  "role": "voter"
}
```

---

# ELECTION APIs

## Create Election

Create a new election with posts and candidates.

**Endpoint**: `POST /election/create`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
POST /api/election/create
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "name": "Voter Council Election 2024",
  "posts": [
    {
      "postName": "President",
      "candidates": [
        {
          "name": "Alice Johnson"
        },
        {
          "name": "Bob Williams"
        }
      ]
    },
    {
      "postName": "Vice President",
      "candidates": [
        {
          "name": "Carol Davis"
        },
        {
          "name": "David Miller"
        }
      ]
    }
  ],
  "allowedDomain": "university.edu",
  "startTime": "2024-03-01T09:00:00.000Z",
  "endTime": "2024-03-02T17:00:00.000Z",
  "resultTime": "2024-03-02T18:00:00.000Z"
}
```

### Response (Success - 201)

```json
{
  "election": {
    "_id": "64a1b2c3d4e5f6a7b8c9d0e3",
    "name": "Voter Council Election 2024",
    "posts": [
      {
        "postName": "President",
        "candidates": [
          {
            "name": "Alice Johnson",
            "votes": 0
          },
          {
            "name": "Bob Williams",
            "votes": 0
          }
        ]
      }
    ],
    "referralCode": "ELEC-2024-001",
    "allowedDomain": "university.edu",
    "startTime": "2024-03-01T09:00:00.000Z",
    "endTime": "2024-03-02T17:00:00.000Z",
    "resultTime": "2024-03-02T18:00:00.000Z",
    "createdBy": "64a1b2c3d4e5f6a7b8c9d0e1",
    "status": "UPCOMING",
    "reportGenerated": false,
    "resultsEmailSent": false,
    "createdAt": "2024-02-15T10:30:00.000Z",
    "updatedAt": "2024-02-15T10:30:00.000Z"
  }
}
```

### Response (Error - 400)

```json
{
  "message": "Validation error",
  "errors": [
    {
      "field": "endTime",
      "message": "End time must be after start time"
    }
  ]
}
```

---

## Get Election Commissioner Elections

Get all elections created by the current commissioner.

**Endpoint**: `GET /election/votes`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
GET /api/election/votes
Authorization: Bearer <token>
```

### Response (Success - 200)

```json
{
  "elections": [
    {
      "_id": "64a1b2c3d4e5f6a7b8c9d0e3",
      "name": "Voter Council Election 2024",
      "posts": [
        {
          "postName": "President",
          "candidates": [
            {
              "name": "Alice Johnson",
              "votes": 150
            },
            {
              "name": "Bob Williams",
              "votes": 120
            }
          ]
        }
      ],
      "referralCode": "ELEC-2024-001",
      "status": "LIVE",
      "startTime": "2024-03-01T09:00:00.000Z",
      "endTime": "2024-03-02T17:00:00.000Z"
    }
  ]
}
```

---

## Cast Vote

Cast a single vote for a candidate.

**Endpoint**: `POST /election/vote`  
**Authentication**: Required (JWT)  
**Role**: Voter  
**Middleware**: timeMiddleware, otpMiddleware

### Request

```http
POST /api/election/vote
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "electionId": "64a1b2c3d4e5f6a7b8c9d0e3",
  "post": "President",
  "candidate": "Alice Johnson",
  "otp": "123456"
}
```

### Response (Success - 200)

```json
{
  "message": "Vote cast successfully",
  "vote": {
    "_id": "64a1b2c3d4e5f6a7b8c9d0e4",
    "voterId": "64a1b2c3d4e5f6a7b8c9d0e2",
    "electionId": "64a1b2c3d4e5f6a7b8c9d0e3",
    "post": "President",
    "candidate": "Alice Johnson",
    "timestamp": "2024-03-01T14:30:00.000Z"
  }
}
```

### Response (Error - 403 - Already Voted)

```json
{
  "message": "You have already voted for this post"
}
```

### Response (Error - 403 - Invalid OTP)

```json
{
  "message": "Invalid OTP"
}
```

### Response (Error - 403 - Voting Closed)

```json
{
  "message": "Voting is not allowed at this time"
}
```

---

## Batch Vote

Cast votes for multiple posts in a single request.

**Endpoint**: `POST /election/batch-vote`  
**Authentication**: Required (JWT)  
**Role**: Voter  
**Middleware**: timeMiddleware, otpMiddleware

### Request

```http
POST /api/election/batch-vote
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "electionId": "64a1b2c3d4e5f6a7b8c9d0e3",
  "votes": [
    {
      "post": "President",
      "candidate": "Alice Johnson"
    },
    {
      "post": "Vice President",
      "candidate": "Carol Davis"
    }
  ],
  "otp": "123456"
}
```

### Response (Success - 200)

```json
{
  "message": "Votes cast successfully",
  "votes": [
    {
      "_id": "64a1b2c3d4e5f6a7b8c9d0e4",
      "voterId": "64a1b2c3d4e5f6a7b8c9d0e2",
      "electionId": "64a1b2c3d4e5f6a7b8c9d0e3",
      "post": "President",
      "candidate": "Alice Johnson"
    },
    {
      "_id": "64a1b2c3d4e5f6a7b8c9d0e5",
      "voterId": "64a1b2c3d4e5f6a7b8c9d0e2",
      "electionId": "64a1b2c3d4e5f6a7b8c9d0e3",
      "post": "Vice President",
      "candidate": "Carol Davis"
    }
  ]
}
```

---

## Get Election Status

Get the current status of an election.

**Endpoint**: `GET /election/:electionId/status`  
**Authentication**: Required (JWT)  
**Role**: Voter or Election Commissioner

### Request

```http
GET /api/election/64a1b2c3d4e5f6a7b8c9d0e3/status
Authorization: Bearer <token>
```

### Response (Success - 200)

```json
{
  "status": "LIVE",
  "startTime": "2024-03-01T09:00:00.000Z",
  "endTime": "2024-03-02T17:00:00.000Z",
  "resultTime": "2024-03-02T18:00:00.000Z"
}
```

---

## Get Election Status with Voting Status

Get election status along with voter's voting eligibility.

**Endpoint**: `GET /election/:electionId/status-with-voting`  
**Authentication**: Required (JWT)  
**Role**: Voter

### Request

```http
GET /api/election/64a1b2c3d4e5f6a7b8c9d0e3/status-with-voting
Authorization: Bearer <token>
```

### Response (Success - 200)

```json
{
  "status": "LIVE",
  "canVote": true,
  "hasVoted": false,
  "votesCast": {}
}
```

### Response (Already Voted - 200)

```json
{
  "status": "LIVE",
  "canVote": false,
  "hasVoted": true,
  "votesCast": {
    "President": true
  }
}
```

---

## Get Election Results

Get election results (only available after resultTime).

**Endpoint**: `GET /election/:electionId/results`  
**Authentication**: Required (JWT)  
**Role**: Voter or Election Commissioner

### Request

```http
GET /api/election/64a1b2c3d4e5f6a7b8c9d0e3/results
Authorization: Bearer <token>
```

### Response (Success - 200)

```json
{
  "election": {
    "_id": "64a1b2c3d4e5f6a7b8c9d0e3",
    "name": "Voter Council Election 2024",
    "posts": [
      {
        "postName": "President",
        "candidates": [
          {
            "name": "Alice Johnson",
            "votes": 150
          },
          {
            "name": "Bob Williams",
            "votes": 120
          }
        ]
      }
    ]
  }
}
```

### Response (Error - 403 - Results Not Published)

```json
{
  "message": "Results are not yet published"
}
```

---

## Get Published Results

Get published election results (public endpoint).

**Endpoint**: `GET /election/:electionId/published-results`  
**Authentication**: Not required  
**Role**: Public

### Request

```http
GET /api/election/64a1b2c3d4e5f6a7b8c9d0e3/published-results
```

### Response (Success - 200)

```json
{
  "election": {
    "_id": "64a1b2c3d4e5f6a7b8c9d0e3",
    "name": "Voter Council Election 2024",
    "status": "RESULT_PUBLISHED",
    "posts": [...]
  },
  "results": {
    "totalVotes": 270,
    "totalVoters": 300,
    "participationRate": 0.9
  }
}
```

---

## Update Election Timeline

Update election timing.

**Endpoint**: `PUT /election/:electionId/timeline`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
PUT /api/election/64a1b2c3d4e5f6a7b8c9d0e3/timeline
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "startTime": "2024-03-01T10:00:00.000Z",
  "endTime": "2024-03-02T18:00:00.000Z",
  "resultTime": "2024-03-02T19:00:00.000Z"
}
```

### Response (Success - 200)

```json
{
  "election": {
    "_id": "64a1b2c3d4e5f6a7b8c9d0e3",
    "startTime": "2024-03-01T10:00:00.000Z",
    "endTime": "2024-03-02T18:00:00.000Z",
    "resultTime": "2024-03-02T19:00:00.000Z"
  }
}
```

---

## Update Election Posts

Update posts and candidates in an election.

**Endpoint**: `PUT /election/:electionId/posts`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
PUT /api/election/64a1b2c3d4e5f6a7b8c9d0e3/posts
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "posts": [
    {
      "postName": "President",
      "candidates": [
        {
          "name": "Alice Johnson"
        },
        {
          "name": "Bob Williams"
        },
        {
          "name": "Eve Brown"
        }
      ]
    }
  ]
}
```

### Response (Success - 200)

```json
{
  "election": {
    "_id": "64a1b2c3d4e5f6a7b8c9d0e3",
    "posts": [
      {
        "postName": "President",
        "candidates": [
          {
            "name": "Alice Johnson",
            "votes": 150
          },
          {
            "name": "Bob Williams",
            "votes": 120
          },
          {
            "name": "Eve Brown",
            "votes": 0
          }
        ]
      }
    ]
  }
}
```

---

## Get Election Report

Generate and download PDF election report.

**Endpoint**: `GET /election/:electionId/report`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
GET /api/election/64a1b2c3d4e5f6a7b8c9d0e3/report
Authorization: Bearer <token>
```

### Response (Success - 200)

**Content-Type**: application/pdf  
**Content-Disposition**: attachment; filename="election-report.pdf"

---

## Get Live Statistics

Get real-time election statistics.

**Endpoint**: `GET /election/:electionId/live-stats`  
**Authentication**: Required (JWT)  
**Role**: Any

### Request

```http
GET /api/election/64a1b2c3d4e5f6a7b8c9d0e3/live-stats
Authorization: Bearer <token>
```

### Response (Success - 200)

```json
{
  "totalVotes": 270,
  "totalVoters": 300,
  "participationRate": 0.9,
  "posts": [
    {
      "postName": "President",
      "totalVotes": 270,
      "candidates": [
        {
          "name": "Alice Johnson",
          "votes": 150,
          "percentage": 55.56
        },
        {
          "name": "Bob Williams",
          "votes": 120,
          "percentage": 44.44
        }
      ]
    }
  ]
}
```

---

## Get Detailed Analytics

Get detailed election analytics (commissioner only).

**Endpoint**: `GET /election/:electionId/detailed-analytics`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
GET /api/election/64a1b2c3d4e5f6a7b8c9d0e3/detailed-analytics
Authorization: Bearer <token>
```

### Response (Success - 200)

```json
{
  "analytics": {
    "votingPatterns": {
      "peakVotingTime": "2024-03-01T14:00:00.000Z",
      "averageVotesPerHour": 22.5
    },
    "timeDistribution": [
      {
        "hour": "09:00",
        "votes": 45
      },
      {
        "hour": "10:00",
        "votes": 60
      }
    ],
    "participationMetrics": {
      "registeredVoters": 300,
      "votedVoters": 270,
      "participationRate": 0.9
    }
  }
}
```

---

## Get Election by ID

Get public election details.

**Endpoint**: `GET /election/:electionId`  
**Authentication**: Not required  
**Role**: Public

### Request

```http
GET /api/election/64a1b2c3d4e5f6a7b8c9d0e3
```

### Response (Success - 200)

```json
{
  "election": {
    "_id": "64a1b2c3d4e5f6a7b8c9d0e3",
    "name": "Voter Council Election 2024",
    "posts": [
      {
        "postName": "President",
        "candidates": [
          {
            "name": "Alice Johnson"
          },
          {
            "name": "Bob Williams"
          }
        ]
      }
    ],
    "startTime": "2024-03-01T09:00:00.000Z",
    "endTime": "2024-03-02T17:00:00.000Z",
    "resultTime": "2024-03-02T18:00:00.000Z",
    "status": "UPCOMING"
  }
}
```

---

# VOTER APIs

## Get Voters for Election

Get all voters registered for an election.

**Endpoint**: `GET /voters/:electionId`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
GET /api/voters/64a1b2c3d4e5f6a7b8c9d0e3
Authorization: Bearer <token>
```

### Response (Success - 200)

```json
{
  "voters": [
    {
      "_id": "64a1b2c3d4e5f6a7b8c9d0e2",
      "name": "John Doe",
      "email": "john.doe@university.edu",
      "rollNumber": "2023001",
      "phone": "+1234567890",
      "faceUploaded": true,
      "photoUploaded": true,
      "votes": {},
      "createdAt": "2024-02-20T10:00:00.000Z"
    }
  ]
}
```

---

## Add Voter

Add a new voter to an election.

**Endpoint**: `POST /voters/`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
POST /api/voters/
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "name": "John Doe",
  "email": "john.doe@university.edu",
  "rollNumber": "2023001",
  "phone": "+1234567890",
  "electionId": "64a1b2c3d4e5f6a7b8c9d0e3"
}
```

### Response (Success - 201)

```json
{
  "voter": {
    "_id": "64a1b2c3d4e5f6a7b8c9d0e2",
    "name": "John Doe",
    "email": "john.doe@university.edu",
    "rollNumber": "2023001",
    "phone": "+1234567890",
    "electionId": "64a1b2c3d4e5f6a7b8c9d0e3",
    "votes": {},
    "faceUploaded": false,
    "photoUploaded": false
  }
}
```

---

## Update Voter

Update voter information.

**Endpoint**: `PUT /voters/:voterId`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
PUT /api/voters/64a1b2c3d4e5f6a7b8c9d0e2
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "name": "John Doe Jr.",
  "phone": "+1234567891"
}
```

### Response (Success - 200)

```json
{
  "voter": {
    "_id": "64a1b2c3d4e5f6a7b8c9d0e2",
    "name": "John Doe Jr.",
    "email": "john.doe@university.edu",
    "phone": "+1234567891"
  }
}
```

---

## Delete Voter

Delete a single voter.

**Endpoint**: `DELETE /voters/:voterId`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
DELETE /api/voters/64a1b2c3d4e5f6a7b8c9d0e2
Authorization: Bearer <token>
```

### Response (Success - 200)

```json
{
  "message": "Voter deleted successfully"
}
```

---

## Delete Multiple Voters

Delete multiple voters.

**Endpoint**: `DELETE /voters/`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
DELETE /api/voters/
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "voterIds": [
    "64a1b2c3d4e5f6a7b8c9d0e2",
    "64a1b2c3d4e5f6a7b8c9d0e5"
  ]
}
```

### Response (Success - 200)

```json
{
  "message": "Voters deleted successfully",
  "deletedCount": 2
}
```

---

# FACE RECOGNITION APIs

## Verify Face

Verify voter face before voting.

**Endpoint**: `POST /face/verify`  
**Authentication**: Required (JWT)  
**Role**: Voter

### Request

```http
POST /api/face/verify
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "capturedImage": "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
}
```

### Response (Success - 200)

```json
{
  "success": true,
  "verified": true,
  "confidence": 0.95,
  "message": "Face verified successfully. You may proceed to vote."
}
```

### Response (Error - 401)

```json
{
  "success": false,
  "verified": false,
  "confidence": 0.45,
  "message": "Face does not match. Please try again."
}
```

### Response (Error - 400 - No Face Data)

```json
{
  "success": false,
  "message": "No face data registered for this account. Contact your commissioner."
}
```

---

## Upload Face Encoding

Upload face encoding for a voter (commissioner action).

**Endpoint**: `POST /face/upload`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
POST /api/face/upload
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "voterId": "64a1b2c3d4e5f6a7b8c9d0e2",
  "image": "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
}
```

### Response (Success - 200)

```json
{
  "success": true,
  "message": "Face encoding registered for John Doe."
}
```

---

## Generate Face Encoding

Generate face encoding from an image.

**Endpoint**: `POST /face/generate-encoding`  
**Authentication**: Required (JWT)  
**Role**: Election Commissioner

### Request

```http
POST /api/face/generate-encoding
Authorization: Bearer <token>
Content-Type: application/json
```

```json
{
  "image": "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
}
```

### Response (Success - 200)

```json
{
  "encoding": [0.1234, 0.5678, ..., 0.9012],
  "message": "Encoding generated successfully"
}
```

---

## Get Face Verification Status

Check face verification status for current voter.

**Endpoint**: `GET /face/status`  
**Authentication**: Required (JWT)  
**Role**: Voter

### Request

```http
GET /api/face/status
Authorization: Bearer <token>
```

### Response (Success - 200)

```json
{
  "faceUploaded": true,
  "faceVerified": false,
  "lastVerified": null
}
```

---

# PYTHON ML SERVICE APIs

## Health Check

Check ML service health.

**Endpoint**: `GET /health`
**Authentication**: Not required
**Base URL**: `https://d3uiapcq065by7.cloudfront.net/ml`

### Request

```http
GET https://d3uiapcq065by7.cloudfront.net/ml/health
```

### Response (Success - 200)

```json
{
  "status": "healthy",
  "service": "face-recognition-api",
  "timestamp": "2024-03-01T14:30:00.000Z"
}
```

---

## Verify Face (Internal)

Verify face against stored encoding (internal API).

**Endpoint**: `POST /verify-face`
**Authentication**: Not required (internal)
**Base URL**: `https://d3uiapcq065by7.cloudfront.net/ml`

### Request

```http
POST https://d3uiapcq065by7.cloudfront.net/ml/verify-face
Content-Type: application/json
```

```json
{
  "capturedImage": "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
  "storedEncoding": [0.1234, 0.5678, ..., 0.9012]
}
```

### Response (Success - 200)

```json
{
  "verified": true,
  "confidence": 0.95,
  "distance": 0.35,
  "threshold": 0.6,
  "processingTimeMs": 200,
  "message": "Face verified successfully"
}
```

---

## Encode Face (Internal)

Generate face encoding from image (internal API).

**Endpoint**: `POST /encode-face`
**Authentication**: Not required (internal)
**Base URL**: `https://d3uiapcq065by7.cloudfront.net/ml`

### Request

```http
POST https://d3uiapcq065by7.cloudfront.net/ml/encode-face
Content-Type: application/json
```

```json
{
  "image": "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
}
```

### Response (Success - 200)

```json
{
  "encoding": [0.1234, 0.5678, ..., 0.9012],
  "message": "Face encoding generated successfully",
  "processingTimeMs": 150
}
```

---

# ERROR HANDLING

## Standard Error Response Format

All error responses follow this format:

```json
{
  "message": "Error message describing the issue",
  "error": "ERROR_CODE" // Optional
}
```

## HTTP Status Codes

| Code | Meaning |
|------|---------|
| 200 | Success |
| 201 | Created |
| 400 | Bad Request |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Not Found |
| 429 | Too Many Requests (Rate Limited) |
| 500 | Internal Server Error |
| 503 | Service Unavailable |

## Common Error Messages

### Authentication Errors
- `"Invalid token"` - JWT token is invalid or expired
- `"Unauthorized"` - No authentication provided
- `"Access denied: insufficient permissions"` - Role check failed

### Validation Errors
- `"Validation error"` - Input validation failed
- `"Invalid email format"` - Email format is invalid
- `"OTP must be 6 digits"` - OTP format is incorrect

### Business Logic Errors
- `"You have already voted for this post"` - Double voting prevented
- `"Voting is not allowed at this time"` - Outside voting window
- `"Invalid OTP"` - OTP verification failed
- `"OTP has expired"` - OTP is past expiry time

### Service Errors
- `"Face recognition service is unavailable"` - ML service down
- `"Database error"` - MongoDB connection issue
- `"Email service error"` - SMTP failure

---

# RATE LIMITING

## Rate Limiting Rules

| Endpoint Type | Limit | Window |
|---------------|-------|--------|
| Authentication | 5 requests | 15 minutes |
| OTP Requests | 3 requests | 15 minutes |
| Voting | 2 requests | 5 minutes |
| Admin Operations | 10 requests | 15 minutes |

## Rate Limit Response

When rate limited, the API returns:

```json
{
  "status": 429,
  "error": "RATE_LIMIT_EXCEEDED",
  "message": "Too many requests, please try again later"
}
```

Headers:
```
X-RateLimit-Limit: 5
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1640995200
```

---

# SECURITY BEST PRACTICES

## For API Consumers

1. **Always use HTTPS** in production
2. **Never expose tokens** in client-side code
3. **Validate all inputs** on both client and server
4. **Implement proper error handling** for all API calls
5. **Use short-lived tokens** when possible
6. **Implement token refresh** for long sessions
7. **Rate limit your requests** to avoid being blocked
8. **Sanitize all user input** before processing
9. **Log all API errors** for debugging
10. **Monitor API usage** for unusual patterns

## Token Management

1. **Store tokens securely** (httpOnly cookies in production)
2. **Implement token expiration** handling
3. **Clear tokens on logout**
4. **Use token refresh** mechanism
5. **Validate tokens** on each request

## Data Protection

1. **Never log sensitive data** (passwords, tokens)
2. **Encrypt data at rest** in production
3. **Use environment variables** for secrets
4. **Implement data retention policies**
5. **Comply with data protection regulations**

---

**Document Version**: 1.0  
**Last Updated**: June 13, 2026  
**API Version**: 1.0  
**Maintained By**: Development Team
