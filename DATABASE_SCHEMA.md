# DATABASE SCHEMA
## Secure Campus Voting System

**Database**: MongoDB  
**ODM**: Mongoose 8.0.3  
**Document Version**: 1.0  
**Last Updated**: June 13, 2026

---

# TABLE OF CONTENTS

1. [Overview](#overview)
2. [Collection: Voters](#collection-voters)
3. [Collection: Election Commissioner](#collection-commissioner)
4. [Collection: Elections](#collection-elections)
5. [Collection: Votes](#collection-votes)
6. [Collection: AuditLogs](#collection-auditlogs)
7. [Relationships](#relationships)
8. [Indexes](#indexes)
9. [Data Validation](#data-validation)
10. [Migration Strategy](#migration-strategy)

---

# OVERVIEW

## Database Architecture

The system uses MongoDB as the primary database with the following collections:

- **voters**: Registered voter voters
- **commissioner**: Election Commissioner administrators
- **elections**: Election configurations
- **votes**: Individual vote records
- **auditlogs**: System activity logs

## Design Principles

1. **Document-based**: MongoDB's flexible document structure
2. **Embedded Documents**: For related data that's always accessed together
3. **References**: For relationships between documents
4. **Indexes**: Optimized for query performance
5. **Timestamps**: All collections include createdAt and updatedAt

## Connection String

```
mongodb://localhost:27017/voting-system
```

---

# COLLECTION: VOTERS

## Purpose
Store registered voter voters and their authentication data including face recognition encodings.

## Schema

```javascript
{
  _id: ObjectId,
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true
  },
  rollNumber: {
    type: String,
    required: true,
    trim: true
  },
  phone: {
    type: String,
    trim: true,
    default: null
  },
  otp: {
    type: String,           // Hashed OTP (bcrypt)
    required: true,
    select: false           // Excluded from queries by default
  },
  otpExpiry: {
    type: Date,             // OTP expiration timestamp (10 minutes)
    select: false
  },
  otpUsed: {
    type: Boolean,
    default: false
  },
  votes: {
    type: Map,              // Map of post name -> voted status
    of: Boolean,
    default: {}             // { "President": true, "Vice President": false }
  },
  electionId: {
    type: ObjectId,
    ref: "Election",
    required: true
  },
  faceEncoding: {
    type: [Number],         // 128D face encoding array
    default: null,
    validate: {
      validator: function(value) {
        return !value || value.length === 128;
      },
      message: "Face encoding must be 128 numbers"
    }
  },
  faceVerified: {
    type: Boolean,
    default: false
  },
  faceVerificationExpiry: {
    type: Date,
    default: null,
    select: false
  },
  photoUrl: {
    type: String,
    default: null
  },
  photoUploaded: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}
```

## Field Descriptions

### Identity Fields
- **name**: Full name of the voter (required)
- **email**: College email address (required, lowercase)
- **rollNumber**: Unique roll number (required)
- **phone**: Contact phone number (optional)

### Authentication Fields
- **otp**: Hashed 6-digit OTP (bcrypt, 12 rounds, hidden by default)
- **otpExpiry**: OTP expiration timestamp (10 minutes from generation, hidden)
- **otpUsed**: Flag indicating if OTP has been used

### Voting Fields
- **votes**: Map tracking which posts the voter has voted for
  - Key: Post name (String)
  - Value: Boolean (true if voted, false if not)
- **electionId**: Reference to the election this voter is registered for

### Face Recognition Fields
- **faceEncoding**: 128D face encoding vector (nullable, validated length)
- **faceVerified**: Flag indicating if face has been verified
- **faceVerificationExpiry**: When current verification expires (hidden)
- **photoUrl**: URL to voter photo (nullable)
- **photoUploaded**: Flag indicating if photo has been uploaded

### Timestamp Fields
- **createdAt**: Document creation timestamp
- **updatedAt**: Document last update timestamp

## Example Document

```json
{
  "_id": "64a1b2c3d4e5f6a7b8c9d0e2",
  "name": "John Doe",
  "email": "john.doe@university.edu",
  "rollNumber": "2023001",
  "phone": "+1234567890",
  "otpUsed": false,
  "votes": {
    "President": true,
    "Vice President": false
  },
  "electionId": "64a1b2c3d4e5f6a7b8c9d0e3",
  "faceEncoding": [0.1234, 0.5678, ..., 0.9012],
  "faceVerified": true,
  "photoUrl": "/uploads/photos/john_doe.jpg",
  "photoUploaded": true,
  "createdAt": "2024-02-20T10:00:00.000Z",
  "updatedAt": "2024-03-01T14:30:00.000Z"
}
```

## Validation Rules

1. **name**: Required, trimmed
2. **email**: Required, lowercase, trimmed
3. **rollNumber**: Required, trimmed
4. **faceEncoding**: If present, must be exactly 128 numbers
5. **electionId**: Required, must reference valid Election

---

# COLLECTION: COMMISSIONER

## Purpose
Store commissioner administrators and their authentication credentials.

## Schema

```javascript
{
  _id: ObjectId,
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  phone: {
    type: String,
    trim: true,
    default: null
  },
  password: {
    type: String,           // Hashed password (bcrypt)
    select: false           // Excluded from queries by default
  },
  role: {
    type: String,
    enum: ["commissioner"],
    default: "commissioner"
  },
  authMethod: {
    type: String,
    enum: ["local", "google"],
    default: "local"
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}
```

## Field Descriptions

### Identity Fields
- **name**: Full name of the commissioner member (required)
- **email**: Email address (required, unique, lowercase)
- **phone**: Contact phone number (optional)

### Authentication Fields
- **password**: Hashed password (bcrypt, 10 rounds, hidden by default)
- **role**: User role (fixed as "commissioner")
- **authMethod**: Authentication method ("local" or "google")

### Timestamp Fields
- **createdAt**: Document creation timestamp
- **updatedAt**: Document last update timestamp

## Pre-Save Hook

Password hashing is handled automatically via pre-save hook:

```javascript
ElectionCommissionerSchema.pre("save", async function (next) {
  if (!this.isModified("password") || !this.password || this.authMethod !== "local") {
    return next();
  }
  
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});
```

## Methods

### comparePassword
```javascript
ElectionCommissionerSchema.methods.comparePassword = async function (candidatePassword) {
  if (this.authMethod === "google" || !this.password) {
    return false;
  }
  return bcrypt.compare(candidatePassword, this.password);
};
```

## Example Document

```json
{
  "_id": "64a1b2c3d4e5f6a7b8c9d0e1",
  "name": "Dr. John Smith",
  "email": "commissioner@university.edu",
  "phone": "+1234567890",
  "role": "commissioner",
  "authMethod": "local",
  "createdAt": "2024-01-15T09:00:00.000Z",
  "updatedAt": "2024-01-15T09:00:00.000Z"
}
```

## Validation Rules

1. **name**: Required, trimmed
2. **email**: Required, unique, lowercase, trimmed
3. **authMethod**: Must be "local" or "google"
4. **role**: Fixed as "commissioner"

---

# COLLECTION: ELECTIONS

## Purpose
Store election configurations, posts, candidates, and status information.

## Schema

```javascript
{
  _id: ObjectId,
  name: {
    type: String,
    required: true
  },
  posts: [
    {
      postName: {
        type: String,
        required: true
      },
      candidates: [
        {
          name: {
            type: String,
            required: true
          },
          votes: {
            type: Number,
            default: 0
          }
        }
      ]
    }
  ],
  referralCode: {
    type: String,
    required: true,
    unique: true
  },
  allowedDomain: {
    type: String,
    required: true
  },
  startTime: {
    type: Date,
    required: true
  },
  endTime: {
    type: Date,
    required: true
  },
  resultTime: {
    type: Date,
    required: true
  },
  createdBy: {
    type: ObjectId,
    ref: "Election Commissioner",
    required: true
  },
  reportPath: {
    type: String,
    default: null
  },
  reportGenerated: {
    type: Boolean,
    default: false
  },
  resultsEmailSent: {
    type: Boolean,
    default: false
  },
  status: {
    type: String,
    enum: ['UPCOMING', 'LIVE', 'COMPLETED', 'RESULT_PUBLISHED'],
    default: 'UPCOMING'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}
```

## Field Descriptions

### Election Information
- **name**: Election name (required)
- **referralCode**: Unique code for voter login (required, unique)
- **allowedDomain**: Email domain restriction (required)

### Posts and Candidates
- **posts**: Array of election positions
  - **postName**: Name of the position (required)
  - **candidates**: Array of candidates for this position
    - **name**: Candidate name (required)
    - **votes**: Vote count for this candidate (default: 0)

### Timing
- **startTime**: When voting begins (required)
- **endTime**: When voting ends (required)
- **resultTime**: When results are published (required)

### Administrative
- **createdBy**: Reference to commissioner who created the election (required)
- **reportPath**: Path to generated PDF report (nullable)
- **reportGenerated**: Flag indicating if report has been generated
- **resultsEmailSent**: Flag indicating if results email has been sent

### Status
- **status**: Current election state
  - UPCOMING: Before start time
  - LIVE: Between start and end time
  - COMPLETED: After end time, before result time
  - RESULT_PUBLISHED: After result time

### Timestamp Fields
- **createdAt**: Document creation timestamp
- **updatedAt**: Document last update timestamp

## Example Document

```json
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
    },
    {
      "postName": "Vice President",
      "candidates": [
        {
          "name": "Carol Davis",
          "votes": 180
        },
        {
          "name": "David Miller",
          "votes": 90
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
  "reportPath": "/reports/election-64a1b2c3d4e5f6a7b8c9d0e3.pdf",
  "reportGenerated": true,
  "resultsEmailSent": true,
  "status": "RESULT_PUBLISHED",
  "createdAt": "2024-02-15T10:00:00.000Z",
  "updatedAt": "2024-03-02T18:30:00.000Z"
}
```

## Validation Rules

1. **name**: Required
2. **referralCode**: Required, unique
3. **allowedDomain**: Required
4. **startTime, endTime, resultTime**: Required
5. **startTime < endTime < resultTime**: Enforced by application logic
6. **status**: Must be one of the enum values

---

# COLLECTION: VOTES

## Purpose
Store individual vote records for audit and analytics purposes.

## Schema

```javascript
{
  _id: ObjectId,
  voterId: {
    type: ObjectId,
    ref: "Voter",
    required: true
  },
  electionId: {
    type: ObjectId,
    ref: "Election",
    required: true
  },
  post: {
    type: String,
    required: true
  },
  candidate: {
    type: String,
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}
```

## Field Descriptions

### Vote Details
- **voterId**: Reference to voter who cast the vote (required)
- **electionId**: Reference to election (required)
- **post**: Position/post name (required)
- **candidate**: Candidate name voted for (required)

### Timing
- **timestamp**: When the vote was cast (default: current time)

### Timestamp Fields
- **createdAt**: Document creation timestamp
- **updatedAt**: Document last update timestamp

## Example Document

```json
{
  "_id": "64a1b2c3d4e5f6a7b8c9d0e4",
  "voterId": "64a1b2c3d4e5f6a7b8c9d0e2",
  "electionId": "64a1b2c3d4e5f6a7b8c9d0e3",
  "post": "President",
  "candidate": "Alice Johnson",
  "timestamp": "2024-03-01T14:30:00.000Z",
  "createdAt": "2024-03-01T14:30:00.000Z",
  "updatedAt": "2024-03-01T14:30:00.000Z"
}
```

## Validation Rules

1. **voterId**: Required, must reference valid Voter
2. **electionId**: Required, must reference valid Election
3. **post**: Required
4. **candidate**: Required

## Unique Constraint

The collection has a unique index to prevent duplicate votes:
```javascript
{ voterId: 1, electionId: 1, post: 1 }
```

This ensures a voter can vote only once per post per election.

---

# COLLECTION: AUDITLOGS

## Purpose
Comprehensive logging of all system activities for security, compliance, and auditing.

## Schema

```javascript
{
  _id: ObjectId,
  userId: {
    type: ObjectId,
    refPath: "resourceModel",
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
    type: ObjectId,
    refPath: "resourceModel",
    index: true
  },
  resourceModel: {
    type: String,
    enum: ['Election', 'Voter', 'Election Commissioner', 'Vote', 'File']
  },
  ipAddress: {
    type: String,
    required: true
  },
  userAgent: {
    type: String
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  }
}
```

## Field Descriptions

### Actor Information
- **userId**: ID of user who performed the action (required, dynamic reference)
- **role**: Role of the user (required, commissioner or voter)

### Action Information
- **action**: Type of action performed (required, enum)
- **resourceId**: ID of affected resource (nullable, dynamic reference)
- **resourceModel**: Type of resource affected (nullable, enum)

### Request Information
- **ipAddress**: IP address of the request (required)
- **userAgent**: Browser/user agent string (optional)

### Additional Information
- **metadata**: Flexible field for additional context (default: empty object)

### Timing
- **timestamp**: When the action occurred (default: current time)

## Action Types

| Action Type | Description |
|------------|-------------|
| commissioner_login | Election Commissioner member login |
| election_create | Election creation |
| election_update | Election modification |
| excel_upload | Excel file upload |
| result_publish | Results publication |
| report_download | Report download |
| user_create | User account creation |
| user_delete | User account deletion |
| config_update | Configuration change |
| security_event | Security-related event |

## Example Document

```json
{
  "_id": "64a1b2c3d4e5f6a7b8c9d0e6",
  "userId": "64a1b2c3d4e5f6a7b8c9d0e1",
  "role": "commissioner",
  "action": "election_create",
  "resourceId": "64a1b2c3d4e5f6a7b8c9d0e3",
  "resourceModel": "Election",
  "ipAddress": "192.168.1.100",
  "userAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)...",
  "metadata": {
    "electionName": "Voter Council Election 2024",
    "sessionId": "abc123"
  },
  "timestamp": "2024-02-15T10:00:00.000Z"
}
```

## Validation Rules

1. **userId**: Required
2. **role**: Required, must be "commissioner" or "voter"
3. **action**: Required, must be one of the enum values
4. **ipAddress**: Required
5. **resourceModel**: If provided, must be one of the enum values

---

# RELATIONSHIPS

## Entity Relationship Diagram

```
Election Commissioner (1) ──creates──> Election (1)
                          │
                          │ has (1:N)
                          ▼
                    Voter (N)
                          │
                          │ casts (1:N)
                          ▼
                      Vote (N)

Election Commissioner (1) ──logs──> AuditLog (N)
Voter (1) ──logs──> AuditLog (N)
```

## Relationship Details

### Election Commissioner → Election
- **Type**: One-to-Many
- **Foreign Key**: Election.createdBy → Election Commissioner._id
- **Behavior**: Cascade delete not allowed (elections remain if commissioner deleted)

### Election → Voter
- **Type**: One-to-Many
- **Foreign Key**: Voter.electionId → Election._id
- **Behavior**: Voters must belong to an election

### Voter → Vote
- **Type**: One-to-Many
- **Foreign Key**: Vote.voterId → Voter._id
- **Constraint**: Unique (voterId, electionId, post) to prevent duplicates

### Election → Vote
- **Type**: One-to-Many
- **Foreign Key**: Vote.electionId → Election._id
- **Behavior**: Votes reference election for aggregation

### Election Commissioner → AuditLog
- **Type**: One-to-Many
- **Foreign Key**: AuditLog.userId → Election Commissioner._id
- **Dynamic Reference**: refPath based on AuditLog.role

### Voter → AuditLog
- **Type**: One-to-Many
- **Foreign Key**: AuditLog.userId → Voter._id
- **Dynamic Reference**: refPath based on AuditLog.role

---

# INDEXES

## Collection: Voters

```javascript
// Composite unique index to prevent duplicate registrations
{ email: 1, electionId: 1 } - unique

// Index for querying voters by election
{ electionId: 1 }

// Index for roll number lookups
{ rollNumber: 1 }

// Index for email lookups
{ email: 1 }
```

## Collection: Election Commissioner

```javascript
// Unique index for email
{ email: 1 } - unique

// Index for role-based queries
{ role: 1 }
```

## Collection: Elections

```javascript
// Unique index for referral code
{ referralCode: 1 } - unique

// Index for commissioner's elections
{ createdBy: 1 }

// Index for status-based queries
{ status: 1 }

// Index for time-based queries
{ startTime: 1, endTime: 1 }

// Index for result time queries
{ resultTime: 1 }
```

## Collection: Votes

```javascript
// Unique index to prevent duplicate votes
{ voterId: 1, electionId: 1, post: 1 } - unique

// Index for election vote counts
{ electionId: 1 }

// Index for voter vote history
{ voterId: 1 }

// Index for chronological queries
{ timestamp: -1 }

// Composite index for election + voter queries
{ electionId: 1, voterId: 1 }
```

## Collection: AuditLogs

```javascript
// Index for user activity queries
{ userId: 1 }

// Index for action-based queries
{ action: 1 }

// Index for chronological queries
{ timestamp: -1 }

// Compound index for user history
{ userId: 1, timestamp: -1 }

// Compound index for action history
{ action: 1, timestamp: -1 }

// Index for role-based queries
{ role: 1 }

// Index for resource queries
{ resourceId: 1 }
```

---

# DATA VALIDATION

## Field-Level Validation

### String Fields
- **trim()**: Remove leading/trailing whitespace
- **lowercase()**: Normalize email addresses
- **required()**: Ensure presence of required fields

### Numeric Fields
- **default: 0**: Default vote counts to zero
- **type: Number**: Ensure numeric types

### Array Fields
- **validate**: Custom validation for face encoding length (128)

### Enum Fields
- **enum**: Restrict to predefined values
- **status**: ['UPCOMING', 'LIVE', 'COMPLETED', 'RESULT_PUBLISHED']
- **role**: ['commissioner', 'voter']
- **authMethod**: ['local', 'google']

## Document-Level Validation

### Unique Constraints
- **Election Commissioner.email**: No duplicate commissioner emails
- **Election.referralCode**: No duplicate referral codes
- **Vote**: No duplicate votes per voter per post per election

### Reference Validation
- **Voter.electionId**: Must reference valid Election
- **Election.createdBy**: Must reference valid Election Commissioner
- **Vote.voterId**: Must reference valid Voter
- **Vote.electionId**: Must reference valid Election

## Business Logic Validation

### Time Validation
- **startTime < endTime < resultTime**: Enforced by application
- **OTP expiry**: 10 minutes from generation
- **Face verification expiry**: 30 minutes (configurable)

### Vote Validation
- **One vote per post per election**: Enforced by unique index
- **Voting only during election window**: Enforced by middleware
- **OTP required for voting**: Enforced by middleware

---

# MIGRATION STRATEGY

## Version Control

### Schema Versions
- **v1.0**: Initial schema
- **v1.1**: Added face recognition fields
- **v1.2**: Added audit logging

### Migration Scripts

Migration scripts should be placed in `backend/scripts/migrations/`:

```javascript
// migrations/001_add_face_fields.js
const Voter = require('../models/Voter');

module.exports = async function() {
  await Voter.updateMany(
    {},
    {
      $set: {
        faceEncoding: null,
        faceVerified: false,
        faceVerificationExpiry: null,
        photoUrl: null,
        photoUploaded: false
      }
    }
  );
};
```

## Rollback Strategy

### Backup Before Migration
```bash
# Export database
mongodump --db voting-system --out ./backups/$(date +%Y%m%d)
```

### Rollback Script
```javascript
// migrations/rollback_001_add_face_fields.js
const Voter = require('../models/Voter');

module.exports = async function() {
  await Voter.updateMany(
    {},
    {
      $unset: {
        faceEncoding: 1,
        faceVerified: 1,
        faceVerificationExpiry: 1,
        photoUrl: 1,
        photoUploaded: 1
      }
    }
  );
};
```

## Data Integrity Checks

### Consistency Checks
```javascript
// Check orphaned voters (no election)
db.voters.find({ electionId: { $exists: false } })

// Check orphaned votes (no voter)
db.votes.find({ voterId: { $exists: false } })

// Check duplicate votes
db.votes.aggregate([
  { $group: { _id: { voterId: "$voterId", electionId: "$electionId", post: "$post" }, count: { $sum: 1 } } },
  { $match: { count: { $gt: 1 } } }
])
```

---

# PERFORMANCE CONSIDERATIONS

## Query Optimization

### Index Usage
- Always query using indexed fields
- Use explain() to analyze query performance
- Monitor slow queries

### Embedding vs References
- **Embed**: Data always accessed together (candidates in posts)
- **Reference**: Data accessed independently (voters, elections)

### Projection
- Use select() to limit returned fields
- Exclude sensitive fields (otp, password) by default

## Caching Strategy

### Application-Level Caching
- Redis for frequently accessed data
- Cache election results during voting
- Cache voter face encodings

### TTL (Time To Live)
- Election data: 5 minutes
- Voter data: 10 minutes
- Results: 1 minute (during active voting)

## Connection Pooling

### MongoDB Connection Pool
```javascript
mongoose.connect(process.env.MONGODB_URI, {
  maxPoolSize: 10,
  minPoolSize: 2,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000
});
```

---

# BACKUP & RECOVERY

## Backup Strategy

### Automated Backups
```bash
# Daily backup
0 2 * * * mongodump --db voting-system --out /backups/daily/

# Weekly backup
0 3 * * 0 mongodump --db voting-system --out /backups/weekly/
```

### Backup Retention
- Daily: 7 days
- Weekly: 4 weeks
- Monthly: 12 months

## Recovery Procedure

### Restore from Backup
```bash
# Restore database
mongorestore --db voting-system ./backups/daily/20240215/
```

### Point-in-Time Recovery
- Enable oplog for MongoDB replica sets
- Use oplog to replay changes to specific point in time

---

# SECURITY CONSIDERATIONS

## Data Encryption

### At Rest
- Enable MongoDB encryption at rest
- Use AWS KMS or similar for key management
- Encrypt sensitive fields (otp, faceEncoding)

### In Transit
- Always use TLS/SSL for connections
- Enable MongoDB SSL
- Use certificate validation

## Access Control

### MongoDB Authentication
```javascript
mongoose.connect(process.env.MONGODB_URI, {
  authSource: "admin",
  user: process.env.DB_USER,
  pass: process.env.DB_PASSWORD
});
```

### Role-Based Access
- Create MongoDB users with appropriate roles
- Limit read/write access per collection
- Use principle of least privilege

## Audit Trail

### Database Auditing
- Enable MongoDB audit log
- Monitor all database operations
- Alert on suspicious activity

---

**Document Version**: 1.0  
**Last Updated**: June 13, 2026  
**Maintained By**: Database Team
