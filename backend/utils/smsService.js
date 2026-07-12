const sendOTPSMS = async (phoneNumber, otp, studentName, electionDetails) => {
  try {
    console.log(`
📱 SMS to: ${phoneNumber}
----------------------------------------
Dear ${studentName},

You are eligible to vote in:
${electionDetails.name}

Voting Window:
Start: ${new Date(electionDetails.startTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
End: ${new Date(electionDetails.endTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}

Your OTP: ${otp}
(This OTP is valid for 5 minutes and single-use)

Login here:
https://d3uiapcq065by7.cloudfront.net/login/student

Do not share your OTP with anyone.
----------------------------------------
`);

    // Simulated success for development
    return {
      success: true,
      message: "SMS simulated (development mode)"
    };
  } catch (error) {
    console.error("SMS sending failed:", error);
    return {
      success: false,
      message: "Failed to send SMS"
    };
  }
};

module.exports = { sendOTPSMS };
