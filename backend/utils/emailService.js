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
 * Send election registration email with referral code (NOT OTP)
 * OTP will be sent separately during login
 * @param {string} to - Recipient email address
 * @param {string} referralCode - Election referral code
 * @param {string} studentName - Name of the student
 * @param {object} electionDetails - Election information
 */
const sendRegistrationEmail = async (to, referralCode, studentName, electionDetails) => {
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
            subject: `You're Registered: ${electionDetails.name}`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #ffffff;">
                    <div style="text-align: center; padding: 20px; background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%); border-radius: 10px;">
                        <h1 style="color: #ffffff; margin: 0;">✓ You're Registered!</h1>
                    </div>
                    
                    <div style="padding: 30px 20px;">
                        <p style="font-size: 16px; color: #334155;">Hello <strong>${studentName}</strong>,</p>
                        <p style="font-size: 16px; color: #334155;">You have been successfully registered for:</p>
                        
                        <div style="background: linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%); padding: 20px; border-radius: 8px; margin: 20px 0; text-align: center;">
                            <h2 style="color: #1e3a8a; margin: 0;">${electionDetails.name}</h2>
                        </div>
                        
                        <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; border-left: 4px solid #2563eb; margin: 20px 0;">
                            <h3 style="margin-top: 0; color: #1e3a8a; font-size: 18px;">📅 Important Dates</h3>
                            <p style="margin: 8px 0; color: #475569;"><strong>Voting Starts:</strong> ${new Date(electionDetails.startTime).toLocaleString()}</p>
                            <p style="margin: 8px 0; color: #475569;"><strong>Voting Ends:</strong> ${new Date(electionDetails.endTime).toLocaleString()}</p>
                            <p style="margin: 8px 0; color: #475569;"><strong>Results Published:</strong> ${new Date(electionDetails.resultTime).toLocaleString()}</p>
                        </div>
                        
                        <div style="background: linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%); padding: 25px; border-radius: 8px; margin: 25px 0; text-align: center;">
                            <h3 style="color: #166534; margin: 0 0 15px 0; font-size: 18px;">🔑 Your Election Code</h3>
                            <div style="background-color: #ffffff; padding: 20px; border-radius: 6px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                                <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1e3a8a;">
                                    ${referralCode}
                                </div>
                            </div>
                            <p style="margin: 15px 0 0 0; color: #166534; font-size: 14px;">Save this code - you'll need it to vote!</p>
                        </div>
                        
                        ${postsHtml}
                        
                        <div style="background-color: #fef3c7; padding: 20px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 25px 0;">
                            <h3 style="color: #92400e; margin-top: 0; font-size: 16px;">📝 How to Vote</h3>
                            <ol style="color: #78350f; margin: 10px 0; padding-left: 20px;">
                                <li style="margin-bottom: 8px;">Visit the voting portal when voting starts</li>
                                <li style="margin-bottom: 8px;">Enter your email and the referral code above</li>
                                <li style="margin-bottom: 8px;">You'll receive a <strong>one-time password (OTP)</strong> via email</li>
                                <li style="margin-bottom: 8px;">Use the OTP to cast your vote securely</li>
                            </ol>
                        </div>
                        
                        <div style="text-align: center; margin: 30px 0;">
                            <a href="${process.env.CLIENT_URL || 'http://localhost:3000'}/login/student" 
                               style="background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%); color: white; padding: 15px 40px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold; font-size: 16px; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);">
                                Go to Voting Portal →
                            </a>
                        </div>
                        
                        <div style="background-color: #f1f5f9; padding: 15px; border-radius: 6px; margin: 20px 0;">
                            <p style="margin: 0; font-size: 13px; color: #64748b; line-height: 1.6;">
                                <strong>Security Note:</strong> The referral code is for election access only. Your OTP for voting will be sent when you log in. Keep both confidential and do not share them with anyone.
                            </p>
                        </div>
                        
                        <p style="color: #64748b; font-size: 14px; margin-top: 30px;">Thank you for participating!</p>
                    </div>
                    
                    <div style="text-align: center; padding: 20px; border-top: 1px solid #e2e8f0;">
                        <p style="font-size: 12px; color: #94a3b8; margin: 0;">
                            This is an automated message from the Secure Voting System.<br>
                            Please do not reply to this email.
                        </p>
                    </div>
                </div>
            `
        };

        const info = await transporter.sendMail(mailOptions);
        console.log('Registration email sent: %s', info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('Error sending registration email:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Send OTP email for student login
 * @param {string} to - Recipient email address
 * @param {string} otp - The OTP to send
 * @param {string} studentName - Name of the student
 * @param {string} electionName - Name of the election
 */
const sendOTPEmail = async (to, otp, studentName, electionName) => {
    try {
        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: to,
            subject: `Your Voting OTP - ${electionName}`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #ffffff;">
                    <div style="text-align: center; padding: 20px; background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%); border-radius: 10px;">
                        <h1 style="color: #ffffff; margin: 0;">🔐 Your Voting OTP</h1>
                    </div>
                    
                    <div style="padding: 30px 20px;">
                        <p style="font-size: 16px; color: #334155;">Hello <strong>${studentName}</strong>,</p>
                        <p style="font-size: 16px; color: #334155;">Here's your one-time password to cast your vote in:</p>
                        
                        <div style="background: linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%); padding: 15px; border-radius: 8px; margin: 15px 0; text-align: center;">
                            <h3 style="color: #1e3a8a; margin: 0;">${electionName}</h3>
                        </div>
                        
                        <div style="background: linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%); padding: 30px; border-radius: 8px; margin: 25px 0; text-align: center;">
                            <p style="color: #166534; margin: 0 0 15px 0; font-weight: bold; font-size: 14px;">YOUR OTP CODE</p>
                            <div style="background-color: #ffffff; padding: 20px; border-radius: 6px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
                                <div style="font-size: 36px; font-weight: bold; letter-spacing: 10px; color: #1e3a8a;">
                                    ${otp}
                                </div>
                            </div>
                        </div>
                        
                        <div style="background-color: #fef3c7; padding: 20px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 25px 0;">
                            <p style="margin: 0; color: #92400e; font-size: 14px;">
                                ⏱️ <strong>This OTP expires in 10 minutes.</strong> Use it immediately to cast your vote.
                            </p>
                        </div>
                        
                        <div style="background-color: #fee2e2; padding: 20px; border-radius: 8px; border-left: 4px solid #dc2626; margin: 25px 0;">
                            <p style="margin: 0; color: #991b1b; font-size: 13px; line-height: 1.6;">
                                <strong>⚠️ Security Warning:</strong> Never share this OTP with anyone. Our staff will never ask for your OTP. If you didn't request this code, please ignore this email.
                            </p>
                        </div>
                    </div>
                    
                    <div style="text-align: center; padding: 20px; border-top: 1px solid #e2e8f0;">
                        <p style="font-size: 12px; color: #94a3b8; margin: 0;">
                            Secure Voting System - Automated Message<br>
                            Do not reply to this email
                        </p>
                    </div>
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

module.exports = { sendOTPEmail, sendRegistrationEmail };