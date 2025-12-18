# Backend Implementation for Faculty Registration

This guide provides the necessary code to implement faculty registration in your backend. You'll need to add this to your existing backend project.

## 1. Faculty Model (if not already exists)

First, ensure you have a Faculty model. If not, create one:

```javascript
// models/Faculty.js
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const facultySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true
  },
  phone: {
    type: String,
    required: true,
    trim: true
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  role: {
    type: String,
    default: 'faculty'
  }
}, {
  timestamps: true
});

// Hash password before saving
facultySchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    return next();
  }
  
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Compare password method
facultySchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('Faculty', facultySchema);
```

## 2. Faculty Registration Route

Add this route to your faculty routes file:

```javascript
// routes/faculty.js (or similar)
const express = require('express');
const jwt = require('jsonwebtoken');
const Faculty = require('../models/Faculty');
const { body, validationResult } = require('express-validator');

const router = express.Router();

// Faculty Registration Route
router.post('/register', [
  // Validation
  body('name').notEmpty().trim().escape().withMessage('Name is required'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
  body('phone').notEmpty().trim().escape().withMessage('Phone number is required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
], async (req, res) => {
  try {
    // Check for validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const { name, email, phone, password } = req.body;

    // Check if faculty already exists
    const existingFaculty = await Faculty.findOne({ email });
    if (existingFaculty) {
      return res.status(400).json({
        success: false,
        message: 'Faculty with this email already exists'
      });
    }

    // Create new faculty
    const faculty = new Faculty({
      name,
      email,
      phone,
      password
    });

    // Save faculty to database
    await faculty.save();

    // Generate JWT token
    const token = jwt.sign(
      { 
        facultyId: faculty._id,
        role: 'faculty'
      },
      process.env.JWT_SECRET || 'your_jwt_secret_key',
      { expiresIn: '24h' }
    );

    // Return success response
    res.status(201).json({
      success: true,
      message: 'Faculty registered successfully',
      token,
      role: 'faculty',
      user: {
        id: faculty._id,
        name: faculty.name,
        email: faculty.email,
        phone: faculty.phone
      }
    });

  } catch (error) {
    console.error('Faculty registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during registration'
    });
  }
});

// Faculty Login Route (existing - for reference)
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find faculty by email
    const faculty = await Faculty.findOne({ email });
    if (!faculty) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Check password
    const isMatch = await faculty.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      { 
        facultyId: faculty._id,
        role: 'faculty'
      },
      process.env.JWT_SECRET || 'your_jwt_secret_key',
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      token,
      role: 'faculty',
      user: {
        id: faculty._id,
        name: faculty.name,
        email: faculty.email,
        phone: faculty.phone
      }
    });

  } catch (error) {
    console.error('Faculty login error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during login'
    });
  }
});

module.exports = router;
```

## 3. Update Main App File

Make sure your main app file includes the faculty routes:

```javascript
// app.js or server.js
const express = require('express');
const mongoose = require('mongoose');
const facultyRoutes = require('./routes/faculty');

const app = express();

// Middleware
app.use(express.json());

// Routes
app.use('/api/faculty', facultyRoutes);

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
```

## 4. Environment Variables

Make sure you have the necessary environment variables in your `.env` file:

```env
# .env
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_jwt_secret_key
PORT=5000
```

## 5. Dependencies to Install

Make sure you have these dependencies installed:

```bash
npm install bcryptjs jsonwebtoken express-validator
npm install --save-dev @types/bcryptjs @types/jsonwebtoken
```

## 6. Frontend Update (Optional)

Once the backend is implemented, you can re-enable the registration button in your frontend by removing the `disabled={true}` attribute from the FacultyRegister.jsx component:

```javascript
// In src/pages/FacultyRegister.jsx, change this:
<button
  type="submit"
  className="btn btn-primary btn-large"
  disabled={true}
  title="Registration is currently disabled. Please contact your administrator."
>
  Registration Disabled
</button>

// To this:
<button
  type="submit"
  className="btn btn-primary btn-large"
  disabled={loading}
>
  {loading ? (
    <>
      <span className="spinner" style={{ marginRight: '8px' }}></span>
      Registering...
    </>
  ) : (
    'Register'
  )}
</button>
```

Also remove the info box that says registration is disabled:

```javascript
// Remove this entire div from FacultyRegister.jsx:
<div className="info-box" style={{ 
  backgroundColor: 'rgba(59, 130, 246, 0.1)', 
  border: '1px solid var(--accent)', 
  borderRadius: 'var(--radius-md)', 
  padding: 'var(--spacing-md)', 
  marginBottom: 'var(--spacing-lg)',
  display: 'flex',
  alignItems: 'flex-start',
  gap: 'var(--spacing-sm)'
}}>
  <Info size={20} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: '2px' }} />
  <div>
    <strong>Important Notice:</strong>
    <p style={{ margin: 'var(--spacing-xs) 0 0 0', fontSize: '0.9rem' }}>
      New faculty accounts must be created by an administrator. 
      If you need access, please contact your system administrator 
      or use the contact form below.
    </p>
  </div>
</div>
```

## Testing the Implementation

After implementing the backend, you can test the registration:

1. Start your backend server
2. Try to register a new faculty member through the frontend
3. Check that the registration succeeds and redirects to the login page
4. Try to login with the newly created account

## Security Considerations

1. **Rate Limiting**: Consider implementing rate limiting to prevent abuse
2. **Email Verification**: Consider adding email verification for new registrations
3. **Stronger Password Requirements**: You might want to enforce stronger password policies
4. **Admin Approval**: Consider requiring admin approval for new faculty accounts

This implementation provides a solid foundation for faculty registration in your voting system.