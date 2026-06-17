# Email Workflow Report

**Project:** Secure Campus Voting System  
**Date:** 16 June 2026  
**Status:** Completed and Verified

---

## 1. Invitation & Registration Emails

When a student is registered in an election (either through manual addition or bulk import), they receive an invitation email.

### The 5-Step Face Registration & Voting Guide
The email template (`backend/utils/emailService.js` in `sendRegistrationEmail`) was updated to clearly detail the 5-step voting process:
1. **Receive invitation:** Click the election link provided in this email.
2. **Access portal:** Log in using your college email and the referral code.
3. **Verify Identity:** Request and enter the OTP sent to your registered contact channel.
4. **Register Face:** Grant camera permissions to register your face encoding securely.
5. **Cast Ballot:** Choose your candidate in the ballot choice grid and submit your vote.

---

## 2. Result Publication & Thank You Emails

Once the election status transitions to `RESULT_PUBLISHED`, results are sent to all participating student voters.

### Key Content Inclusions
- **Election Results Breakdown:** Lists the final vote tallies for each candidate across all posts.
- **Participation Thank You:** A note expressing gratitude to the student for participating in the campus democratic process.

---

## 3. Concurrency-Locked Schedulers

To prevent duplicate email dispatches and premature PDF report generations when multiple scheduler instances or server nodes are running, concurrency locks are implemented.

### Implementation Details (`backend/services/pdfScheduler.js`)
- The scheduler runs on a background interval (every 30 seconds).
- It queries for completed elections that have not yet had their results processed.
- It uses atomic MongoDB updates (`findOneAndUpdate`) as a lock:
  - **PDF Lock:** Sets `reportGenerated: true` only if it was previously `false`.
  - **Email Lock:** Sets `resultsEmailSent: true` only if it was previously `false`.

```javascript
// PDF Generation Lock
const electionForPdf = await Election.findOneAndUpdate(
    {
        _id: electionId,
        reportGenerated: false
    },
    {
        $set: { reportGenerated: true }
    },
    { new: true }
);

if (electionForPdf) {
    // Generate PDF and update reportPath
    ...
}
```

This locking mechanism guarantees that even under concurrent scheduler executions:
1. A PDF report is generated exactly once.
2. The results publication email is dispatched exactly once to the voter list.
