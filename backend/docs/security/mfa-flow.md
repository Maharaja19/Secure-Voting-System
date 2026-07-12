# MFA (Multi-Factor Authentication) Implementation Guide

## Overview
This document describes the optional Time-based One-Time Password (TOTP) MFA system for commissioner accounts in the voting system.

## Architecture
- MFA is optional and disabled by default
- Applies only to commissioner accounts
- Uses TOTP standard compatible with Google Authenticator
- Runs as an additional security layer after existing login

## Flow Diagram
```mermaid
graph TD
    A[Election Commissioner Login Request] --> B{MFA Enabled?}
    B -->|No| C[Proceed with Normal Login]
    B -->|Yes| D[Request MFA Token]
    D --> E[Validate TOTP Token]
    E -->|Valid| F[Grant Access]
    E -->|Invalid| G[Deny Access]
    C --> H[Issue JWT Token]
    F --> H
```

## Features
1. **TOTP-based**: Uses RFC 6238 standard for time-based tokens
2. **Google Authenticator Compatible**: Generates QR codes for easy setup
3. **Backup Codes**: Provides recovery codes in case device is lost
4. **Optional**: Election Commissioner can enable/disable at will
5. **Non-disruptive**: Existing login continues to work without MFA

## Security Benefits
- Adds an extra layer of protection for administrative accounts
- Mitigates credential theft attacks
- Complies with security best practices
- Reduces risk of unauthorized election manipulation

## Implementation Details
- Secrets stored encrypted in database
- Tokens valid for 30 seconds with 2-period window
- Backup codes are one-time use
- All MFA operations are logged for audit purposes