const { body, validationResult } = require('express-validator');

// Validation rules for commissioner login
const validateCommissionerLogin = [
    body('email')
        .isEmail()
        .normalizeEmail()
        .withMessage('Please provide a valid email address'),
    body('password')
        .isLength({ min: 6 })
        .withMessage('Password must be at least 6 characters long')
];

// Commissioner registration validation removed - using Google OAuth only

// Validation rules for voter login
const validateVoterLogin = [
    body('email')
        .isEmail()
        .normalizeEmail()
        .withMessage('Please provide a valid email address'),
    body('referralCode')
        .notEmpty()
        .withMessage('Referral code is required')
];

// Validation rules for election creation
const validateElectionCreation = [
    body('name')
        .trim()
        .isLength({ min: 3 })
        .withMessage('Election name must be at least 3 characters long'),
    body('allowedDomain')
        .isFQDN()
        .withMessage('Please provide a valid domain name'),
    body('startTime')
        .isISO8601()
        .withMessage('Start time must be a valid date'),
    body('endTime')
        .isISO8601()
        .withMessage('End time must be a valid date'),
    body('resultTime')
        .isISO8601()
        .withMessage('Result time must be a valid date')
];

// Validation rules for voting
const validateVote = [
    body('electionId')
        .isMongoId()
        .withMessage('Invalid election ID'),
    body('post')
        .trim()
        .notEmpty()
        .withMessage('Post name is required'),
    body('candidate')
        .trim()
        .notEmpty()
        .withMessage('Candidate name is required')
];

// Validation rules for Excel upload
const validateExcelUpload = [
    body('electionId')
        .isMongoId()
        .withMessage('Invalid election ID')
];

// Validation error handler
const handleValidationErrors = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        const errorMessages = errors.array().map(err => `${err.param}: ${err.msg}`).join(', ');
        return res.status(400).json({
            message: 'Validation failed',
            details: errorMessages,
            errors: errors.array()
        });
    }
    next();
};

module.exports = {
    validateCommissionerLogin,
    validateVoterLogin,
    validateElectionCreation,
    validateVote,
    validateExcelUpload,
    handleValidationErrors
};