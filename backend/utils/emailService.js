const nodemailer = require('nodemailer');

// Create transporter using environment variables
const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: process.env.EMAIL_PORT,
    secure: false, // true for 465, false for other ports
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

/**
 * Send OTP email to student
 * @param {string} to - Recipient email address
 * @param {string} otp - The OTP to send
 * @param {string} studentName - Name of the student
 */
const sendOTPEmail = async (to, otp, studentName, electionDetails) => {
    try {
        // Format election posts and candidates for email
        let postsHtml = '';
        if (electionDetails.posts && electionDetails.posts.length > 0) {
            postsHtml = '<h3 style="color: #2563eb; margin-top: 20px;">Election Posts & Candidates:</h3>';
            electionDetails.posts.forEach(post => {
                postsHtml += `
                    <div style="margin-bottom: 15px; padding: 10px; background-color: #f8fafc; border-left: 3px solid #2563eb;">
                        <h4 style="margin: 0 0 10px 0; color: #1e293b;">${post.postName}</h4>
                        <div style="display: flex; flex-wrap: wrap; gap: 8px;">`;
                
                if (post.candidates && post.candidates.length > 0) {
                    post.candidates.forEach(candidate => {
                        postsHtml += `<span style="padding: 5px 10px; background-color: #e2e8f0; border-radius: 4px; font-size: 14px;">${candidate.name}</span>`;
                    });
                } else {
                    postsHtml += `<span style="color: #64748b;">No candidates listed yet</span>`;
                }
                
                postsHtml += `</div></div>`;
            });
        }

        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: to,
            subject: `Registration Confirmation: ${electionDetails.name}`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                    <h2 style="color: #2563eb;">Secure Voting System</h2>
                    <p>Hello ${studentName},</p>
                    <p>You have been registered for the upcoming election:</p>
                    <h3 style="color: #1e293b;">${electionDetails.name}</h3>
                    
                    <div style="background-color: #f1f5f9; padding: 15px; border-radius: 5px; margin: 20px 0;">
                        <h3 style="margin-top: 0; color: #2563eb;">Election Details</h3>
                        <p><strong>Start Time:</strong> ${new Date(electionDetails.startTime).toLocaleString()}</p>
                        <p><strong>End Time:</strong> ${new Date(electionDetails.endTime).toLocaleString()}</p>
                        <p><strong>Results Time:</strong> ${new Date(electionDetails.resultTime).toLocaleString()}</p>
                        <p><strong>Allowed Domain:</strong> ${electionDetails.allowedDomain}</p>
                    </div>
                    
                    <h3 style="color: #2563eb;">Your Login Credentials</h3>
                    <p>To participate in this election, please use the following reference number to log in:</p>
                    <div style="background-color: #f1f5f9; padding: 15px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; border-radius: 5px;">
                        ${otp}
                    </div>
                    <p style="text-align: center; margin: 15px 0;">
                        <a href="http://localhost:3000/login/student" 
                           style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block;">
                            Go to Voting Portal
                        </a>
                    </p>
                    
                    ${postsHtml}
                    
                    <p><strong>Important Notes:</strong></p>
                    <ul style="color: #334155;">
                        <li>This reference number is valid for a single use and will expire shortly</li>
                        <li>Please keep this email for your records</li>
                        <li>Your vote is private and securely recorded</li>
                        <li>Results will be published after the voting period ends</li>
                    </ul>
                    
                    <p>Thank you for participating in the democratic process!</p>
                    
                    <hr style="margin: 20px 0;">
                    <p style="font-size: 12px; color: #64748b;">
                        This is an automated message from the Secure Voting System. Please do not reply to this email.
                    </p>
                </div>
            `
        };

        const info = await transporter.sendMail(mailOptions);
        console.log('OTP email sent: %s', info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('Error sending OTP email:', error);
        return { success: false, error: error.message };
    }
};

module.exports = { sendOTPEmail };